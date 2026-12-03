import Link from 'next/link'
import type { OfficerCompView } from '@/lib/competitions'
import { channelBadge, humanDate, compTitle } from '@/lib/comp-format'
import { WhalepodLine } from '@/components/members/comps/WhalepodLine'
import { SectionLabel, StatTile, Avatar, MiniBar, CountdownChip, MedalBadge } from '@/components/ui'

const CLUB = '#ff9500'
const REG = '#4ade80'
const OTHER = '#5a5a5a'

// Officer-only club shipping view: how many bottles to pack per comp, and who's shipping what.
export function OfficerCompetitions({ comps }: { comps: OfficerCompView[] }) {
  if (comps.length === 0) return null
  return (
    <section>
      <SectionLabel icon="🚚">Club shipping · officers</SectionLabel>
      <div className="space-y-4">
        {comps.map((c) => {
          const clubEntries = c.entries.filter((e) => e.channel === 'club_ship').length
          return (
            <div key={c.id} className="rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)]">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <Link href={`/members/competitions/${c.id}`} className="font-semibold leading-snug break-words min-w-0 hover:text-accent">{compTitle(c.name, c.shippingDeadline)} →</Link>
                <CountdownChip label={`Arrives ${humanDate(c.shippingDeadline)}`} date={c.shippingDeadline} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-3 md:gap-4 mt-3 items-start">
                <div className="space-y-2">
                  <StatTile label="To pack" value={c.podTotal} icon="🍾" sub={`🚚 ${clubEntries} × 🍾 ${c.bottlesRequired}`} />
                  <WhalepodLine bottles={c.podTotal} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-3 text-[10px] uppercase tracking-wide text-foreground/45 mb-2 flex-wrap">
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: CLUB }} />Club-ship</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: REG }} />Registered</span>
                  </div>
                  {c.perMember.length === 0 ? (
                    <p className="text-sm text-foreground/45">No entries yet.</p>
                  ) : (
                    <ul className="space-y-2.5">
                      {c.perMember.map((p) => (
                        <li key={p.memberId} className="flex items-center gap-2">
                          <Avatar name={p.memberName ?? 'Unknown member'} size={26} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm truncate">{p.memberName ?? 'Unknown member'}</span>
                              <span className="text-xs tabular-nums text-foreground/60 shrink-0" title={`${p.entryCount} entries · ${p.clubShipCount} club-ship · ${p.registeredCount} registered`}>
                                🍺 {p.entryCount} · 🚚 {p.clubShipCount} · ✓ {p.registeredCount}
                              </span>
                            </div>
                            <div className="mt-1 grid grid-cols-2 gap-1">
                              <MiniBar label={`${p.clubShipCount} of ${p.entryCount} club-ship`}
                                parts={[{ name: 'Club-ship', value: p.clubShipCount, color: CLUB }, { name: 'Other', value: p.entryCount - p.clubShipCount, color: OTHER }]} />
                              <MiniBar label={`${p.registeredCount} of ${p.entryCount} registered`}
                                parts={[{ name: 'Registered', value: p.registeredCount, color: REG }, { name: 'Not registered', value: p.entryCount - p.registeredCount, color: OTHER }]} />
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-foreground/50 hover:text-foreground text-sm">All entries · {c.entries.length}</summary>
                <ul className="mt-2 space-y-1.5">
                  {c.entries.map((e) => (
                    <li key={e.id} className="text-sm flex items-center gap-2 flex-wrap text-foreground/70">
                      <span className="text-foreground/50">{e.memberName ?? 'Unknown'}</span>
                      <span className="font-medium text-foreground">{e.beerName}</span>
                      <span className="text-xs text-foreground/45">{e.style}</span>
                      <span className="text-xs">{e.channel === 'club_ship' ? '🚚' : e.channel === 'self_ship' ? '📮' : '📍'} {channelBadge(e.channel).label}</span>
                      <span className={`text-xs ${e.registered ? 'text-[#86efac]' : 'text-foreground/40'}`}>{e.registered ? '✓ Registered' : '○ Not registered'}</span>
                      <MedalBadge result={e.result} score={e.score} />
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )
        })}
      </div>
    </section>
  )
}
