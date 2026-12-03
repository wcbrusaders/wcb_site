// Results scanner: reads a comp's results page, stores the club's medal rows as
// ResultFindings, and auto-matches them to members/entries. Run daily by the results-scan
// cron and on demand by the board ("Check now" / "📎 Add results page").
//
// INVARIANT: this never writes CompEntry.result. A finding only becomes a medal when a
// member confirms it or the board assigns it (see findings.ts).
import { prisma } from '@/lib/db'
import { awardsCutoff } from '@/lib/competitions'
import { fetchPage as realFetchPage, type FetchedPage } from './fetch'
import { parseResultsHtml, clubFindings, classifyUnreadable, storedPlace, type ResultRow, type UnreadableReason } from './parse'
import { matchMember, matchEntry, betterResult, type RosterMember } from './match'
import { reggieResultsUrl, findReggieLink, parseReggieMedals } from './reggie'

const DAY = 86_400_000
export const AWARDS_FALLBACK_DAYS = 14   // no awards date → shipping deadline + 14 days
export const SCAN_WINDOW_DAYS = 60       // stop checking ~2 months after awards
const RUN_BUDGET_MS = 45_000             // cron maxDuration is 60s

export type CheckStatus = 'pending' | 'found' | 'none' | 'manual'

/** When awards are (or are assumed to be): resultsDate, else shipping deadline + 14 days. */
export function awardsDateOf(c: { resultsDate: Date | string | null; shippingDeadline: Date | string }): Date {
  return c.resultsDate ? new Date(c.resultsDate) : new Date(new Date(c.shippingDeadline).getTime() + AWARDS_FALLBACK_DAYS * DAY)
}
/** Awards have passed (the whole ceremony day in ET, same grace as archiving). */
export function awardsPassed(c: { resultsDate: Date | string | null; shippingDeadline: Date | string }, now: Date): boolean {
  return awardsDateOf(c).getTime() < awardsCutoff(now).getTime()
}
/** Eligible for the nightly check: awards passed and not more than ~60 days ago. */
export function inScanWindow(c: { resultsDate: Date | string | null; shippingDeadline: Date | string }, now: Date): boolean {
  return awardsPassed(c, now) && awardsDateOf(c).getTime() > now.getTime() - SCAN_WINDOW_DAYS * DAY
}

/** homepageUrl without query/hash (one stored URL carries a PayPal PayerID). */
export function stripQuery(url: string): string {
  try { const u = new URL(url.trim()); u.search = ''; u.hash = ''; return u.toString() } catch { return url.trim() }
}
/** Directory base of a URL: query dropped, a trailing file ("index.php") dropped, ends in "/". */
export function siteBase(url: string): string {
  try {
    const u = new URL(url.trim()); u.search = ''; u.hash = ''
    u.pathname = u.pathname.replace(/\/[^/]*\.[a-z0-9]+$/i, '/').replace(/\/?$/, '/')
    return u.toString()
  } catch { return url.trim() }
}
/** BCOE&M's HTML results export (category winners + Best of Show) for a site base. */
export function bcoemExportUrls(base: string): { winners: string; bos: string } {
  const q = (go: string) => `${base}includes/output.inc.php?section=export-results&go=${go}&action=default&filter=default&view=html`
  return { winners: q('judging_scores'), bos: q('judging_scores_bos') }
}

export type ReadOutcome =
  | { readable: true; url: string; rows: ResultRow[] }
  | { readable: false; url: string; reason: UnreadableReason }

function reasonForFailed(p: Extract<FetchedPage, { ok: false }>): UnreadableReason {
  if (p.error === 'pdf') return 'pdf'
  if (p.status === 401 || p.status === 403) return 'login'
  return 'fetch_error'
}

/**
 * Read results for a comp. Target = board override resultsUrl, else homepageUrl (query
 * stripped). Tries the BCOE&M export at that site's base first (cleanest), then the target
 * page itself. Any page with a Place/Brewer/Club table is readable — nothing platform-specific
 * decides "manual"; it's simply "no such table found", with the reason classified.
 */
export async function readResults(
  comp: { homepageUrl: string; resultsUrl: string | null },
  deps: { fetchPage?: typeof realFetchPage } = {},
): Promise<ReadOutcome> {
  const fetchPage = deps.fetchPage ?? realFetchPage
  // Reggie: entry pages need a login, but the public results page is derivable from the comp id.
  const reggie = reggieResultsUrl(comp.resultsUrl?.trim() || comp.homepageUrl)
  if (reggie) return readReggie(reggie, fetchPage)
  const target = comp.resultsUrl?.trim() || stripQuery(comp.homepageUrl)
  const exp = bcoemExportUrls(siteBase(target))

  const winners = await fetchPage(exp.winners)
  if (winners.ok) {
    const parsed = parseResultsHtml(winners.body)
    if (parsed.resultTables > 0) {
      const bos = await fetchPage(exp.bos)
      const bosRows = bos.ok ? parseResultsHtml(bos.body, { bos: true }).rows : []
      return { readable: true, url: target, rows: [...parsed.rows, ...bosRows] }
    }
  }

  const page = await fetchPage(target)
  if (!page.ok) return { readable: false, url: target, reason: reasonForFailed(page) }
  const parsed = parseResultsHtml(page.body)
  if (parsed.resultTables > 0) return { readable: true, url: target, rows: parsed.rows }
  // A comp's own website often just links its Reggie entry page — follow that to Reggie's results.
  const linked = findReggieLink(page.body)
  if (linked) {
    const r = await readReggie(linked, fetchPage)
    if (r.readable) return r
  }
  return { readable: false, url: target, reason: classifyUnreadable(page) }
}

async function readReggie(url: string, fetchPage: typeof realFetchPage): Promise<ReadOutcome> {
  const page = await fetchPage(url)
  if (!page.ok) return { readable: false, url, reason: reasonForFailed(page) }
  const rows = parseReggieMedals(page.body)
  if (rows == null) return { readable: false, url, reason: classifyUnreadable(page) }
  return { readable: true, url, rows }
}

export type ScanSummary = { compId: string; status: CheckStatus; reason: UnreadableReason | null; medals: number; created: number }

/** Roster pool for matching: named members who aren't former members. */
async function loadRoster(db: typeof prisma): Promise<RosterMember[]> {
  return db.member.findMany({
    where: { name: { not: null }, OR: [{ current: true }, { membershipState: { not: 'former' } }] },
    select: { id: true, name: true },
  })
}

/** Scan one comp now (any time — the board may force it). Idempotent: existing findings are left as-is. */
export async function scanCompetition(
  compId: string,
  deps: { db?: typeof prisma; now?: Date; fetchPage?: typeof realFetchPage; roster?: RosterMember[] } = {},
): Promise<ScanSummary | null> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const comp = await db.competition.findUnique({ where: { id: compId }, include: { entries: true } })
  if (!comp) return null

  const outcome = await readResults(comp, deps)
  if (!outcome.readable) {
    await db.competition.update({ where: { id: compId }, data: { resultsCheckStatus: 'manual', resultsCheckReason: outcome.reason, resultsCheckedAt: now } })
    return { compId, status: 'manual', reason: outcome.reason, medals: 0, created: 0 }
  }

  const club = clubFindings(outcome.rows)
  let created = 0
  if (club.length) {
    const roster = deps.roster ?? await loadRoster(db)
    const existing = await db.resultFinding.findMany({ where: { competitionId: compId }, select: { brewerName: true, beerName: true, style: true, place: true } })
    const key = (f: { brewerName: string; beerName: string; style: string; place: string }) => [f.brewerName, f.beerName, f.style, f.place].join('\u0001')
    const have = new Set(existing.map(key))
    const data = []
    for (const f of club) {
      const row = { brewerName: f.brewer, beerName: f.beerName, style: f.style, place: storedPlace(f) }
      if (have.has(key(row))) continue
      have.add(key(row))
      const m = matchMember(f.brewer, roster)
      let status = 'unresolved'
      let matchedEntryId: string | null = null
      let resolvedAt: Date | null = null
      let resolvedBy: string | null = null
      if (m.memberId) {
        status = 'suggested'
        const mine = comp.entries.filter((e) => e.memberId === m.memberId)
        matchedEntryId = matchEntry({ beerName: f.beerName, style: f.style }, mine)
        const entry = mine.find((e) => e.id === matchedEntryId)
        // Already reported (same or better result) → nothing for the member to do.
        if (entry?.result && !betterResult(entry.result, f.result)) { status = 'confirmed'; resolvedAt = now; resolvedBy = 'auto:already-reported' }
      }
      data.push({
        competitionId: compId, ...row, result: f.result, clubText: f.club, sourceUrl: outcome.url,
        matchedMemberId: m.memberId, matchedEntryId, status, resolvedAt, resolvedBy,
      })
    }
    if (data.length) created = (await db.resultFinding.createMany({ data, skipDuplicates: true })).count
  }
  const status: CheckStatus = club.length ? 'found' : 'none'
  await db.competition.update({ where: { id: compId }, data: { resultsCheckStatus: status, resultsCheckReason: null, resultsCheckedAt: now } })
  return { compId, status, reason: null, medals: club.length, created }
}

/** Nightly: every comp whose awards passed within the window, least-recently-checked first. */
export async function runResultsScan(
  deps: { db?: typeof prisma; now?: Date; fetchPage?: typeof realFetchPage; budgetMs?: number } = {},
): Promise<{ eligible: number; checked: number; found: number; none: number; manual: number; created: number; errors: number }> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const started = Date.now()
  const budget = deps.budgetMs ?? RUN_BUDGET_MS
  const oldest = new Date(now.getTime() - (SCAN_WINDOW_DAYS + AWARDS_FALLBACK_DAYS) * DAY)
  const candidates = await db.competition.findMany({
    where: { OR: [{ resultsDate: { gte: oldest } }, { resultsDate: null, shippingDeadline: { gte: oldest } }] },
    select: { id: true, resultsDate: true, shippingDeadline: true, resultsCheckedAt: true },
  })
  const eligible = candidates.filter((c) => inScanWindow(c, now))
    .sort((a, b) => (a.resultsCheckedAt?.getTime() ?? 0) - (b.resultsCheckedAt?.getTime() ?? 0))
  const tally = { eligible: eligible.length, checked: 0, found: 0, none: 0, manual: 0, created: 0, errors: 0 }
  const roster = eligible.length ? await loadRoster(db) : []
  for (const c of eligible) {
    if (Date.now() - started > budget) break
    try {
      const r = await scanCompetition(c.id, { db, now, fetchPage: deps.fetchPage, roster })
      if (!r) continue
      tally.checked++
      tally[r.status === 'found' ? 'found' : r.status === 'none' ? 'none' : 'manual']++
      tally.created += r.created
    } catch {
      tally.errors++
    }
  }
  return tally
}
