import type { PastCompView, MyEntryView } from '@/lib/competitions'
import { resultsOpen } from '@/lib/competitions'
import { humanDate, entryStats, groupByYear, isMedal } from '@/lib/comp-format'
import { SectionLabel, Badge, EmptyState, StatTile, AvatarStack, Avatar, MedalBadge, medalInfo, RESULTS } from '@/components/ui'
import { EntryResultControl } from '@/components/members/EntryResultControl'

// Competition history (server component). Two views of the same data:
//  - "My entries": headline stats + every beer the viewer has entered (active AND past), by year.
//  - "Past competitions": every archived comp as a card with its entrants + medals.
// Results (medal + score) are reported per entry by its owner (or board) once the comp is past
// its shipping deadline — EntryResultControl renders the inline editor; the server re-checks.

const STYLE_COLOR = '#93c5fd'
const when = (e: { resultsDate: Date | string | null; shippingDeadline: Date | string }) => e.resultsDate ?? e.shippingDeadline

// "🥇×2 🥈×1" — compact medal tally for a past comp, podium order.
function MedalTally({ results }: { results: (string | null)[] }) {
  const counts = RESULTS.map((k) => ({ k, n: results.filter((r) => r === k).length })).filter((x) => x.n > 0)
  if (counts.length === 0) return null
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/75">
      {counts.map(({ k, n }) => { const m = medalInfo(k)!; return <span key={k} title={`${m.label} ×${n}`}><span aria-hidden>{m.icon}</span>×{n}</span> })}
    </span>
  )
}

export function CompetitionHistory({ past, mine, viewerId, isBoard }: { past: PastCompView[]; mine: MyEntryView[]; viewerId: string; isBoard: boolean }) {
  const stats = entryStats(mine)
  const years = groupByYear(mine, when)

  return (
    <div className="mt-10">
      <SectionLabel icon="🍺">My entries</SectionLabel>
      {mine.length === 0 ? (
        <EmptyState icon="🍺">You haven&apos;t logged any entries yet — add one to an active comp above.</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 md:gap-3">
            <StatTile label="Comps" value={stats.comps} icon="🏁" />
            <StatTile label="Beers" value={stats.beers} icon="🍺" />
            <StatTile label="Medals" value={stats.medals} icon="🏅" />
          </div>
          {years.map(({ year, items }) => (
            <div key={year} className="mt-5">
              <p className="text-xs font-bold tabular-nums text-foreground/45 mb-2">{year}</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {items.map((b) => (
                  <li key={b.entryId} className={`rounded-2xl border p-3.5 bg-[linear-gradient(#1c1c1c,#161616)] ${isMedal(b.result) ? 'border-[#ffd34d]/35' : 'border-[#2c2c2c]'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug break-words">{b.beerName}</p>
                        <a href={b.homepageUrl} target="_blank" rel="noreferrer" className="text-xs text-foreground/50 hover:text-accent break-words">{b.compName} ↗</a>
                      </div>
                      {!b.isPast && <Badge color="#4ade80">Active</Badge>}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-2">
                      <Badge color={STYLE_COLOR}>{b.style}</Badge>
                      <EntryResultControl entryId={b.entryId} result={b.result} score={b.score} canEdit={resultsOpen(b.shippingDeadline)} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}

      {past.length > 0 && (
        <>
          <SectionLabel icon="🏅">Past competitions · {past.length}</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            {past.map((c) => {
              const entries = [...c.allEntries].sort((a, b) => (a.memberName ?? '').localeCompare(b.memberName ?? ''))
              const canReport = resultsOpen(c.shippingDeadline)
              return (
                <details key={c.id} className="group rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] open:border-accent/30">
                  <summary className="cursor-pointer list-none">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug break-words">{c.name}</p>
                      <Badge color="#ff9500">🍺 {c.allEntries.length}</Badge>
                    </div>
                    <p className="text-xs text-foreground/45 mt-0.5">🏆 Awards {c.resultsDate ? humanDate(c.resultsDate) : '—'}</p>
                    <div className="flex items-center justify-between gap-2 mt-3 min-h-7">
                      {entries.length > 0
                        ? <AvatarStack names={entries.map((e) => e.memberName ?? 'Member')} size={26} />
                        : <span className="text-xs text-foreground/40">No club entries</span>}
                      <MedalTally results={c.allEntries.map((e) => e.result)} />
                    </div>
                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-foreground/45 group-open:hidden">▾ Entries</span>
                  </summary>
                  {entries.length > 0 && (
                    <ul className="mt-3 space-y-2 border-t border-border/50 pt-3">
                      {entries.map((e) => (
                        <li key={e.id} className="flex items-start gap-2">
                          <Avatar name={e.memberName ?? 'Member'} size={24} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm leading-tight"><span className="font-medium">{e.beerName}</span> <span className="text-foreground/45 text-xs">· {e.memberName ?? 'Member'}</span></p>
                            <div className="flex items-center gap-1.5 flex-wrap mt-1">
                              <Badge color={STYLE_COLOR}>{e.style}</Badge>
                              {(e.memberId === viewerId || isBoard) && canReport
                                ? <EntryResultControl entryId={e.id} result={e.result} score={e.score} canEdit />
                                : <MedalBadge result={e.result} score={e.score} />}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <a href={c.homepageUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs text-accent hover:underline">Competition site ↗</a>
                </details>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
