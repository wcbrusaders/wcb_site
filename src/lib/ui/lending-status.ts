// Presentation helpers for the library + equipment pages (design "System B").
// Pure: type-only import from lib/lending, no db/react. Dates accept
// Date | string because a Prisma Date crossing into a 'use client' component
// arrives as an ISO string.

const DAY = 86_400_000

type LendingItem = {
  availableCount: number
  totalCount: number
  myLoan: { dueAt: Date | string } | null
}

/** True when the viewer's loan on this item is past due. */
export function isOverdue(item: Pick<LendingItem, 'myLoan'>, now: number = Date.now()): boolean {
  return !!item.myLoan && new Date(item.myLoan.dueAt).getTime() < now
}

export type LendingStats = {
  /** Copies on the shelf right now. */
  available: number
  /** Copies checked out by anyone. */
  onLoan: number
  /** Titles the viewer currently has. */
  mine: number
  /** Of the viewer's titles, how many are overdue. */
  myOverdue: number
  /** Whole days until the viewer's soonest due date (null when they have none). */
  myNextDueDays: number | null
}

export function lendingStats(items: LendingItem[], now: number = Date.now()): LendingStats {
  let available = 0, onLoan = 0, mine = 0, myOverdue = 0
  let soonest: number | null = null
  for (const i of items) {
    available += i.availableCount
    onLoan += Math.max(0, i.totalCount - i.availableCount)
    if (i.myLoan) {
      mine++
      const due = new Date(i.myLoan.dueAt).getTime()
      if (due < now) myOverdue++
      if (soonest == null || due < soonest) soonest = due
    }
  }
  return { available, onLoan, mine, myOverdue, myNextDueDays: soonest == null ? null : Math.ceil((soonest - now) / DAY) }
}

export type AvailabilityTone = 'mine' | 'available' | 'out'
export type Availability = { tone: AvailabilityTone; icon: string; word: string; detail: string; cls: string }

// Status color ALWAYS ships with an icon + a word (never color alone).
const TONE: Record<AvailabilityTone, { icon: string; word: string; cls: string }> = {
  mine: { icon: '📌', word: 'You have it', cls: 'border-accent/50 bg-accent/10 text-accent' },
  available: { icon: '✓', word: 'Available', cls: 'border-[#4ade80]/40 bg-[#4ade80]/10 text-[#86efac]' },
  out: { icon: '⏳', word: 'All out', cls: 'border-border/60 text-foreground/60' },
}

/** Availability pill for one title, from the viewer's point of view. (Due/overdue
 *  for the viewer's own loan is the CountdownChip's job, shown beside it.) */
export function availability(item: LendingItem): Availability {
  const tone: AvailabilityTone = item.myLoan ? 'mine' : item.availableCount > 0 ? 'available' : 'out'
  return { tone, ...TONE[tone], detail: `${item.availableCount}/${item.totalCount}` }
}
