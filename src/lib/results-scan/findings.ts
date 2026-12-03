// Member + board reads and mutations over ResultFindings. All inputs here come from
// client-callable server actions → treat ids as untrusted; every mutation re-checks who may
// act on the row, and claims it atomically (updateMany on the expected state) so a double
// tap can't apply a medal twice.
import { prisma } from '@/lib/db'
import { addEntry, editEntry, type EntryChannel } from '@/lib/competitions'
import { compTitle } from '@/lib/comp-format'
import { isHttpUrl } from './fetch'
import { matchMember, matchEntry, betterResult } from './match'
import { REASON_TEXT, type UnreadableReason } from './parse'
import { scanCompetition, awardsDateOf, awardsPassed, inScanWindow, type ScanSummary } from './scan'

type Db = typeof prisma
type Mut = { ok: true } | { ok: false; reason: 'not_found' | 'forbidden' | 'validation' }
const DAY = 86_400_000
/** Channel for an entry created from a found medal (the comp is over; it's a record, not logistics). */
const FOUND_ENTRY_CHANNEL: EntryChannel = 'self_ship'

// ── member card ─────────────────────────────────────────────────────────────────

export type MyFindingView = {
  id: string; result: string; beerName: string; style: string
  compId: string; compTitle: string; matchesEntry: boolean
}

/** The viewer's medals awaiting "That's mine" — primitives only (safe for client props). */
export async function listMyFindings(memberId: string, deps: { db?: Db } = {}): Promise<MyFindingView[]> {
  const db = deps.db ?? prisma
  const rows = await db.resultFinding.findMany({
    where: { matchedMemberId: memberId, status: 'suggested' },
    include: { competition: { select: { id: true, name: true, shippingDeadline: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return rows.map((f) => ({
    id: f.id, result: f.result, beerName: f.beerName, style: f.style,
    compId: f.competition.id, compTitle: compTitle(f.competition.name, f.competition.shippingDeadline),
    matchesEntry: !!f.matchedEntryId,
  }))
}

export type ManualNudge = { compId: string; compTitle: string }

/** "Results are out for X — 🏅 add yours": manual comps past awards where I have unreported entries. */
export async function listManualNudges(memberId: string, deps: { db?: Db; now?: Date } = {}): Promise<ManualNudge[]> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const comps = await db.competition.findMany({
    where: { resultsCheckStatus: 'manual', entries: { some: { memberId, result: null } } },
    select: { id: true, name: true, shippingDeadline: true, resultsDate: true },
  })
  return comps.filter((c) => inScanWindow(c, now)).map((c) => ({ compId: c.id, compTitle: compTitle(c.name, c.shippingDeadline) }))
}

/** entryId → results page URL, for entries whose medal came from a confirmed finding. */
export async function provenanceFor(entryIds: string[], deps: { db?: Db } = {}): Promise<Record<string, string>> {
  const db = deps.db ?? prisma
  if (entryIds.length === 0) return {}
  const rows = await db.resultFinding.findMany({
    where: { matchedEntryId: { in: entryIds }, status: 'confirmed' },
    select: { matchedEntryId: true, sourceUrl: true },
  })
  const out: Record<string, string> = {}
  for (const r of rows) if (r.matchedEntryId && isHttpUrl(r.sourceUrl)) out[r.matchedEntryId] = r.sourceUrl
  return out
}

// ── applying a medal to a member's entry ────────────────────────────────────────

/**
 * Record the finding's medal on `memberId`'s entry in that comp: the matched entry if still
 * theirs, else a fresh beer/style match, else a NEW CompEntry (registered: true). Goes
 * through the same allowlisted editEntry/addEntry paths members use. Never downgrades.
 */
async function applyMedal(
  db: Db,
  f: { competitionId: string; matchedEntryId: string | null; beerName: string; style: string; result: string },
  memberId: string,
  actor: { memberId: string; isBoard: boolean },
  now: Date,
): Promise<{ ok: true; entryId: string } | { ok: false }> {
  const entries = await db.compEntry.findMany({ where: { competitionId: f.competitionId, memberId }, select: { id: true, beerName: true, style: true, result: true } })
  let entry = f.matchedEntryId ? entries.find((e) => e.id === f.matchedEntryId) : undefined
  if (!entry) { const id = matchEntry(f, entries); entry = id ? entries.find((e) => e.id === id) : undefined }
  if (!entry) {
    const created = await addEntry(f.competitionId, {
      beerName: f.beerName.trim() || f.style.trim() || 'Entry', style: f.style.trim() || '—',
      channel: FOUND_ENTRY_CHANNEL, registered: true,
    }, memberId, { db })
    if (!created.ok) return { ok: false }
    entry = { id: created.id, beerName: f.beerName, style: f.style, result: null }
  }
  if (betterResult(entry.result, f.result)) {
    const r = await editEntry(entry.id, { result: f.result }, actor, { db, now })
    if (!r.ok) return { ok: false }
  }
  return { ok: true, entryId: entry.id }
}

/** Member: "✓ That's mine" / "✓ Add it + the medal". Only for findings matched to THEM. */
export async function confirmFinding(findingId: string, memberId: string, deps: { db?: Db; now?: Date } = {}): Promise<Mut> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  if (typeof findingId !== 'string' || !findingId) return { ok: false, reason: 'validation' }
  const f = await db.resultFinding.findUnique({ where: { id: findingId } })
  if (!f) return { ok: false, reason: 'not_found' }
  if (f.matchedMemberId !== memberId || f.status !== 'suggested') return { ok: false, reason: 'forbidden' }
  const claim = await db.resultFinding.updateMany({ where: { id: findingId, matchedMemberId: memberId, status: 'suggested' }, data: { status: 'confirmed', resolvedAt: now, resolvedBy: memberId } })
  if (claim.count !== 1) return { ok: false, reason: 'forbidden' }
  const r = await applyMedal(db, f, memberId, { memberId, isBoard: false }, now)
  if (!r.ok) {
    await db.resultFinding.update({ where: { id: findingId }, data: { status: 'suggested', resolvedAt: null, resolvedBy: null } })
    return { ok: false, reason: 'validation' }
  }
  await db.resultFinding.update({ where: { id: findingId }, data: { matchedEntryId: r.entryId } })
  return { ok: true }
}

/** Member: "Not mine" → unmatched, off to the board inbox; never re-suggested to them. */
export async function rejectFinding(findingId: string, memberId: string, deps: { db?: Db } = {}): Promise<Mut> {
  const db = deps.db ?? prisma
  if (typeof findingId !== 'string' || !findingId) return { ok: false, reason: 'validation' }
  const r = await db.resultFinding.updateMany({
    where: { id: findingId, matchedMemberId: memberId, status: 'suggested' },
    data: { status: 'unresolved', matchedMemberId: null, matchedEntryId: null, rejectedByMemberId: memberId },
  })
  return r.count === 1 ? { ok: true } : { ok: false, reason: 'forbidden' }
}

// ── board inbox ─────────────────────────────────────────────────────────────────

export type CheckRow = {
  compId: string; compTitle: string; state: 'waiting' | 'pending' | 'found' | 'none' | 'manual'
  reasonText: string | null; awardsDate: string; checkedAt: string | null
  medals: number; confirmed: number; pageUrl: string; resultsUrl: string | null
}
export type InboxFinding = {
  id: string; result: string; beerName: string; style: string; brewerName: string; clubText: string
  compId: string; compTitle: string; sourceUrl: string; bestGuessId: string | null; candidateIds: string[]
}
export type ResultsInbox = { checks: CheckRow[]; unresolved: InboxFinding[]; awaiting: InboxFinding[]; roster: { id: string; name: string }[] }

/** Board-only data for the Officer tab. Dates are ISO strings (client-safe). */
export async function getResultsInbox(deps: { db?: Db; now?: Date } = {}): Promise<ResultsInbox> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const lo = new Date(now.getTime() - 74 * DAY), hi = new Date(now.getTime() + 21 * DAY)
  const comps = await db.competition.findMany({
    where: { OR: [{ resultsDate: { gte: lo, lte: hi } }, { resultsDate: null, shippingDeadline: { gte: lo, lte: hi } }] },
    include: { findings: { select: { status: true, resolvedBy: true } } },
  })
  const checks: CheckRow[] = comps
    .map((c) => {
      const awards = awardsDateOf(c)
      return { c, awards }
    })
    .filter(({ awards }) => awards.getTime() <= hi.getTime() && awards.getTime() > now.getTime() - 60 * DAY)
    .sort((a, b) => b.awards.getTime() - a.awards.getTime())
    .map(({ c, awards }) => {
      const passed = awardsPassed(c, now)
      const st = c.resultsCheckStatus as CheckRow['state'] | null
      const state: CheckRow['state'] = !passed && !st ? 'waiting' : (st === 'found' || st === 'none' || st === 'manual') ? st : 'pending'
      const live = c.findings.filter((f) => f.status !== 'dismissed')
      return {
        compId: c.id, compTitle: compTitle(c.name, c.shippingDeadline), state,
        reasonText: state === 'manual' && c.resultsCheckReason ? REASON_TEXT[c.resultsCheckReason as UnreadableReason] ?? c.resultsCheckReason : null,
        awardsDate: awards.toISOString(), checkedAt: c.resultsCheckedAt?.toISOString() ?? null,
        medals: live.length, confirmed: live.filter((f) => f.status === 'confirmed').length,
        pageUrl: c.resultsUrl ?? c.homepageUrl, resultsUrl: c.resultsUrl ?? null,
      }
    })

  const [rows, members] = await Promise.all([
    db.resultFinding.findMany({ where: { status: { in: ['unresolved', 'suggested'] } }, include: { competition: { select: { id: true, name: true, shippingDeadline: true } } }, orderBy: { createdAt: 'asc' } }),
    db.member.findMany({ where: { name: { not: null }, OR: [{ current: true }, { membershipState: { not: 'former' } }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ])
  const roster = members.map((m) => ({ id: m.id, name: m.name as string }))
  const toView = (f: (typeof rows)[number]): InboxFinding => {
    const pool = roster.filter((m) => m.id !== f.rejectedByMemberId)
    // Suggested rows already have their match; unresolved ones get a fresh best guess.
    const m = f.status === 'suggested' && f.matchedMemberId ? { memberId: f.matchedMemberId, candidates: [] as string[] } : matchMember(f.brewerName, pool)
    const candidateIds = m.memberId ? [m.memberId] : m.candidates
    return {
      id: f.id, result: f.result, beerName: f.beerName, style: f.style, brewerName: f.brewerName, clubText: f.clubText,
      compId: f.competition.id, compTitle: compTitle(f.competition.name, f.competition.shippingDeadline), sourceUrl: f.sourceUrl,
      bestGuessId: candidateIds[0] ?? null, candidateIds,
    }
  }
  const unresolved = rows.filter((f) => f.status === 'unresolved').map(toView)
  const awaiting = rows.filter((f) => f.status === 'suggested').map(toView)
  return { checks, unresolved, awaiting, roster }
}

/** Board: "Assign" → the board records it directly on that member (entry matched or created). */
export async function assignFinding(findingId: string, targetMemberId: string, board: { memberId: string }, deps: { db?: Db; now?: Date } = {}): Promise<Mut> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  if (typeof findingId !== 'string' || !findingId || typeof targetMemberId !== 'string' || !targetMemberId) return { ok: false, reason: 'validation' }
  const [f, member] = await Promise.all([
    db.resultFinding.findUnique({ where: { id: findingId } }),
    db.member.findUnique({ where: { id: targetMemberId }, select: { id: true } }),
  ])
  if (!f || !member) return { ok: false, reason: 'not_found' }
  // Board may sort an unmatched row OR confirm/reassign a suggestion still waiting on a member.
  if (f.status !== 'unresolved' && f.status !== 'suggested') return { ok: false, reason: 'validation' }
  const claim = await db.resultFinding.updateMany({ where: { id: findingId, status: f.status }, data: { status: 'confirmed', matchedMemberId: targetMemberId, resolvedAt: now, resolvedBy: board.memberId } })
  if (claim.count !== 1) return { ok: false, reason: 'validation' }
  // Keep the auto-matched entry only when confirming for the member it was matched to.
  const keepEntry = f.status === 'suggested' && f.matchedMemberId === targetMemberId ? f.matchedEntryId : null
  const r = await applyMedal(db, { ...f, matchedEntryId: keepEntry }, targetMemberId, { memberId: board.memberId, isBoard: true }, now)
  if (!r.ok) {
    await db.resultFinding.update({ where: { id: findingId }, data: { status: f.status, matchedMemberId: f.matchedMemberId, resolvedAt: null, resolvedBy: null } })
    return { ok: false, reason: 'validation' }
  }
  await db.resultFinding.update({ where: { id: findingId }, data: { matchedEntryId: r.entryId } })
  return { ok: true }
}

/** Board: ✕ — not a Brusader / ignore. */
export async function dismissFinding(findingId: string, board: { memberId: string }, deps: { db?: Db; now?: Date } = {}): Promise<Mut> {
  const db = deps.db ?? prisma
  if (typeof findingId !== 'string' || !findingId) return { ok: false, reason: 'validation' }
  const r = await db.resultFinding.updateMany({
    where: { id: findingId, status: { in: ['unresolved', 'suggested'] } },
    data: { status: 'dismissed', resolvedAt: deps.now ?? new Date(), resolvedBy: board.memberId },
  })
  return r.count === 1 ? { ok: true } : { ok: false, reason: 'not_found' }
}

export type CheckResult = { ok: true; summary: ScanSummary } | { ok: false; reason: 'not_found' | 'validation' }

/** Board: "📎 Add results page" — set (http/https only) or clear the override, then re-check now. */
export async function setResultsUrl(compId: string, url: string | null, deps: { db?: Db; now?: Date; scan?: typeof scanCompetition } = {}): Promise<CheckResult> {
  const db = deps.db ?? prisma
  if (typeof compId !== 'string' || !compId) return { ok: false, reason: 'validation' }
  const v = typeof url === 'string' ? url.trim() : ''
  if (v && (v.length > 2000 || !isHttpUrl(v))) return { ok: false, reason: 'validation' }
  const c = await db.competition.findUnique({ where: { id: compId }, select: { id: true } })
  if (!c) return { ok: false, reason: 'not_found' }
  await db.competition.update({ where: { id: compId }, data: { resultsUrl: v || null } })
  return checkCompNow(compId, deps)
}

/** Board: "Check now". */
export async function checkCompNow(compId: string, deps: { db?: Db; now?: Date; scan?: typeof scanCompetition } = {}): Promise<CheckResult> {
  if (typeof compId !== 'string' || !compId) return { ok: false, reason: 'validation' }
  const summary = await (deps.scan ?? scanCompetition)(compId, { db: deps.db, now: deps.now })
  return summary ? { ok: true, summary } : { ok: false, reason: 'not_found' }
}
