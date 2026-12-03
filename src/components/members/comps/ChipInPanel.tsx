import type { ContributionView } from '@/lib/competitions'
import { humanDate } from '@/lib/comp-format'
import { Avatar } from '@/components/ui'
import { ChipInButton } from '@/components/members/ChipInButton'
import { PANEL, EYEBROW } from './shared'

// Chip in for shipping (server component): public total + PayPal button. The contributor list
// is board-only — non-board viewers get `contributions: []` from the data layer (names never
// reach their browser); `viewerIsBoard` here only mirrors that.
export function ChipInPanel({ total, contributions, donateUrl, viewerIsBoard, showButton }: {
  total: number; contributions: ContributionView[]; donateUrl: string; viewerIsBoard: boolean; showButton: boolean
}) {
  return (
    <div className={PANEL}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className={EYEBROW}>💸 Raised</p>
          <p className="mt-0.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums">${total.toFixed(2)}</span>
            {showButton && <span className="text-xs text-foreground/50">$15 suggested</span>}
          </p>
        </div>
        {showButton && <ChipInButton donateUrl={donateUrl} />}
      </div>
      {viewerIsBoard && contributions.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {contributions.map((c, i) => (
            <li key={i} className="text-sm flex items-center gap-2 text-foreground/60">
              <Avatar name={c.payerName ?? 'Anonymous'} size={22} />
              <span className="flex-1 min-w-0 truncate text-foreground/75">{c.payerName ?? 'Anonymous'}</span>
              <span className="font-semibold text-foreground tabular-nums">${c.amount.toFixed(2)}</span>
              <span className="text-xs w-12 text-right">{humanDate(c.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
