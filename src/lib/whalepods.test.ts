import { describe, it, expect } from 'vitest'
import { planWhalepods, formatPlan, WHALEPOD_SIZES } from './whalepods'

const sizes = (n: number) => planWhalepods(n).boxes.flatMap((b) => Array(b.count).fill(b.size)).sort((a, b) => b - a)

describe('planWhalepods — fewest boxes, unless one fewer box wastes > EXTRA_BOX_WORTH empty slots', () => {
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
  it('a nearly-empty big box loses to a snug pair (13 → 12+4, not a 24 with 11 empty)', () => {
    expect(sizes(13)).toEqual([12, 4])
    expect(sizes(18)).toEqual([12, 6])   // 24 would leave 6 empty: more than the 5-slot allowance
  })
  it('a box that is mostly full stays single (20 → one 24, 4 empty)', () => {
    expect(sizes(20)).toEqual([24])
    expect(sizes(9)).toEqual([12])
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
