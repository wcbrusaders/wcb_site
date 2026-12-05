import { prisma } from '@/lib/db'
import { registerTracking as realRegisterTracking, UPS_CARRIER } from '@/lib/shipping/seventeentrack'
import { RESULTS } from '@/components/ui/Visual'
import type { FoundMedalView } from '@/lib/found-medals'
import { planWhalepods, formatPlan } from './whalepods'

export type EntryChannel = 'club_ship' | 'self_ship' | 'dropoff'
export type DeliveryStatus = 'in_transit' | 'delivered' | 'exception'
const SEVEN_DAYS = 7 * 86400000
const BANNER_WINDOW_DAYS = 21 // surface items within ~3 weeks

export type CompEntryView = {
  id: string; memberId: string; memberName: string | null; beerName: string; style: string; channel: EntryChannel
  registered: boolean; bottled: boolean
  // Competition result (one of RESULTS) + judges' score (0..50); null = not reported yet.
  result: string | null; score: number | null
}
export type ShipmentView = {
  id: string; carrier: string; tracking: string; shippedAt: Date
  deliveryStatus: DeliveryStatus | null; deliveredAt: Date | null; trackingUrl: string | null
}
export type ContributionView = { payerName: string | null; amount: number; createdAt: Date }
export type CompetitionView = {
  id: string; name: string; homepageUrl: string
  registrationDeadline: Date; shippingDeadline: Date; bottlesRequired: number
  shippingAddress: string; dropoffAddress: string | null; addedById: string
  resultsDate: Date | null
  commitByDate: Date; deliverByDate: Date; isPast: boolean
  // shippedAt/deliveryStatus/deliveredAt are DERIVED (rolled up) from shipments — see rollupShipments.
  shippedAt: Date | null; deliveryStatus: DeliveryStatus | null; deliveredAt: Date | null
  shipments: ShipmentView[]
  // contributionTotal/contributions are DERIVED (rolled up) from contributions — newest-first.
  contributionTotal: number
  contributions: ContributionView[]
}
// myEntries = the viewer's own (for edit controls); allEntries = every entrant
// with resolved names, shown to all members (the "who entered what" ceremony list).
// found = medals the results finder found that still await the owner's confirm ('suggested'
// findings only) — shown club-wide next to confirmed results (see src/lib/found-medals.ts).
export type MemberCompView = CompetitionView & { myEntries: CompEntryView[]; allEntries: CompEntryView[]; found: FoundMedalView[] }
export type OfficerCompView = CompetitionView & {
  entries: CompEntryView[]; podTotal: number
  perMember: { memberId: string; memberName: string | null; entryCount: number; clubShipCount: number; registeredCount: number }[]
}
export type BannerItem = { competitionId: string; competitionName: string; kind: 'register' | 'commit' | 'deliver' | 'ship'; date: Date; daysAway: number; detail: string }
export type NewCompetitionInput = { name: string; homepageUrl: string; registrationDeadline: Date; shippingDeadline: Date; bottlesRequired: number; shippingAddress: string; dropoffAddress?: string | null; resultsDate?: Date | null }
export type NewEntryInput = { beerName: string; style: string; channel: EntryChannel; registered: boolean; bottled?: boolean }
/** Fields an entry edit may touch. result/score are only settable once the comp is past its shipping deadline. */
export type EntryPatch = Partial<NewEntryInput> & { result?: string | null; score?: number | null }
export type CompResult = { ok: true; id: string } | { ok: false; reason: 'validation' | 'not_found' | 'forbidden' }
export type MutResult = { ok: true } | { ok: false; reason: 'not_found' | 'forbidden' | 'validation' }

export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}
export function isPast(shippingDeadline: Date, now: Date): boolean { return shippingDeadline.getTime() < now.getTime() }
// A competition is ARCHIVED (moved out of the active tracking area) only once
// its awards/results date is SET and has PASSED. A null resultsDate keeps it
// active indefinitely (safe default — a comp isn't "done" at its shipping
// deadline; it's still shipping/judging/awaiting awards). This is the correct
// active/past cutoff — shippingDeadline is NOT used for archiving anymore.
//
// resultsDate is DATE-ONLY: midnight UTC of the ceremony day (what <input type="date">
// yields, same as the other comp dates, so humanDate shows the right day). The comp
// stays active through the whole ceremony day in Eastern time: it archives once
// midnight ET has passed — 29h after midnight UTC covers both EDT (UTC-4) and EST (UTC-5).
const AWARDS_GRACE_MS = 29 * 60 * 60 * 1000
export function awardsCutoff(now: Date): Date { return new Date(now.getTime() - AWARDS_GRACE_MS) }
export function isArchived(resultsDate: Date | null | undefined, now: Date): boolean {
  return resultsDate != null && new Date(resultsDate).getTime() < awardsCutoff(now).getTime()
}
export function commitByDate(shippingDeadline: Date): Date { return new Date(shippingDeadline.getTime() - SEVEN_DAYS) }
export function deliverByDate(shippingDeadline: Date): Date { return new Date(shippingDeadline.getTime() - SEVEN_DAYS) }
export function podTotal(entries: { channel: EntryChannel }[], bottlesRequired: number): number {
  return entries.filter((e) => e.channel === 'club_ship').length * bottlesRequired
}

// Roll up the comp-level shipment status from its per-package Shipment rows.
// Precedence: exception (any) > not-all-delivered-but-moving (in_transit) > all-delivered > null.
// shippedAt = earliest package shippedAt (null if no packages). deliveredAt = latest
// package deliveredAt, but ONLY once every package is delivered (never a false positive).
export function rollupShipments(shipments: { shippedAt: Date; deliveryStatus: DeliveryStatus | null; deliveredAt: Date | null }[]): {
  shippedAt: Date | null; deliveryStatus: DeliveryStatus | null; deliveredAt: Date | null
} {
  if (shipments.length === 0) return { shippedAt: null, deliveryStatus: null, deliveredAt: null }
  const shippedAt = shipments.reduce((min, s) => (s.shippedAt < min ? s.shippedAt : min), shipments[0].shippedAt)
  let deliveryStatus: DeliveryStatus | null
  let deliveredAt: Date | null = null
  if (shipments.some((s) => s.deliveryStatus === 'exception')) {
    deliveryStatus = 'exception'
  } else if (shipments.every((s) => s.deliveryStatus === 'delivered')) {
    deliveryStatus = 'delivered'
    deliveredAt = shipments.reduce((max: Date | null, s) => {
      if (!s.deliveredAt) return max
      return !max || s.deliveredAt > max ? s.deliveredAt : max
    }, null)
  } else if (shipments.some((s) => s.deliveryStatus === 'in_transit' || s.deliveryStatus === 'delivered')) {
    deliveryStatus = 'in_transit'
  } else {
    deliveryStatus = null
  }
  return { shippedAt, deliveryStatus, deliveredAt }
}

function toCompView(c: any, now: Date): CompetitionView {
  const shipments: ShipmentView[] = ((c.shipments ?? []) as any[])
    .map((s) => ({
      id: s.id, carrier: s.carrier, tracking: s.tracking, shippedAt: s.shippedAt,
      deliveryStatus: (s.deliveryStatus ?? null) as DeliveryStatus | null, deliveredAt: s.deliveredAt ?? null,
      trackingUrl: trackingUrl(s.carrier, s.tracking),
    }))
    .sort((a, b) => a.shippedAt.getTime() - b.shippedAt.getTime())
  const rollup = rollupShipments(shipments)
  const contribs = c.contributions ?? []
  const contributionTotal = contribs.reduce((s: number, x: any) => s + x.amount, 0)
  const contributions: ContributionView[] = [...contribs]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((x) => ({ payerName: x.payerName ?? null, amount: x.amount, createdAt: x.createdAt }))
  return {
    id: c.id, name: c.name, homepageUrl: c.homepageUrl,
    registrationDeadline: c.registrationDeadline, shippingDeadline: c.shippingDeadline, bottlesRequired: c.bottlesRequired,
    shippingAddress: c.shippingAddress, dropoffAddress: c.dropoffAddress ?? null, addedById: c.addedById,
    resultsDate: c.resultsDate ?? null,
    commitByDate: commitByDate(c.shippingDeadline), deliverByDate: deliverByDate(c.shippingDeadline),
    // isPast = archived (awards date set + passed), NOT shipping-deadline-past.
    isPast: isArchived(c.resultsDate ?? null, now),
    shippedAt: rollup.shippedAt, deliveryStatus: rollup.deliveryStatus, deliveredAt: rollup.deliveredAt,
    shipments,
    contributionTotal, contributions,
  }
}

// Build a carrier tracking URL from a carrier name + tracking number. Returns
// null for unknown carriers (caller shows the plain number instead).
export function trackingUrl(carrier: string | null, tracking: string | null): string | null {
  if (!carrier || !tracking) return null
  const t = encodeURIComponent(tracking.trim())
  const c = carrier.trim().toLowerCase()
  // USPS is intentionally omitted — mailing alcohol via the USPS is illegal,
  // so homebrew comps ship UPS/FedEx. Guard UPS against matching "usps".
  if (c.includes('ups') && !c.includes('usps')) return `https://www.ups.com/track?tracknum=${t}`
  if (c.includes('fedex')) return `https://www.fedex.com/fedextrack/?trknbr=${t}`
  if (c.includes('dhl')) return `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${t}`
  return null
}

async function memberNames(db: typeof prisma, ids: string[]): Promise<Map<string, string | null>> {
  const uniq = [...new Set(ids)]
  const rows = uniq.length ? await db.member.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true } }) : []
  return new Map((rows as any[]).map((m) => [m.id, m.name ?? null]))
}

// Only 'suggested' findings are fetched: unresolved/dismissed never show, and a confirmed one
// has already written CompEntry.result (the entry counts, not the finding).
const SUGGESTED_FINDINGS = { findings: { where: { status: 'suggested' } } } as const
type FindingRow = { id: string; status: string; result: string; beerName: string | null; style: string | null; matchedMemberId: string | null; matchedEntryId: string | null }
const findingMemberIds = (c: { findings?: FindingRow[] }): string[] => (c.findings ?? []).flatMap((f) => (f.matchedMemberId ? [f.matchedMemberId] : []))
function foundViews(c: { findings?: FindingRow[] }, names: Map<string, string | null>): FoundMedalView[] {
  return (c.findings ?? []).flatMap((f) => (f.status === 'suggested' && f.matchedMemberId ? [{
    id: f.id, status: f.status, memberId: f.matchedMemberId, memberName: names.get(f.matchedMemberId) ?? null,
    result: f.result, beerName: f.beerName ?? '', style: f.style ?? '', entryId: f.matchedEntryId ?? null,
  }] : []))
}

function entryView(e: any, memberName: string | null): CompEntryView {
  return {
    id: e.id, memberId: e.memberId, memberName, beerName: e.beerName, style: e.style, channel: e.channel as EntryChannel,
    registered: e.registered, bottled: e.bottled ?? false, result: e.result ?? null, score: e.score ?? null,
  }
}

// Shape one comp row (with entries/shipments/contributions included) into the member view.
// The per-comp contribution TOTAL is public (contributionTotal), but the contributor LIST
// (payer names) is board-only. It is withheld HERE in the data layer — hiding it only in the
// UI would still ship the names into every member's client bundle (RSC props are serialized
// to the browser).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same untyped row shape toCompView takes
function memberCompView(c: any, memberId: string, isBoard: boolean, names: Map<string, string | null>, now: Date): MemberCompView {
  const base = toCompView(c, now)
  return {
    ...base,
    contributions: isBoard ? base.contributions : [],
    myEntries: (c.entries ?? []).filter((e: any) => e.memberId === memberId).map((e: any) => entryView(e, null)),
    // Every entrant, with resolved names — visible to all logged-in members.
    allEntries: (c.entries ?? []).map((e: any) => entryView(e, names.get(e.memberId) ?? null)),
    found: foundViews(c, names),
  }
}

export async function listMemberComps(memberId: string, deps: { db?: typeof prisma; now?: Date; isBoard?: boolean } = {}): Promise<MemberCompView[]> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const isBoard = deps.isBoard ?? false
  const comps = await db.competition.findMany({ where: { OR: [{ resultsDate: null }, { resultsDate: { gte: awardsCutoff(now) } }] }, include: { entries: true, shipments: true, contributions: true, ...SUGGESTED_FINDINGS }, orderBy: { shippingDeadline: 'asc' } })
  // Resolve entrant (and found-medal brewer) names once across all comps for the shared "who entered" list.
  const allIds = (comps as any[]).flatMap((c) => [...(c.entries ?? []).map((e: { memberId: string }) => e.memberId), ...findingMemberIds(c)])
  const names = await memberNames(db, allIds)
  return (comps as any[]).map((c) => memberCompView(c, memberId, isBoard, names, now))
}

/** One comp (active OR archived) for the detail page; null if the id doesn't exist. Same visibility rules as listMemberComps. */
export async function getMemberComp(id: string, memberId: string, deps: { db?: typeof prisma; now?: Date; isBoard?: boolean } = {}): Promise<MemberCompView | null> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const c = await db.competition.findUnique({ where: { id }, include: { entries: true, shipments: true, contributions: true, ...SUGGESTED_FINDINGS } })
  if (!c) return null
  const names = await memberNames(db, [...c.entries.map((e) => e.memberId), ...findingMemberIds(c)])
  return memberCompView(c, memberId, deps.isBoard ?? false, names, now)
}

export type PastCompView = CompetitionView & { allEntries: CompEntryView[]; found: FoundMedalView[] }

export async function listPastComps(deps: { db?: typeof prisma; now?: Date } = {}): Promise<PastCompView[]> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  // No `contributions` include: past comps never show the chip-in total or list, so fetching payer
  // names here would be both an unused over-fetch AND a latent PII footgun if a future edit dropped a
  // past comp into a client component. toCompView tolerates the absent relation.
  // Entries ARE included: the club's competition history ("who entered what") stays visible after
  // a comp is archived — it used to disappear from the page entirely.
  const comps = (await db.competition.findMany({ where: { resultsDate: { lt: awardsCutoff(now) } }, include: { shipments: true, entries: true, ...SUGGESTED_FINDINGS }, orderBy: { shippingDeadline: 'desc' } }) as any[])
    .sort((a, b) => b.shippingDeadline.getTime() - a.shippingDeadline.getTime())
  const names = await memberNames(db, comps.flatMap((c) => [...(c.entries ?? []).map((e: { memberId: string }) => e.memberId), ...findingMemberIds(c)]))
  return comps.map((c) => ({ ...toCompView(c, now), allEntries: (c.entries ?? []).map((e: any) => entryView(e, names.get(e.memberId) ?? null)), found: foundViews(c, names) }))
}

export type MyEntryView = {
  entryId: string; compId: string; compName: string; homepageUrl: string
  shippingDeadline: Date; resultsDate: Date | null; isPast: boolean
  beerName: string; style: string; channel: EntryChannel
  registered: boolean; bottled: boolean
  // Club-shipment rollup for this entry's comp (drives the "Shipped" step of the status trail).
  compShipped: boolean; compDelivered: boolean
  result: string | null; score: number | null
}

/** Everything one member has entered, across active and past comps, newest comp first. */
export async function listMyEntries(memberId: string, deps: { db?: typeof prisma; now?: Date } = {}): Promise<MyEntryView[]> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const comps = (await db.competition.findMany({ include: { entries: true, shipments: true } }) as any[])
  const when = (c: any) => (c.resultsDate ?? c.shippingDeadline).getTime()
  return comps
    .sort((a, b) => when(b) - when(a))
    .flatMap((c) => {
      const ship = rollupShipments(c.shipments ?? [])
      return (c.entries ?? [])
      .filter((e: any) => e.memberId === memberId)
      .map((e: any) => ({
        entryId: e.id, compId: c.id, compName: c.name, homepageUrl: c.homepageUrl,
        shippingDeadline: c.shippingDeadline, resultsDate: c.resultsDate ?? null, isPast: isArchived(c.resultsDate ?? null, now),
        beerName: e.beerName, style: e.style, channel: e.channel as EntryChannel,
        registered: !!e.registered, bottled: !!e.bottled,
        compShipped: ship.shippedAt != null, compDelivered: ship.deliveryStatus === 'delivered',
        result: e.result ?? null, score: e.score ?? null,
      }))
    })
}

export async function listOfficerComps(deps: { db?: typeof prisma; now?: Date } = {}): Promise<OfficerCompView[]> {
  const db = deps.db ?? prisma
  const now = deps.now ?? new Date()
  const comps = await db.competition.findMany({ where: { OR: [{ resultsDate: null }, { resultsDate: { gte: awardsCutoff(now) } }] }, include: { entries: true, shipments: true, contributions: true }, orderBy: { shippingDeadline: 'asc' } })
  const allIds = (comps as any[]).flatMap((c) => (c.entries ?? []).map((e: any) => e.memberId))
  const names = await memberNames(db, allIds)
  return (comps as any[]).map((c) => {
    const entries: CompEntryView[] = (c.entries ?? []).map((e: any) => entryView(e, names.get(e.memberId) ?? null))
    const byMember = new Map<string, { memberId: string; memberName: string | null; entryCount: number; clubShipCount: number; registeredCount: number }>()
    for (const e of entries) {
      let pm = byMember.get(e.memberId)
      if (!pm) { pm = { memberId: e.memberId, memberName: e.memberName, entryCount: 0, clubShipCount: 0, registeredCount: 0 }; byMember.set(e.memberId, pm) }
      pm.entryCount++
      if (e.channel === 'club_ship') pm.clubShipCount++
      if (e.registered) pm.registeredCount++
    }
    return { ...toCompView(c, now), entries, podTotal: podTotal(entries, c.bottlesRequired), perMember: [...byMember.values()] }
  })
}

export function computeBannerItems(comps: OfficerCompView[], memberId: string, isBoard: boolean, now: Date): BannerItem[] {
  const items: BannerItem[] = []
  const daysAway = (d: Date) => Math.ceil((d.getTime() - now.getTime()) / 86400000)
  for (const c of comps) {
    const mine = c.entries.filter((e) => e.memberId === memberId)
    const myClubShip = mine.filter((e) => e.channel === 'club_ship')
    // Member's own approaching items
    if (mine.length) {
      const reg = daysAway(c.registrationDeadline)
      if (reg >= 0 && reg <= BANNER_WINDOW_DAYS && mine.some((e) => !e.registered))
        items.push({ competitionId: c.id, competitionName: c.name, kind: 'register', date: c.registrationDeadline, daysAway: reg, detail: `Register your ${mine.length} entr${mine.length === 1 ? 'y' : 'ies'} on the comp site` })
      // Once the club shipment is shipped, members have nothing left to do —
      // suppress the "deliver your bottles to the shipper" nag.
      if (myClubShip.length && !c.shippedAt) {
        const del = daysAway(c.deliverByDate)
        if (del >= 0 && del <= BANNER_WINDOW_DAYS)
          items.push({ competitionId: c.id, competitionName: c.name, kind: 'deliver', date: c.deliverByDate, daysAway: del, detail: `Deliver your ${myClubShip.length} club-ship entr${myClubShip.length === 1 ? 'y' : 'ies'} to the shipper` })
      }
    }
    // Officer club-wide logistics — also suppressed once shipped (it's done).
    if (isBoard && c.podTotal > 0 && !c.shippedAt) {
      const ship = daysAway(c.shippingDeadline)
      if (ship >= 0 && ship <= BANNER_WINDOW_DAYS)
        items.push({ competitionId: c.id, competitionName: c.name, kind: 'ship', date: c.shippingDeadline, daysAway: ship, detail: `${c.entries.filter((e) => e.channel === 'club_ship').length} club-ship entries · ~${c.podTotal} bottles · 📦 ${formatPlan(planWhalepods(c.podTotal))}` })
    }
  }
  return items.sort((a, b) => a.daysAway - b.daysAway)
}

function validComp(i: NewCompetitionInput): boolean {
  return !!(i.name?.trim() && i.homepageUrl?.trim() && i.registrationDeadline && i.shippingDeadline && i.bottlesRequired >= 1 && i.shippingAddress?.trim())
}

export async function addCompetition(input: NewCompetitionInput, addedById: string, deps: { db?: typeof prisma } = {}): Promise<CompResult> {
  const db = deps.db ?? prisma
  if (!validComp(input)) return { ok: false, reason: 'validation' }
  const c = await db.competition.create({ data: {
    name: input.name.trim(), homepageUrl: input.homepageUrl.trim(),
    registrationDeadline: input.registrationDeadline, shippingDeadline: input.shippingDeadline,
    bottlesRequired: input.bottlesRequired, shippingAddress: input.shippingAddress.trim(),
    dropoffAddress: input.dropoffAddress?.trim() || null, addedById,
    resultsDate: input.resultsDate ?? null,
  } })
  return { ok: true, id: c.id }
}

export async function editCompetition(id: string, patch: Partial<NewCompetitionInput>, actor: { memberId: string; isBoard: boolean }, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  const db = deps.db ?? prisma
  const c = await db.competition.findUnique({ where: { id } })
  if (!c) return { ok: false, reason: 'not_found' }
  if (!actor.isBoard && (c as any).addedById !== actor.memberId) return { ok: false, reason: 'forbidden' }
  const data = compDetailsData(patch)
  if (!data) return { ok: false, reason: 'validation' }
  await db.competition.update({ where: { id }, data })
  return { ok: true }
}

export type CompDetailsPatch = Pick<Partial<NewCompetitionInput>, 'name' | 'homepageUrl' | 'bottlesRequired' | 'shippingAddress' | 'dropoffAddress'>

// The patch arrives from a client-callable server action, so it is UNTRUSTED: copy only
// the editable detail fields (never addedById/id; dates go through setCompDates), and
// validate each one present. null = invalid.
function compDetailsData(patch: CompDetailsPatch): Record<string, unknown> | null {
  const out: Record<string, unknown> = {}
  if (patch.name !== undefined) {
    const v = String(patch.name ?? '').trim(); if (!v) return null; out.name = v
  }
  if (patch.homepageUrl !== undefined) {
    const v = String(patch.homepageUrl ?? '').trim()
    if (!/^https?:\/\/\S+$/i.test(v)) return null
    out.homepageUrl = v
  }
  if (patch.bottlesRequired !== undefined) {
    const v = Number(patch.bottlesRequired); if (!Number.isInteger(v) || v < 1 || v > 24) return null
    out.bottlesRequired = v
  }
  if (patch.shippingAddress !== undefined) {
    const v = String(patch.shippingAddress ?? '').trim(); if (!v) return null; out.shippingAddress = v
  }
  if (patch.dropoffAddress !== undefined) out.dropoffAddress = String(patch.dropoffAddress ?? '').trim() || null
  return out
}

// Set or clear a comp's awards-ceremony date. Narrow on purpose (only resultsDate,
// only a real YYYY-MM-DD) rather than the client-supplied patch editCompetition takes.
// Stored as midnight UTC of that day — the date-only convention isArchived relies on.
/** Parse a strict YYYY-MM-DD into midnight UTC (the comp date-only convention); null if invalid. */
function parseYmd(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return null
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.toISOString().slice(0, 10) === date ? d : null   // rejects rollovers like 2026-02-30
}

export type CompDatesPatch = { registrationDeadline?: string; shippingDeadline?: string; resultsDate?: string | null }

// Edit a comp's dates after it's been added. Narrow on purpose (only these three, only real
// YYYY-MM-DD) rather than the client-supplied patch editCompetition takes. Only the keys present are
// changed. Registration/delivery are required fields (can't be cleared); awards may be cleared.
// Any invalid value rejects the whole edit.
export async function setCompDates(id: string, patch: CompDatesPatch, actor: { memberId: string; isBoard: boolean }, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  const db = deps.db ?? prisma
  const data: { registrationDeadline?: Date; shippingDeadline?: Date; resultsDate?: Date | null } = {}
  for (const key of ['registrationDeadline', 'shippingDeadline'] as const) {
    if (!(key in patch)) continue
    const d = patch[key] ? parseYmd(patch[key] as string) : null
    if (!d) return { ok: false, reason: 'validation' }
    data[key] = d
  }
  if ('resultsDate' in patch) {
    if (patch.resultsDate) {
      const d = parseYmd(patch.resultsDate)
      if (!d) return { ok: false, reason: 'validation' }
      data.resultsDate = d
    } else data.resultsDate = null
  }
  if (Object.keys(data).length === 0) return { ok: false, reason: 'validation' }
  const c = await db.competition.findUnique({ where: { id } })
  if (!c) return { ok: false, reason: 'not_found' }
  if (!actor.isBoard && (c as any).addedById !== actor.memberId) return { ok: false, reason: 'forbidden' }
  await db.competition.update({ where: { id }, data })
  return { ok: true }
}

// Set or clear just the awards-ceremony date ('' / null clears).
export async function setAwardsDate(id: string, date: string | null, actor: { memberId: string; isBoard: boolean }, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  return setCompDates(id, { resultsDate: date || null }, actor, deps)
}

// The trackingUrl UPS guard, reused: matches "UPS" but not "USPS".
function isUpsCarrier(carrier: string | null): boolean {
  if (!carrier) return false
  const c = carrier.toLowerCase()
  return c.includes('ups') && !c.includes('usps')
}

// Add one club-shipped package to a competition. Board-only. Empty tracking
// is a validation no-op (no row created). When the tracking number is a NEW
// UPS number, registers it with 17track so the daily delivery poll can follow
// it — fail-soft (a registration error never blocks saving) and quota-safe
// (never on a non-UPS carrier).
export async function addShipment(
  compId: string, carrier: string | null, tracking: string | null,
  deps: { db?: typeof prisma; now?: Date; registerTracking?: typeof realRegisterTracking } = {},
): Promise<MutResult> {
  const db = deps.db ?? prisma
  const comp = await db.competition.findUnique({ where: { id: compId } })
  if (!comp) return { ok: false, reason: 'not_found' }
  const cc = carrier?.trim() || null
  const tt = tracking?.trim() || null
  if (!tt) return { ok: false, reason: 'validation' }
  await db.shipment.create({
    data: { competitionId: compId, carrier: cc ?? '', tracking: tt, shippedAt: deps.now ?? new Date() },
  })
  if (isUpsCarrier(cc)) {
    const register = deps.registerTracking ?? realRegisterTracking
    // Fail-soft: never let a registration hiccup fail the save; the daily poll self-heals.
    await register(tt, UPS_CARRIER).catch(() => {})
  }
  return { ok: true }
}

// Edit one package's carrier/tracking. Board-only. Re-registers with 17track
// ONLY when the tracking number actually CHANGED and the (possibly new)
// carrier is UPS — quota-safe (never on clear/unchanged/non-UPS).
export async function editShipment(
  shipmentId: string, carrier: string | null, tracking: string | null,
  deps: { db?: typeof prisma; now?: Date; registerTracking?: typeof realRegisterTracking } = {},
): Promise<MutResult> {
  const db = deps.db ?? prisma
  const s = await db.shipment.findUnique({ where: { id: shipmentId } })
  if (!s) return { ok: false, reason: 'not_found' }
  const cc = carrier?.trim() || null
  const tt = tracking?.trim() || null
  // Same rule as addShipment: never allow an empty tracking. A blank tracking
  // would leave an unpollable, linkless "Shipped" package still feeding the
  // rollup. To remove a package, use deleteShipment.
  if (!tt) return { ok: false, reason: 'validation' }
  const changed = tt !== ((s as any).tracking ?? null)
  await db.shipment.update({ where: { id: shipmentId }, data: { carrier: cc ?? '', tracking: tt } })
  if (changed && tt && isUpsCarrier(cc)) {
    const register = deps.registerTracking ?? realRegisterTracking
    // Fail-soft: never let a registration hiccup fail the save; the daily poll self-heals.
    await register(tt, UPS_CARRIER).catch(() => {})
  }
  return { ok: true }
}

// Remove one package from a competition. Board-only.
export async function deleteShipment(shipmentId: string, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  const db = deps.db ?? prisma
  const s = await db.shipment.findUnique({ where: { id: shipmentId } })
  if (!s) return { ok: false, reason: 'not_found' }
  await db.shipment.delete({ where: { id: shipmentId } })
  return { ok: true }
}

export async function deleteCompetition(id: string, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  const db = deps.db ?? prisma
  const c = await db.competition.findUnique({ where: { id } })
  if (!c) return { ok: false, reason: 'not_found' }
  await db.competition.delete({ where: { id } }) // cascades entries
  return { ok: true }
}

export async function addEntry(competitionId: string, input: NewEntryInput, memberId: string, deps: { db?: typeof prisma } = {}): Promise<CompResult> {
  const db = deps.db ?? prisma
  // `input` can arrive from a client-callable action: copy + validate each field, never spread it.
  if (!input || typeof input !== 'object') return { ok: false, reason: 'validation' }
  const beerName = typeof input.beerName === 'string' ? input.beerName.trim() : ''
  const style = typeof input.style === 'string' ? input.style.trim() : ''
  if (!beerName || !style || !CHANNELS.includes(input.channel)) return { ok: false, reason: 'validation' }
  const comp = await db.competition.findUnique({ where: { id: competitionId } })
  if (!comp) return { ok: false, reason: 'not_found' }
  const e = await db.compEntry.create({ data: { competitionId, memberId, beerName, style, channel: input.channel, registered: input.registered === true, bottled: input.bottled === true } })
  return { ok: true, id: e.id }
}

// -- Logging a beer for someone else ------------------------------------------------
// Any member may log for their Dual-membership PARTNER; the board may log for anyone on the
// roster. A partner link is either direction of Member.partnerEmail (the roster often only
// records it on one of the two rows).

type PartnerFields = { emailAddress?: string | null; googleEmail?: string | null; partnerEmail?: string | null }
const normEmail = (e: string | null | undefined) => (e ?? '').trim().toLowerCase()
const realEmail = (e: string | null | undefined) => { const v = normEmail(e); return v.includes('@') ? v : '' }
const emailsOf = (m: PartnerFields) => [realEmail(m.emailAddress), realEmail(m.googleEmail)].filter(Boolean)

/** True when either member's partnerEmail names one of the other's emails (sentinels like "NEEDS UPDATE" never match). */
export function isPartnerPair(a: PartnerFields | null | undefined, b: PartnerFields | null | undefined): boolean {
  if (!a || !b) return false
  const pa = realEmail(a.partnerEmail), pb = realEmail(b.partnerEmail)
  return (!!pa && emailsOf(b).includes(pa)) || (!!pb && emailsOf(a).includes(pb))
}

/** On the current roster: named, and current or not a former member (same pool as the results inbox). */
const ROSTER_WHERE = { name: { not: null }, OR: [{ current: true }, { membershipState: { not: 'former' } }] }
function onRoster(m: { name?: string | null; current?: boolean | null; membershipState?: string | null }): boolean {
  return !!m.name && (!!m.current || m.membershipState !== 'former')
}
const MEMBER_PICK = { id: true, name: true, emailAddress: true, googleEmail: true, partnerEmail: true, current: true, membershipState: true } as const

export type BrewerOption = { id: string; name: string }
export type BrewerChoices = { partners: BrewerOption[]; others: BrewerOption[] }

/** The member's partner(s) (either direction of partnerEmail), excluding themself. */
async function partnersOf(db: typeof prisma, memberId: string): Promise<{ id: string; name: string | null }[]> {
  const me = await db.member.findUnique({ where: { id: memberId }, select: MEMBER_PICK })
  if (!me) return []
  const theirs = realEmail(me.partnerEmail), mine = emailsOf(me)
  const or = [
    // Insensitive: hand-entered emails may differ in case (isPartnerPair re-checks below).
    ...(theirs ? [{ emailAddress: { equals: theirs, mode: 'insensitive' as const } }, { googleEmail: { equals: theirs, mode: 'insensitive' as const } }] : []),
    ...(mine.length ? [{ partnerEmail: { in: mine, mode: 'insensitive' as const } }] : []),
  ]
  if (or.length === 0) return []
  const rows = await db.member.findMany({ where: { id: { not: memberId }, OR: or }, select: MEMBER_PICK })
  return rows.filter((m) => m.id !== memberId && isPartnerPair(me, m))
}

/** Who the "Brewer" picker may offer: partners (everyone) + the whole roster (board only). Primitives only. */
export async function brewerChoices(actor: { memberId: string; isBoard: boolean }, deps: { db?: typeof prisma } = {}): Promise<BrewerChoices> {
  const db = deps.db ?? prisma
  const partners = (await partnersOf(db, actor.memberId))
    .filter((m) => m.name).map((m) => ({ id: m.id, name: m.name as string }))
  if (!actor.isBoard) return { partners, others: [] }
  const taken = new Set([actor.memberId, ...partners.map((p) => p.id)])
  const roster = await db.member.findMany({ where: ROSTER_WHERE, select: { id: true, name: true }, orderBy: { name: 'asc' } })
  const others = roster.filter((m) => m.name && !taken.has(m.id)).map((m) => ({ id: m.id, name: m.name as string }))
  return { partners, others }
}

/** May `actor` log an entry on `targetId`? Self always; partner always; board -> anyone on the roster. */
export async function canLogFor(actor: { memberId: string; isBoard: boolean }, targetId: unknown, deps: { db?: typeof prisma } = {}): Promise<boolean> {
  if (typeof targetId !== 'string' || !targetId) return false
  if (targetId === actor.memberId) return true
  const db = deps.db ?? prisma
  const [me, target] = await Promise.all([
    db.member.findUnique({ where: { id: actor.memberId }, select: MEMBER_PICK }),
    db.member.findUnique({ where: { id: targetId }, select: MEMBER_PICK }),
  ])
  if (!target) return false
  if (isPartnerPair(me, target)) return true
  return actor.isBoard && onRoster(target)
}

/** Are these two (different) members a Dual partner pair? */
async function arePartners(db: typeof prisma, aId: string, bId: string): Promise<boolean> {
  if (!aId || !bId || aId === bId) return false
  const [a, b] = await Promise.all([
    db.member.findUnique({ where: { id: aId }, select: MEMBER_PICK }),
    db.member.findUnique({ where: { id: bId }, select: MEMBER_PICK }),
  ])
  return isPartnerPair(a, b)
}

/**
 * addEntryAction's core: log a beer on the viewer (brewerId absent / self) or on another member
 * they may log for (canLogFor). The entry is created on the TARGET member.
 */
export async function addEntryFor(
  competitionId: string, input: NewEntryInput, actor: { memberId: string; isBoard: boolean }, brewerId: unknown,
  deps: { db?: typeof prisma } = {},
): Promise<CompResult> {
  if (brewerId === undefined || brewerId === null || brewerId === '' || brewerId === actor.memberId) return addEntry(competitionId, input, actor.memberId, deps)
  if (typeof brewerId !== 'string') return { ok: false, reason: 'validation' }
  if (!(await canLogFor(actor, brewerId, deps))) return { ok: false, reason: 'forbidden' }
  return addEntry(competitionId, input, brewerId, deps)
}

const CHANNELS: readonly EntryChannel[] = ['club_ship', 'self_ship', 'dropoff']
const RESULT_KEYS: readonly string[] = ['result', 'score']
// A Dual partner may tick these on the other's entry (and switch how the bottles get there).
const PROGRESS_KEYS: readonly string[] = ['registered', 'bottled', 'channel']
// The board may switch ANY entry's shipping method (e.g. a member hands their bottles to the club).
const BOARD_ANY_KEYS: readonly string[] = [...RESULT_KEYS, 'channel']
export const MAX_SCORE = 50

/** True once a comp's beer-arrives-by (shipping) deadline has passed — results may be reported from then on. */
export function resultsOpen(shippingDeadline: Date | string, now: Date = new Date()): boolean {
  return new Date(shippingDeadline).getTime() < now.getTime()
}

// The patch arrives from a client-callable server action, so it is UNTRUSTED: copy only the
// allowlisted entry fields (never memberId / competitionId / id), validating each one present.
// null = invalid (rejects the whole edit).
function entryPatchData(patch: EntryPatch): Record<string, unknown> | null {
  if (!patch || typeof patch !== 'object') return null
  const out: Record<string, unknown> = {}
  for (const k of ['beerName', 'style'] as const) {
    const v = patch[k]
    if (v === undefined) continue
    if (typeof v !== 'string' || !v.trim()) return null
    out[k] = v.trim()
  }
  if (patch.channel !== undefined) {
    if (!CHANNELS.includes(patch.channel)) return null
    out.channel = patch.channel
  }
  for (const k of ['registered', 'bottled'] as const) {
    const v = patch[k]
    if (v === undefined) continue
    if (typeof v !== 'boolean') return null
    out[k] = v
  }
  if (patch.result !== undefined) {
    const v = patch.result
    if (v === null || v === '') out.result = null
    else if (typeof v === 'string' && (RESULTS as readonly string[]).includes(v)) out.result = v
    else return null
  }
  if (patch.score !== undefined) {
    const v = patch.score
    if (v === null) out.score = null
    else if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_SCORE) out.score = v
    else return null
  }
  return out
}

// Edit one entry. The OWNER may edit any allowlisted field; the BOARD may additionally set
// another member's result/score (and nothing else of theirs). result/score are only accepted
// once the comp is past its shipping deadline. `actor` may be a bare memberId (owner-only).
export async function editEntry(
  entryId: string, patch: EntryPatch, actor: string | { memberId: string; isBoard: boolean },
  deps: { db?: typeof prisma; now?: Date } = {},
): Promise<MutResult> {
  const db = deps.db ?? prisma
  const { memberId, isBoard } = typeof actor === 'string' ? { memberId: actor, isBoard: false } : actor
  const data = entryPatchData(patch)
  if (!data || Object.keys(data).length === 0) return { ok: false, reason: 'validation' }
  const e = await db.compEntry.findUnique({ where: { id: entryId } })
  if (!e) return { ok: false, reason: 'not_found' }
  const isOwner = e.memberId === memberId
  const boardAllowed = Object.keys(data).every((k) => BOARD_ANY_KEYS.includes(k))
  const onlyProgress = Object.keys(data).every((k) => PROGRESS_KEYS.includes(k))
  if (!isOwner && !(isBoard && boardAllowed)) {
    // A Dual partner may tick the partner's Registered / Bottled (nothing else).
    if (!(onlyProgress && await arePartners(db, memberId, e.memberId))) return { ok: false, reason: 'forbidden' }
  }
  if (Object.keys(data).some((k) => RESULT_KEYS.includes(k))) {
    const comp = await db.competition.findUnique({ where: { id: e.competitionId } })
    if (!comp) return { ok: false, reason: 'not_found' }
    if (!resultsOpen(comp.shippingDeadline, deps.now ?? new Date())) return { ok: false, reason: 'validation' }
  }
  await db.compEntry.update({ where: { id: entryId }, data })
  return { ok: true }
}

export async function deleteEntry(entryId: string, memberId: string, deps: { db?: typeof prisma } = {}): Promise<MutResult> {
  const db = deps.db ?? prisma
  const e = await db.compEntry.findUnique({ where: { id: entryId } })
  if (!e) return { ok: false, reason: 'not_found' }
  // Owner, or their Dual partner (who may have logged it for them).
  if ((e as any).memberId !== memberId && !(await arePartners(db, memberId, (e as any).memberId))) return { ok: false, reason: 'forbidden' }
  await db.compEntry.delete({ where: { id: entryId } })
  return { ok: true }
}
