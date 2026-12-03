// WhalePod shipping-box planner for club shipments.
//
// The club stocks these bottle-case sizes. Edit this list if you buy different ones.
export const WHALEPOD_SIZES = [24, 12, 6, 4] as const

// "Fewest boxes, generally": using one FEWER box is preferred unless it would leave more than
// this many extra empty slots (empties get padded). Raise it to favour fewer boxes harder,
// lower it to favour snug packing.
export const EXTRA_BOX_WORTH = 5

export type WhalepodPlan = {
  bottles: number
  boxes: { size: number; count: number }[]   // largest first
  totalBoxes: number
  capacity: number
  empty: number
}

/**
 * Pick boxes for `bottles`: minimise (boxes × EXTRA_BOX_WORTH + empty slots); ties → fewer boxes,
 * then fewer empties. Coin-change DP over exact capacities n … n + largest box.
 */
export function planWhalepods(bottles: number, sizes: readonly number[] = WHALEPOD_SIZES): WhalepodPlan {
  const n = Math.max(0, Math.floor(Number.isFinite(bottles) ? bottles : 0))
  if (n === 0 || sizes.length === 0) return { bottles: n, boxes: [], totalBoxes: 0, capacity: 0, empty: 0 }
  const desc = [...new Set(sizes)].filter((s) => s > 0).sort((a, b) => b - a)
  const maxCap = n + desc[0]
  // minBoxes[c] = fewest boxes whose sizes sum to exactly c; pick[c] = a size used (largest-first preference)
  const minBoxes = new Array<number>(maxCap + 1).fill(Infinity)
  const pick = new Array<number>(maxCap + 1).fill(0)
  minBoxes[0] = 0
  for (let c = 1; c <= maxCap; c++) {
    for (const s of desc) {
      if (s <= c && minBoxes[c - s] + 1 < minBoxes[c]) { minBoxes[c] = minBoxes[c - s] + 1; pick[c] = s }
    }
  }
  let best = -1
  for (let c = n; c <= maxCap; c++) {
    if (!Number.isFinite(minBoxes[c])) continue
    if (best < 0) { best = c; continue }
    const cost = (x: number) => minBoxes[x] * EXTRA_BOX_WORTH + (x - n)
    const [a, b] = [cost(c), cost(best)]
    if (a < b || (a === b && (minBoxes[c] < minBoxes[best] || (minBoxes[c] === minBoxes[best] && c < best)))) best = c
  }
  const counts = new Map<number, number>()
  for (let c = best; c > 0; c -= pick[c]) counts.set(pick[c], (counts.get(pick[c]) ?? 0) + 1)
  const boxes = [...counts].map(([size, count]) => ({ size, count })).sort((a, b) => b.size - a.size)
  return { bottles: n, boxes, totalBoxes: minBoxes[best], capacity: best, empty: best - n }
}

/** "1× 24 · 1× 6" (empty string when there's nothing to pack). */
export function formatPlan(plan: WhalepodPlan): string {
  return plan.boxes.map((b) => `${b.count}× ${b.size}`).join(' · ')
}
