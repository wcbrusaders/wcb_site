import type { EntryChannel } from '@/lib/competitions'
import { mergeEntriesWithFound, rowMedal, type FoundMedalView } from '@/lib/found-medals'

export type BadgeVariant = 'club' | 'self' | 'drop' | 'reg' | 'unreg' | 'neutral'

const CHANNEL_BADGES: Record<EntryChannel, { label: string; variant: BadgeVariant }> = {
  club_ship: { label: 'Club ships', variant: 'club' },
  self_ship: { label: 'I ship it', variant: 'self' },
  dropoff: { label: 'Drop-off', variant: 'drop' },
}

// Never throws on an unexpected stored value — falls back to a neutral badge
// showing the raw string.
export function channelBadge(channel: string): { label: string; variant: BadgeVariant } {
  return CHANNEL_BADGES[channel as EntryChannel] ?? { label: channel, variant: 'neutral' }
}

const DAY = 86400000
// `date` may arrive as a Date OR an ISO string: when a server component passes a
// Prisma Date to a client component, the RSC boundary serializes it to a string.
// Normalize with `new Date(...)` (a Date passes through unchanged) so we never
// call `.getTime()` on a raw string. `now` is always a real Date (server-created).
export function daysUntil(date: Date | string | number, now: Date = new Date()): number {
  return Math.ceil((new Date(date).getTime() - now.getTime()) / DAY)
}
export function isUrgent(date: Date | string | number, now: Date = new Date()): boolean {
  const d = daysUntil(date, now)
  // Only upcoming-and-close is urgent — a PAST date is not "urgent", it's passed.
  return d >= 0 && d <= 7
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Human-readable short date "Mon D" in UTC (matches how dates are stored/parsed
// at UTC noon). Tolerant of Date | ISO string | null.
export function humanDate(date: Date | string | number | null): string {
  if (date == null) return '—'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '—'
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

// Relative-days label: "in 19d" / "in 1d" / "today" / "passed". Never a raw
// negative number (that was the '-6 days' bug).
export function relDays(date: Date | string | number, now: Date = new Date()): string {
  const d = daysUntil(date, now)
  if (d < 0) return 'passed'
  if (d === 0) return 'today'
  return `in ${d}d`
}

export type MilestoneState = 'done' | 'upcoming' | 'future' | 'pending'
export interface CompMilestone {
  key: 'register' | 'arrives' | 'delivered' | 'awards'
  label: string
  date: Date | string | null
  state: MilestoneState
}

// The 3-step competition timeline (A+B card). Derives each milestone's state:
//   register: done once its deadline is past, else upcoming (<=7d) / future.
//   arrives:  done once shipped (shippedAt) OR its deadline is past; else
//             upcoming/future by the shipping deadline.
//   delivered: done when deliveryStatus is 'delivered'; pending otherwise.
export function compTimeline(
  c: {
    registrationDeadline: Date | string
    shippingDeadline: Date | string
    shippedAt: Date | string | null
    deliveryStatus: string | null
    deliveredAt: Date | string | null
    resultsDate?: Date | string | null
  },
  now: Date = new Date(),
): CompMilestone[] {
  const reg = daysUntil(c.registrationDeadline, now)
  const ship = daysUntil(c.shippingDeadline, now)
  const registerState: MilestoneState = reg < 0 ? 'done' : reg <= 7 ? 'upcoming' : 'future'
  const arrivesState: MilestoneState = c.shippedAt || ship < 0 ? 'done' : ship <= 7 ? 'upcoming' : 'future'
  const deliveredState: MilestoneState = c.deliveryStatus === 'delivered' ? 'done' : 'pending'
  // Awards ceremony: no date set yet → pending (card shows "TBD"); the ceremony day
  // itself counts as upcoming (daysUntil = 0), the day after as done.
  const awardsDate = c.resultsDate ?? null
  const aw = awardsDate == null ? null : daysUntil(awardsDate, now)
  const awardsState: MilestoneState = aw == null ? 'pending' : aw < 0 ? 'done' : aw <= 7 ? 'upcoming' : 'future'
  return [
    { key: 'register', label: 'Register', date: c.registrationDeadline, state: registerState },
    { key: 'arrives', label: 'Beer arrives', date: c.shippingDeadline, state: arrivesState },
    { key: 'delivered', label: 'Delivered', date: c.deliveredAt, state: deliveredState },
    { key: 'awards', label: 'Awards', date: awardsDate, state: awardsState },
  ]
}

// State of the per-card "get your bottles to the shipper" nudge.
//   hidden   — the club shipment is already shipped (officer set shippedAt): the
//              members' job is done, so there's nothing to nag about.
//   upcoming — not shipped yet, deadline today or in the future: show a countdown.
//   passed   — not shipped yet, deadline already gone: show a quiet "deadline was
//              <date>" (NOT a negative countdown, NOT a red alarm).
// Reuses shippedAt (already set for delivery tracking) — no new member input.
export function deliverBannerState(
  deliverByDate: Date | string | number,
  shippedAt: Date | string | null,
  now: Date = new Date(),
): 'hidden' | 'upcoming' | 'passed' {
  if (shippedAt) return 'hidden'
  return daysUntil(deliverByDate, now) >= 0 ? 'upcoming' : 'passed'
}

// ── Stepper model for an active comp card: Register → Beer arrives by → Awards ──────────
// Each step is done once its date has passed (beer-arrives is also done once the club
// shipment has shipped). The FIRST not-done step is `current`; the rest are `future`.
// Awards with no date yet is never done (date: null → the card shows "TBD").
export type CompStepKey = 'register' | 'arrives' | 'awards'
export interface CompStep { key: CompStepKey; label: string; date: Date | string | null; state: 'done' | 'current' | 'future' }
export function compSteps(
  c: { registrationDeadline: Date | string; shippingDeadline: Date | string; shippedAt: Date | string | null; resultsDate?: Date | string | null },
  now: Date = new Date(),
): CompStep[] {
  const awards = c.resultsDate ?? null
  const raw: { key: CompStepKey; label: string; date: Date | string | null; done: boolean }[] = [
    { key: 'register', label: 'Register', date: c.registrationDeadline, done: daysUntil(c.registrationDeadline, now) < 0 },
    { key: 'arrives', label: 'Beer arrives by', date: c.shippingDeadline, done: !!c.shippedAt || daysUntil(c.shippingDeadline, now) < 0 },
    { key: 'awards', label: 'Awards', date: awards, done: awards != null && daysUntil(awards, now) < 0 },
  ]
  const cur = raw.findIndex((s) => !s.done)
  return raw.map((s, i) => ({ key: s.key, label: s.label, date: s.date, state: s.done ? 'done' : i === cur ? 'current' : 'future' }))
}

// Podium results that count as a "medal" in the history stats (HM / advanced don't).
export const MEDAL_RESULTS = ['bos', 'gold', 'silver', 'bronze'] as const
export function isMedal(result: string | null | undefined): boolean {
  return !!result && (MEDAL_RESULTS as readonly string[]).includes(result)
}

/** Headline numbers for a member's competition history. */
export function entryStats(entries: { compId: string; result: string | null }[]): { comps: number; beers: number; medals: number } {
  return {
    comps: new Set(entries.map((e) => e.compId)).size,
    beers: entries.length,
    medals: entries.filter((e) => isMedal(e.result)).length,
  }
}

/** Group items by UTC year of a date key, newest year first, preserving item order within a year. */
export function groupByYear<T>(items: T[], dateOf: (t: T) => Date | string): { year: number; items: T[] }[] {
  const groups: { year: number; items: T[] }[] = []
  for (const it of items) {
    const y = new Date(dateOf(it)).getUTCFullYear()
    const g = groups.find((x) => x.year === y)
    if (g) g.items.push(it); else groups.push({ year: y, items: [it] })
  }
  return groups.sort((a, b) => b.year - a.year)
}

// ── nextAction — the ONE thing this member should do (or watch for) next on a comp ──────
// Drives the tile countdown ring + CTA and the detail-page hero. Pure: pass a fixed `now`.
// Dates may be Date or ISO string (RSC boundary). Priority order (first match wins):
//   1 register        not entered, registration open           → "Register by {reg}"    CTA Add my beer
//   2 finish-register entered, some entry unregistered, reg open → "Finish registering by {reg}" CTA Mark registered
//   3 bottle          a club-ship entry unbottled, club box not
//                     shipped, deliver-by today or ahead         → "Bottle & drop off by {deliverBy}"
//   4 arrives         beer-arrives-by deadline today or ahead     → "Beer arrives by {ship}"
//   5 awards          awards date today or ahead                  → "Awards {date}"
//   6 add-result      results open, one of my entries has no result/score → "Add your result"
//   7 awards-tbd      no awards date set yet                      → "Awards TBD"
//   8 done
export type NextActionKind = 'register' | 'finish-register' | 'bottle' | 'arrives' | 'awards' | 'add-result' | 'awards-tbd' | 'done'
export interface NextAction {
  kind: NextActionKind
  /** Full one-line label, e.g. "Register by Sep 10". */
  label: string
  /** The label without its date (tiles render the date separately, bold): "Register by". */
  verb: string
  date: Date | string | null
  /** primary = solid accent button; secondary = accent outline. */
  cta: { label: string; href: string; variant: 'primary' | 'secondary' } | null
}
type D = Date | string
export function nextAction(
  comp: { id: string; registrationDeadline: D; shippingDeadline: D; resultsDate?: D | null; deliverByDate?: D | null; shippedAt?: D | null },
  myEntries: { channel: string; registered: boolean; bottled: boolean; result: string | null; score?: number | null }[],
  now: Date = new Date(),
): NextAction {
  const href = `/members/competitions/${comp.id}#your-beers`
  const regOpen = daysUntil(comp.registrationDeadline, now) >= 0
  const deliverBy = comp.deliverByDate ?? new Date(new Date(comp.shippingDeadline).getTime() - 7 * DAY)
  const awards = comp.resultsDate ?? null
  const dated = (kind: NextActionKind, verb: string, date: D, cta: NextAction['cta'] = null): NextAction =>
    ({ kind, label: `${verb} ${humanDate(date)}`, verb, date, cta })
  const undated = (kind: NextActionKind, label: string, cta: NextAction['cta'] = null): NextAction =>
    ({ kind, label, verb: label, date: null, cta })

  if (myEntries.length === 0 && regOpen)
    return dated('register', 'Register by', comp.registrationDeadline, { label: 'Add my beer →', href: `/members/competitions/${comp.id}#add-beer`, variant: 'primary' })
  if (regOpen && myEntries.some((e) => !e.registered))
    return dated('finish-register', 'Finish registering by', comp.registrationDeadline, { label: '📝 Mark registered', href, variant: 'secondary' })
  if (!comp.shippedAt && daysUntil(deliverBy, now) >= 0 && myEntries.some((e) => e.channel === 'club_ship' && !e.bottled))
    return dated('bottle', 'Bottle & drop off by', deliverBy, { label: '🍾 Mark bottled', href, variant: 'secondary' })
  if (daysUntil(comp.shippingDeadline, now) >= 0)
    return dated('arrives', 'Beer arrives by', comp.shippingDeadline)
  if (awards != null && daysUntil(awards, now) >= 0)
    return dated('awards', 'Awards', awards)
  // Shipping deadline has passed here, so results are open (same rule as resultsOpen()).
  if (myEntries.some((e) => e.result == null && e.score == null))
    return undated('add-result', 'Add your result', { label: '🏅 Add result', href, variant: 'primary' })
  if (awards == null) return undated('awards-tbd', 'Awards TBD')
  return undated('done', 'Done')
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** "Fri, Jan 10" (UTC, like humanDate). */
export function dayDate(date: Date | string | number | null): string {
  if (date == null) return '—'
  const d = new Date(date)
  if (isNaN(d.getTime())) return '—'
  return `${WEEKDAYS[d.getUTCDay()]}, ${humanDate(d)}`
}

/** Short caption under a countdown number ("4 days · to register"). */
export const NEXT_CAPTION: Record<NextActionKind, string> = {
  register: 'to register', 'finish-register': 'to register', bottle: 'to drop off',
  arrives: 'beer arrives', awards: 'awards', 'add-result': 'add result', 'awards-tbd': 'awards TBD', done: 'all done',
}

// ── Club medal wall (Results tab) ─────────────────────────────────────────────
const PODIUM_ORDER = ['bos', 'gold', 'silver', 'bronze']
/** medals = confirmed + found (both count); found = the subset still awaiting the owner's confirm. */
export type MedalLeader = { memberId: string; name: string | null; medals: string[]; found: string[] }
export type ClubMedalStats = { medals: number; golds: number; compsEntered: number; leaders: MedalLeader[]; awaiting: number; goldsAwaiting: number }
type StatsEntry = { id: string; memberId: string; memberName: string | null; beerName: string; style: string; result: string | null; score: number | null }
/**
 * Club medal wall. Counts confirmed results AND found-awaiting-confirm medals (suggested
 * findings, merged per comp via mergeEntriesWithFound so a medal never counts twice);
 * `awaiting` / `goldsAwaiting` / leader.found say how many of those are still unconfirmed.
 */
export function clubMedalStats(
  comps: { id: string; allEntries: StatsEntry[]; found?: FoundMedalView[] }[],
): ClubMedalStats {
  const seen = new Set<string>()
  const byMember = new Map<string, MedalLeader>()
  let medals = 0, golds = 0, compsEntered = 0, awaiting = 0, goldsAwaiting = 0
  for (const c of comps) {
    if (seen.has(c.id)) continue
    seen.add(c.id)
    const rows = mergeEntriesWithFound(c.allEntries, c.found ?? [])
    if (rows.length > 0) compsEntered++
    for (const r of rows) {
      const { result, found } = rowMedal(r)
      if (!isMedal(result)) continue
      medals++
      if (result === 'gold') golds++
      if (found) { awaiting++; if (result === 'gold') goldsAwaiting++ }
      const m = byMember.get(r.memberId) ?? { memberId: r.memberId, name: r.memberName, medals: [], found: [] }
      ;(found ? m.found : m.medals).push(result!)
      byMember.set(r.memberId, m)
    }
  }
  const rank = (r: string) => PODIUM_ORDER.indexOf(r)
  const sort = (xs: string[]) => [...xs].sort((a, b) => rank(a) - rank(b))
  const total = (m: MedalLeader) => m.medals.length + m.found.length
  const top = (m: MedalLeader) => [...m.medals, ...m.found].filter((r) => r === 'bos' || r === 'gold').length
  const leaders = [...byMember.values()]
    .map((m) => ({ ...m, medals: sort(m.medals), found: sort(m.found) }))
    .sort((a, b) => total(b) - total(a) || top(b) - top(a) || (a.name ?? '').localeCompare(b.name ?? ''))
  return { medals, golds, compsEntered, leaders, awaiting, goldsAwaiting }
}

// ── "Re-enter one of yours" chips for the Add-a-beer flow ────────────────────
export type PastBeerChip = { beerName: string; style: string; medal: string | null }
const BEST_ORDER = ['bos', 'gold', 'silver', 'bronze']
/**
 * Distinct past beers (case/space-insensitive name+style), in input order — pass entries
 * newest first (listMyEntries order) — capped at `max`. `medal` = the best podium result that
 * beer ever earned (bos > gold > silver > bronze), else null.
 */
export function pastBeerChips(entries: { beerName: string; style: string; result: string | null }[], max = 8): PastBeerChip[] {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  const byKey = new Map<string, PastBeerChip>()
  for (const e of entries) {
    if (!e.beerName?.trim() || !e.style?.trim()) continue
    const key = `${norm(e.beerName)}|${norm(e.style)}`
    const medal = BEST_ORDER.includes(e.result ?? '') ? e.result : null
    const cur = byKey.get(key)
    if (!cur) { byKey.set(key, { beerName: e.beerName.trim(), style: e.style.trim(), medal }); continue }
    if (medal && (cur.medal == null || BEST_ORDER.indexOf(medal) < BEST_ORDER.indexOf(cur.medal))) cur.medal = medal
  }
  return [...byKey.values()].slice(0, max)
}

/** Display title for a comp: annual comps repeat under the same name, so append the year the beer
 *  is due (shipping deadline, UTC) unless the name already carries one ("SHA Open 2026", "Cup '26"). */
export function compTitle(name: string, shippingDeadline: Date | string | number | null | undefined): string {
  if (/\b(19|20)\d{2}\b|'\d{2}\b/.test(name)) return name
  if (shippingDeadline == null) return name
  const d = new Date(shippingDeadline)
  return isNaN(d.getTime()) ? name : `${name} ${d.getUTCFullYear()}`
}
