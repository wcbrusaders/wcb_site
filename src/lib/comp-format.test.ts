import { test, it, expect, describe } from 'vitest'
import { channelBadge, daysUntil, isUrgent, deliverBannerState, humanDate, relDays, compTimeline, compSteps, isMedal, entryStats, groupByYear, dayDate, nextAction, NEXT_CAPTION, clubMedalStats, pastBeerChips, compTitle } from './comp-format'

test('channelBadge maps each channel to label + variant', () => {
  expect(channelBadge('club_ship')).toEqual({ label: 'Club ships', variant: 'club' })
  expect(channelBadge('self_ship')).toEqual({ label: 'I ship it', variant: 'self' })
  expect(channelBadge('dropoff')).toEqual({ label: 'Drop-off', variant: 'drop' })
})

test('channelBadge falls back to neutral for an unknown channel (never throws)', () => {
  expect(channelBadge('mystery')).toEqual({ label: 'mystery', variant: 'neutral' })
  expect(channelBadge('')).toEqual({ label: '', variant: 'neutral' })
})

const NOW = new Date('2026-09-01T00:00:00Z')
const plus = (d: number) => new Date(NOW.getTime() + d * 86400000)

test('daysUntil uses ceil day math (matches the banner)', () => {
  expect(daysUntil(plus(7), NOW)).toBe(7)
  expect(daysUntil(plus(0), NOW)).toBe(0)
  expect(daysUntil(new Date(NOW.getTime() + 0.5 * 86400000), NOW)).toBe(1) // half a day -> ceil to 1
})

test('isUrgent: upcoming and within 7 days (7 yes, 8 no, today yes, PAST no)', () => {
  expect(isUrgent(plus(7), NOW)).toBe(true)
  expect(isUrgent(plus(8), NOW)).toBe(false)
  expect(isUrgent(plus(0), NOW)).toBe(true)     // today
  expect(isUrgent(plus(-1), NOW)).toBe(false)   // past is NOT urgent (was the '-6 days' bug)
})

test('deliverBannerState: hidden when shipped, upcoming/passed otherwise', () => {
  // shipped (officer already set shippedAt) -> nag gone regardless of date
  expect(deliverBannerState(plus(3), plus(-1), NOW)).toBe('hidden')
  expect(deliverBannerState(plus(-6), '2026-08-25T00:00:00Z', NOW)).toBe('hidden')
  // not shipped, future/today deadline -> upcoming countdown
  expect(deliverBannerState(plus(3), null, NOW)).toBe('upcoming')
  expect(deliverBannerState(plus(0), null, NOW)).toBe('upcoming')
  // not shipped, past deadline -> passed (quiet 'was <date>', not a negative countdown)
  expect(deliverBannerState(plus(-6), null, NOW)).toBe('passed')
})

test('humanDate: short "Mon D" (UTC), tolerant of Date | ISO string', () => {
  expect(humanDate(new Date('2026-09-20T12:00:00Z'))).toBe('Sep 20')
  expect(humanDate('2026-01-05T12:00:00Z')).toBe('Jan 5')
  expect(humanDate(null)).toBe('—')
})

test('relDays: relative label for a date vs now', () => {
  expect(relDays(plus(19), NOW)).toBe('in 19d')
  expect(relDays(plus(1), NOW)).toBe('in 1d')
  expect(relDays(plus(0), NOW)).toBe('today')
  expect(relDays(plus(-1), NOW)).toBe('passed')
  expect(relDays(plus(-6), NOW)).toBe('passed')
})

test('compTimeline: 4-step state (register -> arrives -> delivered -> awards)', () => {
  // register within 7d (upcoming), arrival far out (future), not shipped
  const base = { registrationDeadline: plus(5), shippingDeadline: plus(19), shippedAt: null, deliveryStatus: null, deliveredAt: null }
  const t1 = compTimeline(base, NOW)
  expect(t1.map((s) => s.key)).toEqual(['register', 'arrives', 'delivered', 'awards'])
  expect(t1.find((s) => s.key === 'delivered')!.state).toBe('pending')
  expect(t1.find((s) => s.key === 'register')!.state).toBe('upcoming')
  expect(t1.find((s) => s.key === 'arrives')!.state).toBe('future')

  // past register, shipped + delivered: register done, arrives done, delivered done
  const t2 = compTimeline({ registrationDeadline: plus(-30), shippingDeadline: plus(-10), shippedAt: plus(-12), deliveryStatus: 'delivered', deliveredAt: plus(-8) }, NOW)
  expect(t2.find((s) => s.key === 'register')!.state).toBe('done')
  expect(t2.find((s) => s.key === 'delivered')!.state).toBe('done')
  expect(t2.find((s) => s.key === 'delivered')!.date).toEqual(plus(-8))
})

test('compTimeline: awards step — TBD when unset, then future / upcoming / done by the ceremony date', () => {
  const base = { registrationDeadline: plus(-30), shippingDeadline: plus(-10), shippedAt: null, deliveryStatus: null, deliveredAt: null }
  const awards = (resultsDate: Date | string | null | undefined) =>
    compTimeline({ ...base, resultsDate }, NOW).find((s) => s.key === 'awards')!

  // no awards date set → pending with no date (card shows "TBD")
  expect(awards(null)).toMatchObject({ label: 'Awards', state: 'pending', date: null })
  expect(awards(undefined)).toMatchObject({ state: 'pending', date: null })
  // more than a week out → future; within a week → upcoming; ceremony day itself → upcoming
  expect(awards(plus(20)).state).toBe('future')
  expect(awards(plus(3)).state).toBe('upcoming')
  expect(awards(plus(0)).state).toBe('upcoming')
  // after the ceremony → done, and the date is carried through for display
  expect(awards(plus(-2))).toMatchObject({ state: 'done', date: plus(-2) })
  // RSC boundary: an ISO string date works the same as a Date
  expect(awards(plus(3).toISOString()).state).toBe('upcoming')
})

// Date fields serialize to ISO STRINGS when a server component passes them to a
// client component (RSC boundary). daysUntil/isUrgent must tolerate a string (or
// a number) date, not throw `.getTime is not a function`. This is the prod bug
// that 500'd the competitions page.
test('daysUntil/isUrgent accept an ISO string date (RSC-serialized), not just a Date', () => {
  const iso7 = plus(7).toISOString()
  expect(() => daysUntil(iso7, NOW)).not.toThrow()
  expect(daysUntil(iso7, NOW)).toBe(7)
  expect(isUrgent(iso7, NOW)).toBe(true)
  expect(isUrgent(plus(8).toISOString(), NOW)).toBe(false)
})

describe('compSteps (Stepper model: Register -> Beer arrives by -> Awards)', () => {
  const N = new Date('2026-09-01T12:00:00Z')
  const at = (d: number) => new Date(N.getTime() + d * 86400000)
  const states = (c: Parameters<typeof compSteps>[0]) => compSteps(c, N).map((s) => s.state)

  test('first not-done step is current, later ones future', () => {
    expect(states({ registrationDeadline: at(5), shippingDeadline: at(20), shippedAt: null, resultsDate: at(40) })).toEqual(['current', 'future', 'future'])
    expect(states({ registrationDeadline: at(-5), shippingDeadline: at(20), shippedAt: null, resultsDate: at(40) })).toEqual(['done', 'current', 'future'])
    expect(states({ registrationDeadline: at(-30), shippingDeadline: at(-5), shippedAt: null, resultsDate: at(4) })).toEqual(['done', 'done', 'current'])
  })

  test('arrives is done once the club shipment has shipped, even before the deadline', () => {
    expect(states({ registrationDeadline: at(-5), shippingDeadline: at(10), shippedAt: at(-1), resultsDate: null })).toEqual(['done', 'done', 'current'])
  })

  test('awards TBD (null date) is current-but-dateless once the rest is done; never done', () => {
    const s = compSteps({ registrationDeadline: at(-30), shippingDeadline: at(-5), shippedAt: null, resultsDate: null }, N)
    expect(s[2]).toMatchObject({ key: 'awards', state: 'current', date: null })
  })

  test('accepts ISO strings (RSC boundary)', () => {
    expect(compSteps({ registrationDeadline: at(-5).toISOString(), shippingDeadline: at(5).toISOString(), shippedAt: null }, N).map((s) => s.state))
      .toEqual(['done', 'current', 'future'])
  })
})

test('isMedal / entryStats: podium results count as medals; HM / advanced do not', () => {
  expect(['bos', 'gold', 'silver', 'bronze'].every(isMedal)).toBe(true)
  expect([null, undefined, 'hm', 'advanced', 'platinum'].some(isMedal)).toBe(false)
  expect(entryStats([
    { compId: 'a', result: 'gold' }, { compId: 'a', result: 'hm' }, { compId: 'b', result: null }, { compId: 'c', result: 'bos' },
  ])).toEqual({ comps: 3, beers: 4, medals: 2 })
  expect(entryStats([])).toEqual({ comps: 0, beers: 0, medals: 0 })
})

test('groupByYear: newest year first, order kept within a year, strings ok', () => {
  const items = [{ n: 1, d: '2025-03-01T00:00:00Z' }, { n: 2, d: '2026-01-05T00:00:00Z' }, { n: 3, d: '2025-11-01T00:00:00Z' }]
  expect(groupByYear(items, (i) => i.d)).toEqual([{ year: 2026, items: [items[1]] }, { year: 2025, items: [items[0], items[2]] }])
})

// ── nextAction ─────────────────────────────────────────────────────────────────
describe('nextAction', () => {
  // NOW = 2026-09-01. Reg Sep 10, beer arrives Sep 20 (→ deliver-by Sep 13), awards Oct 3.
  const C = (over: Record<string, unknown> = {}) => ({
    id: 'c1', registrationDeadline: plus(9) as Date | string, shippingDeadline: plus(19) as Date | string, resultsDate: plus(32) as Date | string | null,
    deliverByDate: plus(12) as Date | string | null, shippedAt: null as Date | string | null, ...over,
  })
  const E = (over: Record<string, unknown> = {}) => ({ channel: 'club_ship', registered: true, bottled: true, result: null as string | null, score: null as number | null, ...over })
  const HREF = '/members/competitions/c1#your-beers'
  const PAST = { registrationDeadline: plus(-60), shippingDeadline: plus(-30), deliverByDate: plus(-37), resultsDate: plus(-5) }

  test('1 not entered + registration open: Register by {reg}, CTA Add my beer', () => {
    expect(nextAction(C(), [], NOW)).toEqual({ kind: 'register', label: 'Register by Sep 10', verb: 'Register by', date: plus(9), cta: { label: 'Add my beer →', href: '/members/competitions/c1#add-beer', variant: 'primary' } })
  })
  test('1 registration closing today still counts as open', () => {
    expect(nextAction(C({ registrationDeadline: plus(0) }), [], NOW).kind).toBe('register')
  })
  test('2 entered but an entry is unregistered + reg open: Finish registering', () => {
    const a = nextAction(C(), [E(), E({ registered: false })], NOW)
    expect(a.kind).toBe('finish-register')
    expect(a.label).toBe('Finish registering by Sep 10')
    expect(a.cta?.variant).toBe('secondary')
    expect(a.date).toEqual(plus(9))
    expect(a.cta?.href).toBe(HREF)
  })
  test('2 unregistered entry after registration closed does not nag', () => {
    expect(nextAction(C({ registrationDeadline: plus(-1) }), [E({ registered: false })], NOW).kind).toBe('arrives')
  })
  test('3 club-ship entry not bottled + deliver-by ahead: Bottle & drop off by {deliverBy}', () => {
    const a = nextAction(C(), [E({ bottled: false })], NOW)
    expect(a).toMatchObject({ kind: 'bottle', label: 'Bottle & drop off by Sep 13', date: plus(12) })
    expect(a.cta).toEqual({ label: '🍾 Mark bottled', href: HREF, variant: 'secondary' })
  })
  test('3 deliver-by derived from the shipping deadline when not supplied', () => {
    expect(nextAction(C({ deliverByDate: null }), [E({ bottled: false })], NOW).label).toBe('Bottle & drop off by Sep 13')
  })
  test('3 skipped when the club box shipped, deliver-by passed, or the unbottled entry is not club-ship', () => {
    expect(nextAction(C({ shippedAt: plus(-1) }), [E({ bottled: false })], NOW).kind).toBe('arrives')
    expect(nextAction(C({ registrationDeadline: plus(-20), deliverByDate: plus(-1), shippingDeadline: plus(6) }), [E({ bottled: false })], NOW).kind).toBe('arrives')
    expect(nextAction(C(), [E({ channel: 'self_ship', bottled: false })], NOW).kind).toBe('arrives')
  })
  test('2 beats 3 (registering comes before bottling)', () => {
    expect(nextAction(C(), [E({ registered: false, bottled: false })], NOW).kind).toBe('finish-register')
  })
  test('4 all set before the deadline: Beer arrives by {ship}, no CTA', () => {
    expect(nextAction(C(), [E()], NOW)).toEqual({ kind: 'arrives', label: 'Beer arrives by Sep 20', verb: 'Beer arrives by', date: plus(19), cta: null })
  })
  test('4 not entered and registration closed: still shows the arrives milestone', () => {
    expect(nextAction(C({ registrationDeadline: plus(-1) }), [], NOW).kind).toBe('arrives')
  })
  test('5 shipping passed, awards ahead: Awards {date}', () => {
    const a = nextAction(C({ registrationDeadline: plus(-30), shippingDeadline: plus(-2), deliverByDate: plus(-9) }), [E()], NOW)
    expect(a).toEqual({ kind: 'awards', label: 'Awards Oct 3', verb: 'Awards', date: plus(32), cta: null })
  })
  test('5 awards today still counts as ahead', () => {
    expect(nextAction(C({ registrationDeadline: plus(-30), shippingDeadline: plus(-2), resultsDate: plus(0) }), [E()], NOW).kind).toBe('awards')
  })
  test('6 results open + an entry with no result: Add your result', () => {
    const a = nextAction(C(PAST), [E({ result: 'gold' }), E()], NOW)
    expect(a).toEqual({ kind: 'add-result', label: 'Add your result', verb: 'Add your result', date: null, cta: { label: '🏅 Add result', href: HREF, variant: 'primary' } })
  })
  test('6 a score alone counts as a reported result', () => {
    expect(nextAction(C(PAST), [E({ score: 31 })], NOW).kind).toBe('done')
  })
  test('6 beats awards-TBD when the awards date is unset', () => {
    expect(nextAction(C({ ...PAST, resultsDate: null }), [E()], NOW).kind).toBe('add-result')
  })
  test('7 shipping passed, no awards date, nothing to report: Awards TBD', () => {
    expect(nextAction(C({ ...PAST, resultsDate: null }), [], NOW)).toEqual({ kind: 'awards-tbd', label: 'Awards TBD', verb: 'Awards TBD', date: null, cta: null })
  })
  test('8 all past, all results in (or never entered): Done', () => {
    expect(nextAction(C(PAST), [E({ result: 'silver' })], NOW)).toEqual({ kind: 'done', label: 'Done', verb: 'Done', date: null, cta: null })
    expect(nextAction(C(PAST), [], NOW).kind).toBe('done')
  })
  test('accepts ISO strings (dates cross the RSC boundary as strings)', () => {
    const iso = (d: Date) => d.toISOString()
    expect(nextAction(C({ registrationDeadline: iso(plus(9)), shippingDeadline: iso(plus(19)), deliverByDate: iso(plus(12)), resultsDate: iso(plus(32)) }), [], NOW).label).toBe('Register by Sep 10')
    expect(nextAction(C({ registrationDeadline: iso(plus(-1)), shippingDeadline: iso(plus(19)), deliverByDate: iso(plus(12)) }), [E({ bottled: false })], NOW).label).toBe('Bottle & drop off by Sep 13')
    expect(nextAction(C({ ...PAST, shippingDeadline: iso(plus(-30)), resultsDate: iso(plus(3)) }), [E()], NOW).kind).toBe('awards')
  })
  test('every kind has a caption', () => {
    for (const k of ['register', 'finish-register', 'bottle', 'arrives', 'awards', 'add-result', 'awards-tbd', 'done'] as const) expect(NEXT_CAPTION[k]).toBeTruthy()
  })
})

// ── clubMedalStats ─────────────────────────────────────────────────────────────
describe('clubMedalStats', () => {
  let n = 0
  const e = (memberId: string, memberName: string | null, result: string | null) => ({ id: `e${++n}`, memberId, memberName, beerName: `Beer ${n}`, style: 'S', result, score: null })
  test('counts podium medals only (HM/advanced excluded), golds, comps with entries; ranks leaders', () => {
    const s = clubMedalStats([
      { id: 'a', allEntries: [e('m1', 'Jordan', 'gold'), e('m2', 'Peter', 'silver'), e('m2', 'Peter', 'hm')] },
      { id: 'b', allEntries: [e('m2', 'Peter', 'bronze'), e('m3', 'Ann', 'bos'), e('m3', 'Ann', 'advanced')] },
      { id: 'c', allEntries: [] },
    ])
    expect(s).toMatchObject({ medals: 4, golds: 1, compsEntered: 2 })
    // Peter (2) first; Ann (BOS) and Jordan (gold) tie on count + top-tier, so by name.
    expect(s.leaders.map((l) => `${l.name}:${l.medals.join(',')}`)).toEqual(['Peter:silver,bronze', 'Ann:bos', 'Jordan:gold'])
  })
  test('leader medals are sorted podium-first', () => {
    const s = clubMedalStats([{ id: 'a', allEntries: [e('m1', 'J', 'bronze'), e('m1', 'J', 'bos'), e('m1', 'J', 'gold')] }])
    expect(s.leaders[0].medals).toEqual(['bos', 'gold', 'bronze'])
  })
  test('de-dupes a comp passed twice (active + past lists overlap)', () => {
    const c = { id: 'a', allEntries: [e('m1', 'Jordan', 'gold')] }
    expect(clubMedalStats([c, c])).toMatchObject({ medals: 1, golds: 1, compsEntered: 1 })
  })
  test('found medals count (and say so) without double counting confirmed ones', () => {
    const f = (id: string, memberId: string, result: string, over: Record<string, unknown> = {}) =>
      ({ id, status: 'suggested', memberId, memberName: memberId === 'm1' ? 'Alex Sample' : 'Robin Test', result, beerName: `Found ${id}`, style: 'S', entryId: null, ...over })
    const s = clubMedalStats([
      { id: 'a', allEntries: [e('m1', 'Alex Sample', 'gold'), e('m2', 'Robin Test', null)], found: [
        f('f1', 'm1', 'gold', { entryId: 'x-confirmed' }),   // standalone
        f('f2', 'm2', 'silver', { entryId: undefined }),     // standalone
        f('f3', 'm2', 'bronze', { status: 'dismissed' }),    // never shows
      ] },
      { id: 'b', allEntries: [], found: [f('f4', 'm2', 'gold')] }, // a found-only comp still counts as entered
    ])
    expect(s).toMatchObject({ medals: 4, golds: 3, compsEntered: 2, awaiting: 3, goldsAwaiting: 2 })
    const robin = s.leaders.find((l) => l.memberId === 'm2')!
    expect(robin.medals).toEqual([])
    expect(robin.found).toEqual(['gold', 'silver'])
    expect(s.leaders[0].memberId).toBe('m1') // both have 2; m1 has 2 golds vs 1
  })
  test('a confirmed finding (entry has the result) is counted once, via the entry', () => {
    const entry = e('m1', 'Alex Sample', 'silver')
    const s = clubMedalStats([{ id: 'a', allEntries: [entry], found: [
      { id: 'f1', status: 'confirmed', memberId: 'm1', memberName: 'Alex Sample', result: 'silver', beerName: entry.beerName, style: 'S', entryId: entry.id },
      { id: 'f2', status: 'suggested', memberId: 'm1', memberName: 'Alex Sample', result: 'silver', beerName: entry.beerName, style: 'S', entryId: entry.id },
    ] }])
    expect(s).toMatchObject({ medals: 1, awaiting: 0 })
  })
  test('empty input', () => {
    expect(clubMedalStats([])).toEqual({ medals: 0, golds: 0, compsEntered: 0, leaders: [], awaiting: 0, goldsAwaiting: 0 })
  })
})

test('dayDate: "Fri, Jan 10" in UTC; tolerant of strings/null', () => {
  expect(dayDate('2025-01-10T00:00:00Z')).toBe('Fri, Jan 10')
  expect(dayDate(new Date('2026-01-16T00:00:00Z'))).toBe('Fri, Jan 16')
  expect(dayDate(null)).toBe('—')
  expect(dayDate('garbage')).toBe('—')
})

describe('pastBeerChips', () => {
  const e = (beerName: string, style: string, result: string | null = null) => ({ beerName, style, result })
  test('distinct name+style, newest-first order kept, case/space-insensitive', () => {
    const chips = pastBeerChips([e('Hazy Daze', '21C Hazy IPA'), e('Quad', 'Belgian Quad'), e(' hazy  daze ', '21c hazy ipa'), e('Hazy Daze', 'NEIPA')])
    expect(chips.map((c) => `${c.beerName}/${c.style}`)).toEqual(['Hazy Daze/21C Hazy IPA', 'Quad/Belgian Quad', 'Hazy Daze/NEIPA'])
  })
  test('best podium medal across repeats (bos > gold > silver > bronze); HM/advanced ignored', () => {
    const chips = pastBeerChips([e('A', 'S', 'bronze'), e('A', 'S', 'gold'), e('A', 'S', 'silver'), e('B', 'S', 'hm'), e('C', 'S', null), e('C', 'S', 'bos')])
    expect(chips.map((c) => c.medal)).toEqual(['gold', null, 'bos'])
  })
  test('caps at max (default 8) and skips blank rows', () => {
    const many = Array.from({ length: 12 }, (_, i) => e(`Beer ${i}`, 'Style'))
    expect(pastBeerChips(many)).toHaveLength(8)
    expect(pastBeerChips(many, 3).map((c) => c.beerName)).toEqual(['Beer 0', 'Beer 1', 'Beer 2'])
    expect(pastBeerChips([e('', 'Style'), e('X', '  ')])).toEqual([])
  })
})

describe('compTitle', () => {
  it('appends the year (from the shipping deadline) so repeating annual comps are distinguishable', () => {
    expect(compTitle('Coastal Cup', '2027-01-20T00:00:00.000Z')).toBe('Coastal Cup 2027')
    expect(compTitle('Coastal Cup', new Date('2026-11-02T00:00:00Z'))).toBe('Coastal Cup 2026')
  })
  it('leaves names that already carry a year alone', () => {
    expect(compTitle('SHA Open 2026', '2026-03-01T00:00:00Z')).toBe('SHA Open 2026')
    expect(compTitle("Dixie Cup '26", '2026-10-01T00:00:00Z')).toBe("Dixie Cup '26")
  })
  it('falls back to the bare name on a missing/invalid date', () => {
    expect(compTitle('Coastal Cup', null)).toBe('Coastal Cup')
    expect(compTitle('Coastal Cup', 'nope')).toBe('Coastal Cup')
  })
})
