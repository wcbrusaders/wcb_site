import Link from 'next/link'
import { Avatar, Badge, ProgressRing, StatTile } from '@/components/ui'
import type { DashboardRecord, CardKey } from '@/lib/dashboard'
import { fmtDay, renewalState, tenureShort, type RenewalKind } from '@/lib/hub'

// Hub hero: greeting + status badges + renewal ring, then a row of visual
// facts (tenure, last payment, partner, Drive access). Server component.
// Every fact the old label:value cards showed is still here — just as visuals.

const GREEN = '#4ade80'
const AMBER = '#ff9500'
const RED = '#ff6b6b'
const GRAY = '#8a8a8a'

// Status always ships icon + word, never color alone.
const STATUS: Record<RenewalKind, { icon: string; word: string; color: string }> = {
  active: { icon: '✓', word: 'Active', color: GREEN },
  unknown: { icon: '✓', word: 'Active', color: GREEN },
  soon: { icon: '⏳', word: 'Renews soon', color: AMBER },
  expired: { icon: '⚠️', word: 'Expired', color: RED },
  inactive: { icon: '⛔', word: 'Inactive', color: GRAY },
}

function shortMonth(d: Date | null): string {
  if (!d || isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }).replace(' ', " '")
}

export function MembershipHero({ email, rec, cards, partner, now }: {
  email: string
  rec: DashboardRecord
  cards: CardKey[]
  partner: { email: string; name: string | null } | null
  now: Date
}) {
  const r = renewalState(rec, now)
  const st = STATUS[r.kind]
  const ringColor = r.kind === 'soon' ? AMBER : r.kind === 'active' ? GREEN : r.kind === 'expired' ? RED : GRAY
  const renews = fmtDay(rec.expires)
  const tenure = tenureShort(rec.joinDate, now)
  const showTimeline = cards.includes('timeline')
  const needsRenew = r.kind === 'soon' || r.kind === 'expired' || r.kind === 'inactive'

  let center: React.ReactNode
  let caption: string
  if (r.kind === 'active' || r.kind === 'soon') { center = `${r.daysLeft}d`; caption = 'to renew' }
  else if (r.kind === 'expired') { center = <span aria-hidden>⚠️</span>; caption = 'expired' }
  else if (r.kind === 'inactive') { center = <span aria-hidden>⛔</span>; caption = 'inactive' }
  else { center = '—'; caption = 'no date' }

  const ringLabel =
    r.kind === 'active' || r.kind === 'soon' ? `${r.daysLeft} days until renewal${renews ? ` on ${renews}` : ''}`
    : r.kind === 'expired' ? `Membership expired${renews ? ` ${renews}` : ''}`
    : r.kind === 'inactive' ? 'Membership inactive'
    : 'No renewal date on file'

  const factTiles = [
    showTimeline && tenure ? (
      <StatTile key="tenure" label="Member for" icon="🏅" value={tenure}
        sub={rec.joinDate ? `Since ${fmtDay(rec.joinDate)}` : undefined} />
    ) : null,
    showTimeline && rec.paymentDate ? (
      <StatTile key="paid" label="Last paid" icon="💳" value={shortMonth(rec.paymentDate)} sub={fmtDay(rec.paymentDate)} />
    ) : null,
    cards.includes('connections') && partner ? (
      <div key="partner" className="h-full rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)] min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">Partner</p>
        <div className="flex items-center gap-2.5 mt-2 min-w-0">
          <Avatar name={partner.name ?? partner.email} size={36} />
          <div className="min-w-0">
            <div className="font-semibold leading-tight truncate">{partner.name ?? partner.email.split('@')[0]}</div>
            <div className="text-xs text-foreground/50 truncate" title={partner.email}>{partner.email}</div>
          </div>
        </div>
      </div>
    ) : null,
    cards.includes('access') ? (
      <div key="drive" className="h-full rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)]">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">Drive & Calendar</p>
        <div className="flex items-center gap-2.5 mt-2">
          <span aria-hidden className="w-9 h-9 rounded-xl grid place-items-center text-lg shrink-0"
            style={{ background: `color-mix(in srgb, ${rec.resourceAccess ? GREEN : GRAY} 18%, transparent)` }}>
            {rec.resourceAccess ? '✓' : '🔒'}
          </span>
          <span className="font-semibold leading-tight">{rec.resourceAccess ? 'Access granted' : 'Not granted'}</span>
        </div>
      </div>
    ) : null,
  ].filter(Boolean)

  return (
    <section>
      <div className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-5 md:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="flex-1 min-w-0">
          <p className="text-accent font-semibold tracking-widest uppercase text-[11px]">Members Hub</p>
          <h1 className="text-2xl md:text-3xl font-bold mt-1 break-words">Welcome{rec.name ? `, ${rec.name}` : ''}</h1>
          <p className="text-sm text-foreground/50 mt-1 truncate" title={email}>{email}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            <Badge color={st.color}><span aria-hidden>{st.icon}</span> {st.word}</Badge>
            {rec.tier && <Badge color="#7f9cf5">🎟️ {rec.tier}</Badge>}
            {rec.isBoard && <Badge color="#b388ff">⭐ Board Member</Badge>}
          </div>
          {needsRenew && (
            <Link href="/join" className="inline-block mt-3 text-sm font-semibold text-accent hover:underline">Renew membership →</Link>
          )}
        </div>
        <div className="flex sm:flex-col items-center gap-3 sm:gap-1.5 shrink-0">
          <ProgressRing value={r.fraction} color={ringColor} size={116} center={center} caption={caption} label={ringLabel} />
          {renews && (
            <p className="text-xs text-foreground/55 text-left sm:text-center">
              {r.kind === 'expired' ? 'Expired' : 'Renews'}<br className="sm:hidden" /> <span className="font-semibold text-foreground/80">{renews}</span>
            </p>
          )}
        </div>
      </div>

      {factTiles.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3">{factTiles}</div>
      )}
    </section>
  )
}
