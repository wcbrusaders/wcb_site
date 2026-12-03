import { test, expect, describe } from 'vitest'
import { renewalState, tenureShort, loanSummary, compMilestones, fmtDay, listMyOpenLoans, partnerName } from './hub'

type Db = NonNullable<NonNullable<Parameters<typeof partnerName>[1]>['db']>

const NOW = new Date('2026-12-02T12:00:00Z')
const d = (s: string) => new Date(`${s}T00:00:00Z`)

describe('renewalState', () => {
  test('inactive member -> inactive, empty ring', () => {
    expect(renewalState({ current: false, expires: d('2027-06-01') }, NOW)).toMatchObject({ kind: 'inactive', fraction: 0 })
  })
  test('no expiry -> unknown', () => {
    expect(renewalState({ current: true, expires: null }, NOW)).toEqual({ kind: 'unknown', daysLeft: null, fraction: 0 })
  })
  test('past expiry -> expired with negative days', () => {
    const s = renewalState({ current: true, expires: d('2026-11-20') }, NOW)
    expect(s.kind).toBe('expired')
    expect(s.daysLeft).toBeLessThan(0)
    expect(s.fraction).toBe(0)
  })
  test('within 30 days -> soon', () => {
    const s = renewalState({ current: true, expires: d('2026-12-20') }, NOW)
    expect(s).toMatchObject({ kind: 'soon', daysLeft: 18 })
    expect(s.fraction).toBeCloseTo(18 / 365)
  })
  test('half a year out -> active, ~half ring', () => {
    const s = renewalState({ current: true, expires: d('2027-06-03') }, NOW)
    expect(s.kind).toBe('active')
    expect(s.fraction).toBeCloseTo(183 / 365, 2)
  })
  test('more than a year out clamps to a full ring', () => {
    expect(renewalState({ current: true, expires: d('2028-06-01') }, NOW).fraction).toBe(1)
  })
  test('accepts ISO strings (RSC boundary)', () => {
    expect(renewalState({ current: true, expires: '2026-12-20T00:00:00.000Z' }, NOW).kind).toBe('soon')
  })
  test('invalid date -> unknown', () => {
    expect(renewalState({ current: true, expires: new Date('nope') }, NOW).kind).toBe('unknown')
  })
})

describe('tenureShort', () => {
  test('null/future -> empty', () => {
    expect(tenureShort(null, NOW)).toBe('')
    expect(tenureShort(d('2027-01-01'), NOW)).toBe('')
  })
  test('under a month', () => expect(tenureShort(d('2026-11-20'), NOW)).toBe('<1 mo'))
  test('months', () => expect(tenureShort(d('2026-07-02'), NOW)).toBe('5 mo'))
  test('one year (singular)', () => expect(tenureShort(d('2025-12-01'), NOW)).toBe('1 yr'))
  test('years (plural), drops remainder months', () => expect(tenureShort(d('2024-05-10'), NOW)).toBe('2 yrs'))
  test('day-of-month not yet reached', () => expect(tenureShort(d('2025-12-15'), NOW)).toBe('11 mo'))
})

describe('loanSummary', () => {
  const loans = [
    { category: 'equipment' as const, dueAt: d('2026-12-10') },
    { category: 'equipment' as const, dueAt: d('2026-11-28') },
    { category: 'book' as const, dueAt: '2026-12-30T00:00:00.000Z' },
  ]
  test('equipment: counts, overdue, soonest', () => {
    const s = loanSummary(loans, 'equipment', NOW)
    expect(s.count).toBe(2)
    expect(s.overdue).toBe(1)
    expect(s.soonestDue?.toISOString().slice(0, 10)).toBe('2026-11-28')
  })
  test('book: string dates normalized', () => {
    const s = loanSummary(loans, 'book', NOW)
    expect(s).toMatchObject({ count: 1, overdue: 0 })
    expect(s.soonestDue).toBeInstanceOf(Date)
  })
  test('none', () => expect(loanSummary([], 'book', NOW)).toEqual({ count: 0, overdue: 0, soonestDue: null }))
})

describe('compMilestones', () => {
  test('awards omitted until set', () => {
    expect(compMilestones({ registrationDeadline: d('2027-01-01'), shippingDeadline: d('2027-02-01'), resultsDate: null }).map((m) => m.key))
      .toEqual(['register', 'arrive'])
  })
  test('all three in order', () => {
    expect(compMilestones({ registrationDeadline: d('2027-01-01'), shippingDeadline: '2027-02-01T00:00:00Z', resultsDate: d('2027-03-01') }).map((m) => m.key))
      .toEqual(['register', 'arrive', 'awards'])
  })
})

test('fmtDay: date-only renders the UTC day', () => {
  expect(fmtDay(d('2027-05-01'))).toBe('May 1, 2027')
  expect(fmtDay(null)).toBe('')
  expect(fmtDay('garbage')).toBe('')
})

test('listMyOpenLoans maps category + due date, filters by member and unreturned', async () => {
  let where: unknown
  const db = { loan: { findMany: async (q: { where: unknown }) => { where = q.where; return [
    { dueAt: d('2026-12-10'), copy: { item: { category: 'book' } } },
    { dueAt: d('2026-12-11'), copy: null },
  ] } } } as unknown as Db
  const out = await listMyOpenLoans('m1', { db })
  expect(where).toEqual({ memberId: 'm1', returnedAt: null })
  expect(out.map((l) => l.category)).toEqual(['book', 'equipment'])
})

test('partnerName: skips sentinel emails without querying', async () => {
  let called = false
  const db = { member: { findFirst: async () => { called = true; return { name: 'Pat' } } } } as unknown as Db
  expect(await partnerName('NEEDS UPDATE', { db })).toBeNull()
  expect(called).toBe(false)
  expect(await partnerName('Pat@Example.com', { db })).toBe('Pat')
})
