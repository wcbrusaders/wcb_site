import { test, expect } from 'vitest'
import { lendingStats, availability, isOverdue } from './lending-status'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const item = (availableCount: number, totalCount: number, dueAt?: string) =>
  ({ availableCount, totalCount, myLoan: dueAt ? { dueAt } : null })

test('lendingStats sums copies and the viewer’s loans (ISO-string dates OK)', () => {
  const s = lendingStats([item(2, 3), item(0, 1, '2026-12-01T00:00:00Z'), item(0, 2, '2026-12-10T00:00:00Z'), item(1, 1)], NOW)
  expect(s).toEqual({ available: 3, onLoan: 4, mine: 2, myOverdue: 1, myNextDueDays: -2 })
})
test('lendingStats with no loans', () => {
  expect(lendingStats([], NOW)).toEqual({ available: 0, onLoan: 0, mine: 0, myOverdue: 0, myNextDueDays: null })
})
test('availability: mine beats shelf state; every tone has icon + word', () => {
  expect(availability(item(1, 2, '2026-12-20T00:00:00Z')).tone).toBe('mine')
  expect(availability(item(1, 2, '2026-12-01T00:00:00Z')).tone).toBe('mine')
  expect(availability(item(1, 2))).toMatchObject({ tone: 'available', word: 'Available', detail: '1/2' })
  expect(availability(item(0, 2))).toMatchObject({ tone: 'out', word: 'All out' })
  for (const a of [item(1, 1), item(0, 1), item(0, 1, '2026-12-01'), item(0, 1, '2027-01-01')].map((i) => availability(i))) {
    expect(a.icon.length).toBeGreaterThan(0); expect(a.word.length).toBeGreaterThan(0)
  }
  expect(isOverdue(item(0, 1, new Date(NOW - 1).toISOString()), NOW)).toBe(true)
})
