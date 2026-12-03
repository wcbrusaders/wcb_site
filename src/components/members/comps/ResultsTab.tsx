import Link from 'next/link'
import type { MemberCompView, PastCompView } from '@/lib/competitions'
import { clubMedalStats, humanDate, compTitle } from '@/lib/comp-format'
import { Avatar, AvatarStack, Badge, EmptyState, SectionLabel, StatTile, medalInfo } from '@/components/ui'
import { MedalTally, compHref } from './shared'

// "Results" tab (server component): the club medal wall. Medals count from every comp
// (active ones can have results once the beer-arrives deadline passes); the card grid is
// archived comps only, each linking to its detail page.
export function ResultsTab({ past, active }: { past: PastCompView[]; active: MemberCompView[] }) {
  const s = clubMedalStats([...past, ...active])
  return (
    <>
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        <StatTile label="Medals" value={s.medals} icon="🏅" />
        <StatTile label="Golds" value={s.golds} icon="🥇" />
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
              <span className="flex flex-wrap justify-end gap-0.5 text-lg leading-none" aria-label={l.medals.map((r) => medalInfo(r)?.label).join(', ')}>
                {l.medals.map((r, j) => <span key={j} aria-hidden title={medalInfo(r)?.label}>{medalInfo(r)?.icon}</span>)}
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
          {past.map((c) => (
            <Link key={c.id} href={compHref(c.id)}
              className="group block rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:-translate-y-0.5 hover:border-accent/40">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold leading-snug break-words group-hover:text-accent transition-colors">{compTitle(c.name, c.shippingDeadline)}</p>
                <Badge color="#ff9500">🍺 {c.allEntries.length}</Badge>
              </div>
              <p className="text-xs text-foreground/45 mt-0.5">🏆 {c.resultsDate ? humanDate(c.resultsDate) : '—'}</p>
              <div className="flex items-center justify-between gap-2 mt-3 min-h-7">
                {c.allEntries.length > 0
                  ? <AvatarStack names={c.allEntries.map((e) => e.memberName ?? 'Member')} size={26} max={5} />
                  : <span className="text-xs text-foreground/40">No club entries</span>}
                <MedalTally results={c.allEntries.map((e) => e.result)} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
