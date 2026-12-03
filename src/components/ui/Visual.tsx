import Link from 'next/link'

// Graphical primitives for the members area + homepage (design "System B").
// All are SERVER-SAFE (no hooks) and accept Date | string for any date, because a
// Prisma Date passed into a client component arrives as an ISO string.
//
// Rules (dataviz): numbers/labels use text inks, never the accent/status color;
// status color always ships with an icon + a word, never color alone.

const DAY = 86_400_000
const toMs = (d: Date | string | number) => new Date(d).getTime()

/** Whole days from now until `date` (negative = past). Date-only values are midnight UTC. */
export function daysUntil(date: Date | string | number, now: number = Date.now()): number {
  return Math.ceil((toMs(date) - now) / DAY)
}

// ── StatTile — one big number + label (+ optional sub line / icon) ─────────────
export function StatTile({ label, value, sub, icon, href }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: string; href?: string
}) {
  const inner = (
    <div className="h-full rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:border-accent/40">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">{label}</p>
        {icon && <span aria-hidden className="text-lg opacity-80">{icon}</span>}
      </div>
      <p className="text-3xl font-bold text-foreground mt-1.5 tabular-nums leading-none">{value}</p>
      {sub && <p className="text-xs text-foreground/50 mt-2">{sub}</p>}
    </div>
  )
  return href ? <Link href={href} className="block h-full">{inner}</Link> : inner
}

// ── ProgressRing — single-value meter (0..1). Center shows a value + caption. ──
export function ProgressRing({ value, size = 112, stroke = 10, color = 'var(--accent)', center, caption, label }: {
  value: number; size?: number; stroke?: number; color?: string
  center?: React.ReactNode; caption?: React.ReactNode; label: string
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2c2c2c" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-xl font-bold leading-none tabular-nums">{center}</div>
          {caption && <div className="text-[10px] uppercase tracking-wide text-foreground/50 mt-1">{caption}</div>}
        </div>
      </div>
    </div>
  )
}

// ── CountdownChip — "Reg · 4d" with an urgency scale (icon + word + color) ─────
export type Urgency = 'past' | 'urgent' | 'soon' | 'later'
export function urgencyFor(days: number): Urgency {
  if (days < 0) return 'past'
  if (days <= 3) return 'urgent'
  if (days <= 14) return 'soon'
  return 'later'
}
const URGENCY: Record<Urgency, { cls: string; icon: string }> = {
  past: { cls: 'border-border/50 text-foreground/40', icon: '✓' },
  urgent: { cls: 'border-red-400/60 bg-red-400/10 text-red-300', icon: '⏰' },
  soon: { cls: 'border-accent/50 bg-accent/10 text-accent', icon: '⏳' },
  later: { cls: 'border-border/60 text-foreground/70', icon: '📅' },
}
export function relLabel(days: number): string {
  if (days < -1) return `${-days}d ago`
  if (days === -1) return 'yesterday'
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  return `in ${days}d`
}
// `pastTone="overdue"` is for deadlines that are BAD to miss (a loan due date): past
// renders as red "⚠️ Overdue · 2d ago" instead of the default muted "✓ done" look.
export function CountdownChip({ label, date, now, pastTone = 'done' }: {
  label: string; date: Date | string; now?: number; pastTone?: 'done' | 'overdue'
}) {
  const days = daysUntil(date, now)
  const overdue = pastTone === 'overdue' && days < 0
  const u = overdue ? URGENCY.urgent : URGENCY[urgencyFor(days)]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${u.cls}`}>
      <span aria-hidden>{overdue ? '⚠️' : u.icon}</span>{overdue ? 'Overdue' : label} · {relLabel(days)}
    </span>
  )
}

// ── Stepper — horizontal milestone track (done / current / future) ─────────────
export type StepState = 'done' | 'current' | 'future'
export function Stepper({ steps }: { steps: { key: string; label: string; detail?: React.ReactNode; state: StepState; icon?: string }[] }) {
  return (
    <ol className="flex items-start w-full">
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        const dot = s.state === 'done' ? 'bg-[#4ade80] text-black' : s.state === 'current' ? 'bg-accent text-black ring-4 ring-accent/25' : 'bg-[#2c2c2c] text-foreground/50'
        return (
          <li key={s.key} className="flex-1 flex flex-col items-center relative min-w-0">
            {!last && <span aria-hidden className={`absolute top-3.5 left-1/2 w-full h-0.5 ${s.state === 'done' ? 'bg-[#4ade80]/50' : 'bg-[#2c2c2c]'}`} />}
            <span className={`relative z-[1] w-7 h-7 rounded-full grid place-items-center text-xs font-bold ${dot}`}>
              {s.state === 'done' ? '✓' : (s.icon ?? i + 1)}
            </span>
            <span className={`mt-1.5 text-[10px] uppercase tracking-wide text-center ${s.state === 'current' ? 'text-accent' : 'text-foreground/50'}`}>{s.label}</span>
            {s.detail && <span className="text-xs font-semibold text-foreground/80 text-center">{s.detail}</span>}
          </li>
        )
      })}
    </ol>
  )
}

// ── IconTile — big tappable nav tile with an icon, title and a live count ──────
// `external` opens in a new tab (plain <a target=_blank>), e.g. public site pages.
export function IconTile({ href, icon, title, count, sub, color = '#ff9500', external }: {
  href: string; icon: string; title: string; count?: React.ReactNode; sub?: React.ReactNode; color?: string; external?: boolean
}) {
  const cls = 'group block h-full min-w-0 rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span aria-hidden className="w-11 h-11 rounded-xl grid place-items-center text-2xl" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}>{icon}</span>
        {count != null && <span className="text-2xl font-bold tabular-nums text-foreground">{count}</span>}
      </div>
      <div className="mt-3 font-semibold break-words group-hover:text-accent transition-colors">{title}{external && <span aria-hidden className="text-foreground/40"> ↗</span>}</div>
      {sub && <div className="text-xs text-foreground/50 mt-0.5">{sub}</div>}
    </>
  )
  return external
    ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{body}</a>
    : <Link href={href} className={cls}>{body}</Link>
}

// ── MedalBadge — competition result. Icon + word (never color alone). ──────────
export const RESULTS = ['gold', 'silver', 'bronze', 'hm', 'advanced', 'bos'] as const
export type CompResultKind = (typeof RESULTS)[number]
const MEDAL: Record<CompResultKind, { icon: string; label: string; cls: string }> = {
  bos: { icon: '🏆', label: 'Best of Show', cls: 'border-[#ffd34d]/60 bg-[#ffd34d]/15 text-[#ffe08a]' },
  gold: { icon: '🥇', label: 'Gold', cls: 'border-[#ffd34d]/50 bg-[#ffd34d]/10 text-[#ffe08a]' },
  silver: { icon: '🥈', label: 'Silver', cls: 'border-[#c9d1d9]/50 bg-[#c9d1d9]/10 text-[#dde3e8]' },
  bronze: { icon: '🥉', label: 'Bronze', cls: 'border-[#d08a4a]/50 bg-[#d08a4a]/10 text-[#e8a874]' },
  hm: { icon: '🎖️', label: 'Hon. Mention', cls: 'border-border/60 text-foreground/75' },
  advanced: { icon: '⏫', label: 'Advanced', cls: 'border-[#4ade80]/50 bg-[#4ade80]/10 text-[#86efac]' },
}
export function medalInfo(kind: string | null | undefined) {
  return kind && kind in MEDAL ? MEDAL[kind as CompResultKind] : null
}
export function MedalBadge({ result, score }: { result: string | null | undefined; score?: number | null }) {
  const m = medalInfo(result)
  if (!m && score == null) return null
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${m?.cls ?? 'border-border/60 text-foreground/70'}`}>
      {m && <span aria-hidden>{m.icon}</span>}{m?.label}{m && score != null ? ' · ' : ''}{score != null ? `${score}` : ''}
    </span>
  )
}

// A medal the results finder FOUND that the owner hasn't confirmed yet. Deliberately never
// identical to MedalBadge: dashed border, muted ink, 🔎 + "found · awaiting confirm".
export function FoundMedalBadge({ result, compact = false }: { result: string; compact?: boolean }) {
  const m = medalInfo(result)
  if (!m) return null
  return (
    <span title={`${m.label} — found on the results page, awaiting confirm`}
      className="inline-flex items-center gap-1 rounded-full border border-dashed border-border/70 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-foreground/55">
      <span aria-hidden className="opacity-70">{m.icon}</span>{m.label}
      <span className="font-normal text-foreground/40">· <span aria-hidden>🔎</span>{compact ? ' found' : ' found · awaiting confirm'}</span>
    </span>
  )
}

// ── Avatar / AvatarStack — initials discs for people ───────────────────────────
const AV_COLORS = ['#ff9500', '#4ade80', '#60a5fa', '#c084fc', '#f472b6', '#facc15', '#2dd4bf', '#fb7185']
function hash(s: string) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h }
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '?').trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
export function Avatar({ name, size = 28 }: { name: string | null | undefined; size?: number }) {
  const c = AV_COLORS[hash(name ?? '?') % AV_COLORS.length]
  return (
    <span title={name ?? undefined} className="inline-grid place-items-center rounded-full font-bold text-black ring-2 ring-background shrink-0"
      style={{ width: size, height: size, background: c, fontSize: Math.round(size * 0.38) }}>
      {initials(name)}
    </span>
  )
}
/** Collapse a per-ENTRY name list to one row per PERSON (first-seen order) + their entry count. */
export function uniquePeople(names: (string | null | undefined)[]): { name: string | null; count: number }[] {
  const byName = new Map<string | null, number>()
  for (const n of names) { const k = n ?? null; byName.set(k, (byName.get(k) ?? 0) + 1) }
  return [...byName].map(([name, count]) => ({ name, count }))
}

// One disc per PERSON (callers pass one name per entry; a member with 5 beers is one badge,
// its tooltip says "· 5 entries").
export function AvatarStack({ names, max = 6, size = 28 }: { names: (string | null | undefined)[]; max?: number; size?: number }) {
  const people = uniquePeople(names)
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <span className="inline-flex items-center -space-x-2" aria-label={people.map((p) => p.name ?? 'Member').join(', ')}>
      {shown.map((p, i) => (
        <span key={i} title={`${p.name ?? 'Member'}${p.count > 1 ? ` · ${p.count} entries` : ''}`} className="inline-flex">
          <Avatar name={p.name} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span className="inline-grid place-items-center rounded-full bg-[#2c2c2c] text-foreground/70 font-semibold ring-2 ring-background"
          style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>+{extra}</span>
      )}
    </span>
  )
}

// ── MiniBar — tiny horizontal proportion bar (e.g. club-ship vs registered) ────
export function MiniBar({ parts, label }: { parts: { value: number; color: string; name: string }[]; label: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  return (
    <span className="flex h-2 w-full rounded-full overflow-hidden gap-[2px] bg-[#2c2c2c]" role="img" aria-label={label}>
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.name} title={`${p.name}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </span>
  )
}
