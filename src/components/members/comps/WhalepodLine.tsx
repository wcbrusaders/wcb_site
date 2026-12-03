import { planWhalepods } from '@/lib/whalepods'

// Officer packing hint: which WhalePod cases a club shipment of `bottles` needs.
// Server-safe (no hooks) so both the Officer tab and the client ShippingPanel can render it.
export function WhalepodLine({ bottles, className = '' }: { bottles: number; className?: string }) {
  const plan = planWhalepods(bottles)
  if (plan.totalBoxes === 0) return null
  return (
    <div className={`flex items-center gap-1.5 flex-wrap text-xs ${className}`} aria-label={`WhalePods needed for ${plan.bottles} bottles`}>
      <span className="text-foreground/50 font-semibold uppercase tracking-wide text-[10px] mr-0.5">📦 WhalePods</span>
      {plan.boxes.map((b) => (
        <span key={b.size} className="inline-flex items-center gap-1 rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 font-semibold text-foreground tabular-nums">
          {b.count}× <span className="text-foreground/70 font-medium">{b.size}-bottle</span>
        </span>
      ))}
      {plan.empty > 0 && <span className="text-foreground/45 tabular-nums">· {plan.empty} empty → pad</span>}
    </div>
  )
}
