// Public homepage trophy case: this year's medal stats + the latest wins, from CONFIRMED
// CompEntry results only. CompEntry.result is written solely by the entry's owner or the
// board (the results scanner never writes it — see results-scan/scan.ts), so a non-null
// result is a confirmed one; unconfirmed ResultFindings are never read here.
//
// PUBLIC DATA: everything returned is safe for logged-out visitors. Brewer names are
// omitted entirely while PUBLIC_SHOW_BREWER_NAMES is off (they aren't even read from the
// DB); if it's turned on they're reduced to "Firstname L.". No ids/emails leave this module.
import { prisma } from '@/lib/db'
import { compTitle, isMedal } from '@/lib/comp-format'
import { PUBLIC_SHOW_BREWER_NAMES, publicName } from '@/lib/public-name'

type Db = typeof prisma

export const RECENT_WINS = 6
const DB_TIMEOUT_MS = 4_000
const CLUB_TZ = 'America/New_York'

export type TrophyEntryRow = {
  result: string | null
  beerName: string
  updatedAt: Date | string
  memberName: string | null
  comp: { id: string; name: string; shippingDeadline: Date | string; resultsDate: Date | string | null }
}

/** `brewer` is present only when public brewer names are enabled. */
export type RecentWin = { result: string; beerName: string; compTitle: string; brewer?: string }

export type TrophyCase = {
  /** The season the headline stats describe. */
  year: number
  medals: number
  golds: number
  bestOfShow: number
  compsEntered: number
  recentWins: RecentWin[]
}

/** Calendar year in the club's timezone (so New Year's Eve evening isn't "next year"). */
export function clubYear(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: CLUB_TZ, year: 'numeric' }).format(now))
}

/** A comp's season = the year its beer is due (UTC), the same rule compTitle() uses. */
const seasonOf = (c: TrophyEntryRow['comp']) => new Date(c.shippingDeadline).getUTCFullYear()
const awardsMs = (c: TrophyEntryRow['comp']) => new Date(c.resultsDate ?? c.shippingDeadline).getTime()

function statsFor(rows: TrophyEntryRow[], year: number) {
  const inYear = rows.filter((r) => seasonOf(r.comp) === year)
  const medals = inYear.filter((r) => isMedal(r.result))
  return {
    year,
    medals: medals.length,
    golds: medals.filter((r) => r.result === 'gold').length,
    bestOfShow: medals.filter((r) => r.result === 'bos').length,
    compsEntered: new Set(inYear.map((r) => r.comp.id)).size,
  }
}

/**
 * Pure: headline stats for the current club year, plus the latest RECENT_WINS podium results
 * (BOS/gold/silver/bronze — HM/advanced aren't medals). Early in a year with no medals yet,
 * the headline falls back to last year so the homepage never leads with "0 medals".
 */
export function buildTrophyCase(
  rows: TrophyEntryRow[],
  now: Date = new Date(),
  opts: { showBrewerNames?: boolean } = {},
): TrophyCase {
  const showNames = opts.showBrewerNames ?? PUBLIC_SHOW_BREWER_NAMES
  const thisYear = clubYear(now)
  let stats = statsFor(rows, thisYear)
  if (stats.medals === 0) {
    const last = statsFor(rows, thisYear - 1)
    if (last.medals > 0) stats = last
  }
  const recentWins = rows
    .filter((r) => isMedal(r.result))
    .sort((a, b) => awardsMs(b.comp) - awardsMs(a.comp) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, RECENT_WINS)
    .map((r) => ({
      result: r.result as string,
      beerName: r.beerName.trim(),
      compTitle: compTitle(r.comp.name, r.comp.shippingDeadline),
      ...(showNames ? { brewer: publicName(r.memberName) } : {}),
    }))
  return { ...stats, recentWins }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })
}

/** Fail-soft read for the homepage: null on any DB error or a slow DB (never throws). */
export async function getTrophyCase(
  deps: { db?: Db; now?: Date; timeoutMs?: number; showBrewerNames?: boolean } = {},
): Promise<TrophyCase | null> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const showNames = deps.showBrewerNames ?? PUBLIC_SHOW_BREWER_NAMES
  try {
    // Last year onward covers the headline (incl. its January fallback) + the recent strip.
    const since = new Date(Date.UTC(clubYear(now) - 1, 0, 1))
    const read = async () => {
      const rows = await db.compEntry.findMany({
        where: { competition: { shippingDeadline: { gte: since } } },
        select: {
          memberId: true, result: true, beerName: true, updatedAt: true,
          competition: { select: { id: true, name: true, shippingDeadline: true, resultsDate: true } },
        },
      })
      // CompEntry has no member relation; look up names only for medal winners, and only
      // when public names are enabled (otherwise names never leave the DB).
      const ids = showNames ? [...new Set(rows.filter((r) => isMedal(r.result)).map((r) => r.memberId))] : []
      const members = ids.length ? await db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : []
      const names = new Map(members.map((m) => [m.id, m.name]))
      return rows.map((r): TrophyEntryRow => ({
        result: r.result, beerName: r.beerName, updatedAt: r.updatedAt,
        memberName: names.get(r.memberId) ?? null, comp: r.competition,
      }))
    }
    return buildTrophyCase(await withTimeout(read(), deps.timeoutMs ?? DB_TIMEOUT_MS), now, { showBrewerNames: showNames })
  } catch {
    return null
  }
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** "34 medals in 2026 · 3 Best of Show" (the BOS part only when there is one). */
export function trophyHeadline(t: Pick<TrophyCase, 'medals' | 'bestOfShow' | 'year'>): string {
  const base = `${plural(t.medals, 'medal')} in ${t.year}`
  return t.bestOfShow > 0 ? `${base} · ${t.bestOfShow} Best of Show` : base
}
