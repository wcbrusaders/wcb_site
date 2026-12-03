import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { listTitles } from '@/lib/lending'
import { TitleCard } from '@/components/members/TitleCard'
import { AddTitleForm } from '@/components/members/AddTitleForm'
import { LendingStatRow } from '@/components/members/LendingStatRow'
import { PageHeader, SectionLabel, EmptyState } from '@/components/ui'

export default async function LibraryPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const isBoard = !!session.user.isBoard
  const items = await listTitles('book', session.user.memberId)
  const nowMs = new Date().getTime()
  // Your loans float to the top (with their due countdown); the shelf lists the rest.
  const mine = items.filter((i) => i.myLoan)
  const rest = items.filter((i) => !i.myLoan)
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      {/* open contribution: any member can add */}
      <AddTitleForm category="book">
        <PageHeader eyebrow="📚 Members" title="Book Library" lead="Borrow a brewing book — or lend one." />
      </AddTitleForm>
      {items.length === 0 ? (
        <EmptyState icon="📚">No books yet.</EmptyState>
      ) : (
        <>
          <LendingStatRow items={items} nowMs={nowMs} />
          {mine.length > 0 && (
            <section id="mine" className="scroll-mt-32 mb-8">
              <SectionLabel icon="📌">My books</SectionLabel>
              <div className="grid gap-4 md:grid-cols-2">{mine.map((i) => <TitleCard key={i.id} item={i} isBoard={isBoard} nowMs={nowMs} />)}</div>
            </section>
          )}
          {rest.length > 0 && (
            <section>
              <SectionLabel icon="📚">On the shelf</SectionLabel>
              <div className="grid gap-4 md:grid-cols-2">{rest.map((i) => <TitleCard key={i.id} item={i} isBoard={isBoard} nowMs={nowMs} />)}</div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
