import Link from 'next/link'
import type { MyEntryView } from '@/lib/competitions'
import { resultsOpen } from '@/lib/competitions'
import { entryStats, groupByYear, isMedal, compTitle } from '@/lib/comp-format'
import { Badge, EmptyState, StatTile } from '@/components/ui'
import { EntryResultControl } from '@/components/members/EntryResultControl'
import { TrailChip, Sep, DeliveryChip, STYLE_COLOR, compHref } from './shared'

const when = (e: { resultsDate: Date | string | null; shippingDeadline: Date | string }) => e.resultsDate ?? e.shippingDeadline

// "My beers" tab (server component): every entry I've made, newest first, grouped by year.
// Before results open: the Registered › Bottled › Shipped trail. After: medal / "Add result".
export function MyBeersTab({ mine, nowMs }: { mine: MyEntryView[]; nowMs: number }) {
  if (mine.length === 0) {
    return <EmptyState icon="🍺">No beers yet. <Link href="/members/competitions" className="text-accent hover:underline">Pick a comp →</Link></EmptyState>
  }
  const stats = entryStats(mine)
  const now = new Date(nowMs)
  return (
    <>
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        <StatTile label="Comps" value={stats.comps} icon="🏁" />
        <StatTile label="Beers" value={stats.beers} icon="🍺" />
        <StatTile label="Medals" value={stats.medals} icon="🏅" />
      </div>
      {groupByYear(mine, when).map(({ year, items }) => (
        <div key={year} className="mt-6">
          <p className="text-xs font-bold tabular-nums text-foreground/45 mb-2">{year}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {items.map((b) => {
              const open = resultsOpen(b.shippingDeadline, now)
              return (
                <li key={b.entryId} className={`rounded-2xl border p-3.5 bg-[linear-gradient(#1c1c1c,#161616)] ${isMedal(b.result) ? 'border-[#ffd34d]/35' : 'border-[#2c2c2c]'}`}>
                  <p className="font-semibold leading-snug break-words">{b.beerName}</p>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1">
                    <Badge color={STYLE_COLOR}>{b.style}</Badge>
                    <Link href={compHref(b.compId)} className="text-xs text-foreground/50 hover:text-accent break-words">🏆 {compTitle(b.compName, b.shippingDeadline)} →</Link>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap mt-2.5">
                    {open ? (
                      <EntryResultControl entryId={b.entryId} result={b.result} score={b.score} canEdit />
                    ) : (
                      <>
                        <TrailChip done={b.registered} icon="📝" label="Registered" />
                        <Sep />
                        <TrailChip done={b.bottled} icon="🍾" label="Bottled" />
                        <Sep />
                        <DeliveryChip channel={b.channel} shipped={b.compShipped} delivered={b.compDelivered} />
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}
