import type { CompEntryView } from '@/lib/competitions'
import { Avatar, AvatarStack, Badge, EmptyState, MedalBadge } from '@/components/ui'
import { EntryResultControl } from '@/components/members/EntryResultControl'
import { STYLE_COLOR } from './shared'

// "Who entered" (server component): everyone's beers for this comp, visible to all members.
// Board can set OTHER members' results once results open (server re-checks: owner-or-board);
// the viewer's own entries are edited in "Your beers" above.
export function WhoEntered({ entries, viewerIsBoard, viewerId, canReport }: {
  entries: CompEntryView[]; viewerIsBoard: boolean; viewerId: string; canReport: boolean
}) {
  if (entries.length === 0) return <EmptyState icon="👥">No entries yet.</EmptyState>
  const sorted = [...entries].sort((a, b) => (a.memberName ?? '').localeCompare(b.memberName ?? ''))
  const people = new Set(entries.map((e) => e.memberName ?? 'Member')).size
  return (
    <div>
      <div className="flex items-center gap-2.5 flex-wrap">
        <AvatarStack names={sorted.map((e) => e.memberName ?? 'Member')} size={30} max={8} />
        <span className="text-sm text-foreground/60 tabular-nums">👤 {people} · 🍺 {entries.length}</span>
      </div>
      <ul className="mt-3 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] divide-y divide-[#2c2c2c]">
        {sorted.map((e) => (
          <li key={e.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
            <Avatar name={e.memberName ?? 'Member'} size={28} />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-tight"><span className="font-medium break-words">{e.beerName}</span> <span className="text-foreground/45 text-xs">· {e.memberName ?? 'Member'}</span></p>
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                <Badge color={STYLE_COLOR}>{e.style}</Badge>
                {viewerIsBoard && canReport && e.memberId !== viewerId
                  ? <EntryResultControl entryId={e.id} result={e.result} score={e.score} canEdit />
                  : <MedalBadge result={e.result} score={e.score} />}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
