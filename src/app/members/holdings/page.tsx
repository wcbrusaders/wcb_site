import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { listActiveHoldings } from '@/lib/lending'
import { HoldingsMemberCard } from '@/components/members/HoldingsMemberCard'
import { PageHeader, EmptyState, StatTile } from '@/components/ui'

export default async function HoldingsPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  if (!session.user.isBoard) redirect('/members')

  const members = await listActiveHoldings()
  const nowMs = new Date().getTime()
  const itemsOut = members.reduce((n, m) => n + m.loans.length, 0)
  const overdue = members.reduce((n, m) => n + m.overdueCount, 0)

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      <PageHeader eyebrow="📦 Board" title="Current holdings" lead="Everything checked out, by member." />
      {members.length === 0 ? (
        <EmptyState icon="📦">No items are currently checked out.</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-8">
            <StatTile label="People" icon="👥" value={members.length} />
            <StatTile label="Out" icon="📤" sub="items" value={itemsOut} />
            <StatTile label="Late" icon="⚠️" value={overdue}
              sub={overdue > 0 ? <span className="text-red-300">overdue</span> : '✓ none overdue'} />
          </div>
          <div className="space-y-4">
            {members.map((m) => <HoldingsMemberCard key={m.memberId} member={m} nowMs={nowMs} />)}
          </div>
        </>
      )}
    </div>
  )
}
