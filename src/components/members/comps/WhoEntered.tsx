import type { CompEntryView } from '@/lib/competitions'
import { mergeEntriesWithFound, rowMedal, awaitingLabel, type FoundMedalView } from '@/lib/found-medals'
import { Avatar, AvatarStack, Badge, EmptyState, FoundMedalBadge, MedalBadge } from '@/components/ui'
import { EntryResultControl } from '@/components/members/EntryResultControl'
import { STYLE_COLOR } from './shared'

// "Who entered" (server component): everyone's beers for this comp, visible to all members.
// Board can set OTHER members' results once results open (server re-checks: owner-or-board);
// the viewer's own entries are edited in "Your beers" above.
// Medals the results finder found (awaiting the owner's confirm) show right away, club-wide,
// tagged "🔎 found · awaiting confirm" — on the entry's row, or as their own row if unlogged.
export function WhoEntered({ entries, found = [], viewerIsBoard, viewerId, canReport }: {
  entries: CompEntryView[]; found?: FoundMedalView[]; viewerIsBoard: boolean; viewerId: string; canReport: boolean
}) {
  const rows = mergeEntriesWithFound(entries, found)
  if (rows.length === 0) return <EmptyState icon="👥">No entries yet.</EmptyState>
  const sorted = [...rows].sort((a, b) => (a.memberName ?? '').localeCompare(b.memberName ?? ''))
  const people = new Set(rows.map((r) => r.memberName ?? 'Member')).size
  const awaiting = rows.filter((r) => rowMedal(r).found).length
  return (
    <div>
      <div className="flex items-center gap-2.5 flex-wrap">
        <AvatarStack names={sorted.map((r) => r.memberName ?? 'Member')} size={30} max={8} />
        <span className="text-sm text-foreground/60 tabular-nums">👤 {people} · 🍺 {rows.length}</span>
        {awaiting > 0 && <span className="text-xs text-foreground/45"><span aria-hidden>🔎</span> {awaitingLabel(awaiting)}</span>}
      </div>
      <ul className="mt-3 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] divide-y divide-[#2c2c2c]">
        {sorted.map((r) => {
          const e = r.entry
          return (
            <li key={r.key} className="flex items-start gap-2.5 px-3.5 py-2.5">
              <Avatar name={r.memberName ?? 'Member'} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-tight"><span className="font-medium break-words">{r.beerName}</span> <span className="text-foreground/45 text-xs">· {r.memberName ?? 'Member'}</span></p>
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  {r.style && <Badge color={STYLE_COLOR}>{r.style}</Badge>}
                  {r.found && <FoundMedalBadge result={r.found.result} />}
                  {e && viewerIsBoard && canReport && e.memberId !== viewerId
                    ? <EntryResultControl entryId={e.id} result={e.result} score={e.score} canEdit />
                    : <MedalBadge result={r.result} score={r.score} />}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
