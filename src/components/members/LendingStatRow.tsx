import { StatTile, relLabel } from '@/components/ui'
import { lendingStats } from '@/lib/ui/lending-status'
import type { TitleView } from '@/lib/lending'

// Library / equipment headline numbers: on the shelf · out with anyone · yours.
// Server component (Dates are real here). "Mine" jumps to the #mine section.
export function LendingStatRow({ items, nowMs }: { items: TitleView[]; nowMs: number }) {
  const s = lendingStats(items, nowMs)
  const mineSub = s.myOverdue > 0
    ? <span className="text-red-300"><span aria-hidden>⚠️</span> {s.myOverdue} overdue</span>
    : s.myNextDueDays != null ? `next due ${relLabel(s.myNextDueDays)}` : undefined
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-8">
      <StatTile label="On shelf" icon="✅" value={s.available} />
      <StatTile label="On loan" icon="📤" value={s.onLoan} />
      <StatTile label="Mine" icon="📌" value={s.mine} sub={mineSub} href={s.mine > 0 ? '#mine' : undefined} />
    </div>
  )
}
