import { describe, it, expect } from 'vitest'
import { planWhalepods, formatPlan, WHALEPOD_SIZES, MAX_EMPTY } from './whalepods'

const sizes = (n: number) => planWhalepods(n).boxes.flatMap((b) => Array(b.count).fill(b.size)).sort((a, b) => b - a)

describe('planWhalepods — fewest boxes with at most MAX_EMPTY (6) empty slots, then snuggest', () => {
  it('club stocks 4, 6, 12, 24-bottle cases', () => {
    expect([...WHALEPOD_SIZES].sort((a, b) => a - b)).toEqual([4, 6, 12, 24])
  })
  it('nothing to pack → no boxes', () => {
    expect(planWhalepods(0)).toEqual({ bottles: 0, boxes: [], totalBoxes: 0, capacity: 0, empty: 0 })
    expect(planWhalepods(-3).totalBoxes).toBe(0)
  })
  it('exact single boxes', () => {
    expect(sizes(4)).toEqual([4])
    expect(sizes(6)).toEqual([6])
    expect(sizes(12)).toEqual([12])
    expect(sizes(24)).toEqual([24])
  })
  it('small counts round up into the smallest box that fits', () => {
    expect(sizes(1)).toEqual([4])
    expect(sizes(5)).toEqual([6])
    expect(sizes(7)).toEqual([12])
  })
  it('one box beats several, even with empty slots (22 → one 24)', () => {
    expect(sizes(22)).toEqual([24])
    expect(planWhalepods(22)).toMatchObject({ totalBoxes: 1, capacity: 24, empty: 2 })
  })
  it('one big box only when it is nearly full: 18 → one 24 (6 empty), 19 → one 24', () => {
    expect(sizes(18)).toEqual([24])
    expect(sizes(19)).toEqual([24])
    expect(planWhalepods(18)).toMatchObject({ totalBoxes: 1, empty: 6 })
  })
  it('too much waste splits instead: 13 → 12+4, 15 → 12+4, 17 → 12+6', () => {
    expect(sizes(13)).toEqual([12, 4])
    expect(sizes(15)).toEqual([12, 4])
    expect(sizes(16)).toEqual([12, 4])
    expect(sizes(17)).toEqual([12, 6])
  })
  it('never more than MAX_EMPTY empty slots', () => {
    for (let n = 1; n <= 120; n++) expect(planWhalepods(n).empty).toBeLessThanOrEqual(MAX_EMPTY)
    expect(sizes(9)).toEqual([12])
    expect(sizes(37)).toEqual([24, 12, 4])
  })
  it('over 24: fewest boxes, then snuggest', () => {
    expect(sizes(26)).toEqual([24, 4])
    expect(sizes(30)).toEqual([24, 6])
    expect(sizes(36)).toEqual([24, 12])
    expect(sizes(48)).toEqual([24, 24])
    expect(sizes(49)).toEqual([24, 24, 4])
  })
  it('groups identical boxes, largest first', () => {
    expect(planWhalepods(48).boxes).toEqual([{ size: 24, count: 2 }])
    expect(formatPlan(planWhalepods(30))).toBe('1× 24 · 1× 6')
    expect(formatPlan(planWhalepods(0))).toBe('')
  })
})
