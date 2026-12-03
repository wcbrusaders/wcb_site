import Link from 'next/link'
import type { MemberCompView, PastCompView } from '@/lib/competitions'
import { clubMedalStats, humanDate, compTitle } from '@/lib/comp-format'
import { mergeEntriesWithFound, rowMedal, awaitingLabel } from '@/lib/found-medals'
import { Avatar, AvatarStack, Badge, EmptyState, SectionLabel, StatTile, medalInfo } from '@/components/ui'
import { MedalTally, compHref } from './shared'

// "Results" tab (server component): the club medal wall. Medals count from every comp
// (active ones can have results once the beer-arrives deadline passes); the card grid is
// archived comps only, each linking to its detail page.
// Found medals (results finder, awaiting the owner's confirm) count too — but always say so
// ("🔎 4 awaiting confirm") and render muted/dashed, never identical to confirmed ones.
export function ResultsTab({ past, active }: { past: PastCompView[]; active: MemberCompView[] }) {
  const s = clubMedalStats([...past, ...active])
  return (
    <>
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        <StatTile label="Medals" value={s.medals} icon="🏅" sub={s.awaiting > 0 ? <><span aria-hidden>🔎</span> {awaitingLabel(s.awaiting)}</> : undefined} />
        <StatTile label="Golds" value={s.golds} icon="🥇" sub={s.goldsAwaiting > 0 ? <><span aria-hidden>🔎</span> {awaitingLabel(s.goldsAwaiting)}</> : undefined} />
        <StatTile label="Comps" value={s.compsEntered} icon="🏁" />
      </div>

      <SectionLabel icon="🏆">Medal leaders</SectionLabel>
      {s.leaders.length === 0 ? (
        <EmptyState icon="🏅">No medals yet.</EmptyState>
      ) : (
        <ol className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] divide-y divide-[#2c2c2c]">
          {s.leaders.slice(0, 10).map((l, i) => (
            <li key={l.memberId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-5 text-sm font-bold tabular-nums text-foreground/45">{i + 1}</span>
              <Avatar name={l.name ?? 'Member'} size={30} />
              <span className="flex-1 min-w-0 truncate font-medium">{l.name ?? 'Member'}</span>
              <span className="flex flex-wrap items-center justify-end gap-0.5 text-lg leading-none"
                aria-label={[...l.medals.map((r) => medalInfo(r)?.label), ...l.found.map((r) => `${medalInfo(r)?.label} (found, awaiting confirm)`)].join(', ')}>
                {l.medals.map((r, j) => <span key={j} aria-hidden title={medalInfo(r)?.label}>{medalInfo(r)?.icon}</span>)}
                {l.found.length > 0 && (
                  <span aria-hidden title={`${l.found.length} found · awaiting confirm`}
                    className="ml-1 inline-flex items-center gap-0.5 rounded-full border border-dashed border-border/70 px-1.5 py-0.5 text-sm">
                    <span className="text-[10px]">🔎</span>
                    {l.found.map((r, j) => <span key={j} className="opacity-50">{medalInfo(r)?.icon}</span>)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}

      <SectionLabel icon="🏁">Past comps · {past.length}</SectionLabel>
      {past.length === 0 ? (
        <EmptyState icon="🏁">No past comps yet.</EmptyState>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {past.map((c) => {
            const rows = mergeEntriesWithFound(c.allEntries, c.found)
            const found = rows.map(rowMedal).filter((m) => m.found).map((m) => m.result)
            return (
            <Link key={c.id} href={compHref(c.id)}
              className="group block rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:-translate-y-0.5 hover:border-accent/40">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold leading-snug break-words group-hover:text-accent transition-colors">{compTitle(c.name, c.shippingDeadline)}</p>
                <Badge color="#ff9500">🍺 {rows.length}</Badge>
              </div>
              <p className="text-xs text-foreground/45 mt-0.5">🏆 {c.resultsDate ? humanDate(c.resultsDate) : '—'}</p>
              <div className="flex items-center justify-between gap-2 mt-3 min-h-7">
                {rows.length > 0
                  ? <AvatarStack names={rows.map((r) => r.memberName ?? 'Member')} size={26} max={5} />
                  : <span className="text-xs text-foreground/40">No club entries</span>}
                <span className="inline-flex flex-col items-end gap-1">
                  <MedalTally results={rows.map((r) => r.result)} />
                  {found.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border/70 px-1.5 py-0.5 text-[10px] text-foreground/50"
                      title={`${found.length} found · awaiting confirm`}>
                      <span aria-hidden>🔎</span>
                      {found.map((r, j) => <span key={j} aria-hidden className="opacity-60">{medalInfo(r)?.icon}</span>)}
                      <span>{found.length} found</span>
                    </span>
                  )}
                </span>
              </div>
            </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
