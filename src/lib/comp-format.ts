import type { EntryChannel } from '@/lib/competitions'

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
