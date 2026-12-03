import { IconTile, SectionLabel } from '@/components/ui'
import { visibleLinks, type IconName } from '@/lib/nav'
import { fmtDay, type LoanSummary } from '@/lib/hub'

// Hub nav grid: one big tile per members-nav destination (driven by nav.ts so
// it can't drift; board-only links stay board-only via visibleLinks), with
// live counts where they're cheap. Server component.

const VISUAL: Record<string, { icon: string; color: string }> = {
  '/members/competitions': { icon: '🏆', color: '#ff9500' },
  '/members/equipment': { icon: '🧰', color: '#4dd0e1' },
  '/members/library': { icon: '📚', color: '#66bb6a' },
  '/members/governance': { icon: '⚖️', color: '#7f9cf5' },
  '/members/resources': { icon: '🧭', color: '#b388ff' },
  '/members/holdings': { icon: '📦', color: '#ff6b6b' },
  '/members/admin': { icon: '🛠️', color: '#ff6b6b' },
}
const FALLBACK_ICON: Record<IconName, string> = { home: '🏠', trophy: '🏆', wrench: '🧰', book: '📚', shield: '🛡️', help: '🧭', gavel: '⚖️' }

function loanSub(s: LoanSummary, noun: string): React.ReactNode {
  if (s.count === 0) return `No ${noun} out`
  if (s.overdue > 0) return <span className="text-red-300">⚠️ {s.overdue} of yours overdue</span>
  return `You have ${s.count} · due ${fmtDay(s.soonestDue)}`
}

export function HubTiles({ isBoard, openComps, myEntries, equipment, books }: {
  isBoard: boolean
  openComps: number
  myEntries: number
  equipment: LoanSummary | null
  books: LoanSummary | null
}) {
  const extra: Record<string, { count?: React.ReactNode; sub?: React.ReactNode }> = {
    '/members/competitions': {
      count: openComps,
      sub: `${openComps === 1 ? '1 open comp' : `${openComps} open comps`} · you: ${myEntries} entr${myEntries === 1 ? 'y' : 'ies'}`,
    },
    '/members/equipment': equipment ? { count: equipment.count, sub: loanSub(equipment, 'gear') } : { sub: 'Borrow club gear' },
    '/members/library': books ? { count: books.count, sub: loanSub(books, 'books') } : { sub: 'Borrow brewing books' },
    '/members/governance': { sub: 'Bylaws & code of conduct' },
    '/members/resources': { sub: 'Guides, recipes & notes' },
    '/members/holdings': { sub: 'Who has what' },
    '/members/admin': { sub: 'Board tools' },
  }
  const links = visibleLinks(isBoard).filter((l) => l.href !== '/members')

  return (
    <section>
      <SectionLabel icon="🧭">Explore</SectionLabel>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {links.map((l) => {
          const v = VISUAL[l.href] ?? { icon: FALLBACK_ICON[l.icon], color: '#8a8a8a' }
          const e = extra[l.href] ?? {}
          return (
            <IconTile key={l.href} href={l.href} icon={v.icon} color={v.color} title={l.label} count={e.count} sub={e.sub} />
          )
        })}
      </div>
    </section>
  )
}
