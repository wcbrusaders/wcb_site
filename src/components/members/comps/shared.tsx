import Link from 'next/link'
import type { NextAction } from '@/lib/comp-format'
import { daysUntil, dayDate, NEXT_CAPTION } from '@/lib/comp-format'
import { ProgressRing, medalInfo, RESULTS } from '@/components/ui'

// Small presentational pieces shared by the competitions tabs + detail page.
// No hooks — usable from server AND client components.

export const PANEL = 'rounded-xl border border-border/60 bg-background/40 p-3.5'
export const EYEBROW = 'text-[11px] font-semibold uppercase tracking-wide text-foreground/45'
export const STYLE_COLOR = '#93c5fd'
export const compHref = (id: string) => `/members/competitions/${id}`

// One step of an entry's status trail: icon + word, green when done (never color alone).
// Pass onClick to make it a tap-to-toggle button.
export function TrailChip({ done, icon, label, onClick, disabled, title }: {
  done: boolean; icon?: string; label: string; onClick?: () => void; disabled?: boolean; title?: string
}) {
  const cls = `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
    done ? 'border-[#4ade80]/40 bg-[#4ade80]/10 text-[#86efac]' : 'border-border/60 text-foreground/50'}`
  const body = <><span aria-hidden>{done ? '✓' : (icon ?? '○')}</span>{label}</>
  if (!onClick) return <span className={cls}>{body}</span>
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={done} title={title}
      className={`${cls} py-1 hover:border-accent/60 disabled:opacity-50 transition-colors`}>{body}</button>
  )
}
export const Sep = () => <span aria-hidden className="text-foreground/25 text-xs">›</span>

// Third trail step: where an entry's bottles are, by channel (+ the club shipment rollup).
export function DeliveryChip({ channel, shipped, delivered }: { channel: string; shipped: boolean; delivered: boolean }) {
  if (channel === 'club_ship') {
    if (delivered) return <TrailChip done label="Delivered" />
    if (shipped) return <TrailChip done label="Shipped" />
    return <TrailChip done={false} icon="🚚" label="Shipped" />
  }
  return channel === 'self_ship' ? <TrailChip done={false} icon="📮" label="I ship it" /> : <TrailChip done={false} icon="📍" label="Drop-off" />
}

// "🥇×2 🥈×1" — compact medal tally, podium order.
export function MedalTally({ results }: { results: (string | null)[] }) {
  const counts = RESULTS.map((k) => ({ k, n: results.filter((r) => r === k).length })).filter((x) => x.n > 0)
  if (counts.length === 0) return null
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/75">
      {counts.map(({ k, n }) => { const m = medalInfo(k)!; return <span key={k} title={`${m.label} ×${n}`}><span aria-hidden>{m.icon}</span>×{n}</span> })}
    </span>
  )
}

const NO_DATE_ICON: Partial<Record<NextAction['kind'], string>> = { 'add-result': '🏅', 'awards-tbd': '🏆', done: '✓' }

// Urgency scale for a next-step countdown: ≤3d red, ≤14d accent, later gray. Icon + color
// always travel together (never color alone).
export function nextUrgency(days: number | null): { ring: string; text: string; icon: string } {
  if (days == null) return { ring: '#4ade80', text: 'text-foreground/70', icon: '✓' }
  if (days <= 3) return { ring: '#f87171', text: 'text-red-300', icon: '⏰' }
  if (days <= 14) return { ring: 'var(--accent)', text: 'text-accent', icon: '⏳' }
  return { ring: '#5a5a5a', text: 'text-foreground/70', icon: '📅' }
}
export function actionDays(action: NextAction, nowMs: number): number | null {
  return action.date == null ? null : Math.max(0, daysUntil(action.date, new Date(nowMs)))
}

// Countdown ring for a comp's next milestone: big day count with "DAYS" under it.
// `nowMs` comes from the server so server + client render the same number.
export function NextRing({ action, nowMs, size = 84, stroke = 8 }: { action: NextAction; nowMs: number; size?: number; stroke?: number }) {
  const days = actionDays(action, nowMs)
  const u = nextUrgency(days)
  if (days == null) {
    return (
      <ProgressRing value={action.kind === 'done' ? 1 : 0} size={size} stroke={stroke} color={u.ring} label={NEXT_CAPTION[action.kind]}
        center={<span className="text-2xl">{NO_DATE_ICON[action.kind] ?? '•'}</span>} />
    )
  }
  return (
    <ProgressRing value={1 - Math.min(days, 30) / 30} size={size} stroke={stroke} color={u.ring}
      label={`${days} days ${NEXT_CAPTION[action.kind]}`}
      center={<span className="text-2xl">{days}</span>}
      caption={days === 0 ? 'today' : days === 1 ? 'day' : 'days'} />
  )
}

// "⏰ Register by **Fri, Jan 10**" — urgency icon + colored verb + bold date.
export function NextLine({ action, nowMs, className = '' }: { action: NextAction; nowMs: number; className?: string }) {
  const u = nextUrgency(actionDays(action, nowMs))
  return (
    <p className={`text-sm ${className}`}>
      <span aria-hidden>{u.icon} </span>
      <span className={u.text}>{action.verb}</span>
      {action.date != null && <> <b className="font-bold text-foreground">{dayDate(action.date)}</b></>}
    </p>
  )
}

// Full-width CTA bar at the bottom of a tile / hero. primary = solid accent, secondary = accent
// outline, null = muted "nothing to do".
export function CtaBar({ cta }: { cta: { label: string; href: string; variant: 'primary' | 'secondary' } | null }) {
  const base = 'block w-full rounded-xl py-2.5 px-3 text-center text-sm font-semibold transition-colors'
  if (!cta) return <div className={`${base} border border-border/50 text-foreground/45 font-medium`}>Nothing to do — fingers crossed 🤞</div>
  return (
    <Link href={cta.href} className={`${base} relative z-[1] ${cta.variant === 'primary'
      ? 'bg-accent hover:bg-accent-hover text-black'
      : 'border border-accent/70 text-accent hover:bg-accent/10'}`}>{cta.label}</Link>
  )
}

