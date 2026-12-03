import type { RecentPayments as Data } from '@/lib/membership/recent-payments'
import { Badge, EmptyState } from '@/components/ui'

const fmt = (d: Date | string | null) => {
  if (!d) return '—'
  const x = new Date(d) // RSC boundary safety: Dates can arrive as strings
  return x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

// Board panel: recent renewals/sign-ups straight off the roster, plus any PayPal payment that reached
// the site but didn't apply. Server component (no hooks).
export function RecentPayments({ data }: { data: Data }) {
  const { entries, issues, totals, windowDays } = data
  return (
    <div className="rounded-2xl border p-5 md:p-6 bg-[linear-gradient(#1c1c1c,#161616)]" style={{ borderColor: '#2c2c2c' }}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-4">
        <p className="text-sm text-foreground/80">
          Last {windowDays} days: <strong className="text-foreground">{totals.renewedPeople}</strong> renewed ·{' '}
          <strong className="text-foreground">{totals.newPeople}</strong> joined
          <span className="text-foreground/45"> (people — a Dual counts as two)</span>
        </p>
      </div>

      {issues.length > 0 && (
        <div className="mb-5 rounded-xl border px-4 py-3" style={{ borderColor: 'color-mix(in srgb, #e5484d 40%, #2c2c2c)', background: 'color-mix(in srgb, #e5484d 7%, transparent)' }}>
          <p className="text-[11px] font-semibold uppercase tracking-widest mb-2" style={{ color: '#e5484d' }}>
            ⚠ {issues.length} PayPal payment{issues.length === 1 ? '' : 's'} didn&apos;t apply
          </p>
          <ul className="space-y-2">
            {issues.map((i) => (
              <li key={i.txnId} className="text-sm">
                <span className="text-foreground/50 tabular-nums mr-2">{fmt(i.createdAt)}</span>
                <span className="text-foreground font-medium">{i.payerName || i.payerEmail || 'Unknown payer'}</span>
                {i.payerName && i.payerEmail && <span className="text-foreground/45"> · {i.payerEmail}</span>}
                <span className="text-foreground/60 tabular-nums"> · ${i.amount.toFixed(2)}</span>
                <p className="text-foreground/70 text-xs mt-0.5">{i.label}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState icon="💳">No renewals or sign-ups in the last {windowDays} days.</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-foreground/50 text-left">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Paid</th>
                <th className="py-1.5 pr-3 font-medium">Member</th>
                <th className="py-1.5 pr-3 font-medium">Type</th>
                <th className="py-1.5 pr-3 font-medium">Now expires</th>
                <th className="py-1.5 font-medium">Via</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.names.join('|') + String(e.date)} className="border-t" style={{ borderColor: '#262626' }}>
                  <td className="py-2 pr-3 text-foreground/60 tabular-nums whitespace-nowrap">{fmt(e.date)}</td>
                  <td className="py-2 pr-3 text-foreground">
                    {e.names.join(' & ')}
                    {e.tier && <span className="text-foreground/45 text-xs"> · {e.tier === 'Couple' ? 'Dual' : e.tier}</span>}
                  </td>
                  <td className="py-2 pr-3">
                    <Badge color={e.kind === 'New' ? '#0ca30c' : '#3e8ef7'}>{e.kind === 'New' ? 'New member' : 'Renewed'}</Badge>
                    {e.lapsed && <span className="ml-1"><Badge color="#e5484d">Lapsed?</Badge></span>}
                  </td>
                  <td className="py-2 pr-3 text-foreground/70 tabular-nums whitespace-nowrap">{fmt(e.expires)}</td>
                  <td className="py-2 text-xs text-foreground/55 whitespace-nowrap">{e.paypal ? '✅ PayPal (auto)' : 'Roster'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] text-foreground/40 mt-3">
            From the roster&apos;s Payment Date column, so cash and hand-entered renewals show too. &ldquo;PayPal (auto)&rdquo; = the site applied it from PayPal
            (tracked from this update on).
          </p>
        </div>
      )}
    </div>
  )
}
