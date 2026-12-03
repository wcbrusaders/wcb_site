import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { listTitles, groupBySubcategory, categorySlug } from '@/lib/lending'
import { TitleCard } from '@/components/members/TitleCard'
import { AddTitleForm } from '@/components/members/AddTitleForm'
import { CategoryJumpNav } from '@/components/members/CategoryJumpNav'
import { LendingStatRow } from '@/components/members/LendingStatRow'
import { PageHeader, SectionLabel, EmptyState } from '@/components/ui'
import { equipmentCategoryVisual } from '@/lib/ui/category-visuals'

export default async function EquipmentPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const isBoard = !!session.user.isBoard
  const items = await listTitles('equipment', session.user.memberId)
  const nowMs = new Date().getTime()
  // Your gear floats to the top (with its due countdown); the categories list the rest.
  const mine = items.filter((i) => i.myLoan)
  const groups = groupBySubcategory(items.filter((i) => !i.myLoan))
  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      {/* open contribution: any member can add */}
      <AddTitleForm category="equipment">
        <PageHeader eyebrow="🔧 Members" title="Equipment" lead="Borrow club gear — or donate some." />
      </AddTitleForm>
      {items.length === 0 ? (
        <EmptyState icon="🔧">No equipment yet.</EmptyState>
      ) : (
        <>
          <LendingStatRow items={items} nowMs={nowMs} />
          {mine.length > 0 && (
            <section id="mine" className="scroll-mt-32 mb-8">
              <SectionLabel icon="📌">My gear</SectionLabel>
              <div className="grid gap-4 md:grid-cols-2">{mine.map((i) => <TitleCard key={i.id} item={i} isBoard={isBoard} nowMs={nowMs} />)}</div>
            </section>
          )}
          <CategoryJumpNav categories={groups.map((g) => ({
            name: g.subcategory, icon: equipmentCategoryVisual(g.subcategory).icon, count: g.items.length,
          }))} />
          <div className="space-y-8">
            {groups.map((g) => {
              const v = equipmentCategoryVisual(g.subcategory)
              return (
                <section key={g.subcategory} id={categorySlug(g.subcategory)} className="scroll-mt-32">
                  <SectionLabel icon={v.icon}>{g.subcategory} · {g.items.length}</SectionLabel>
                  <div className="grid gap-4 md:grid-cols-2">
                    {g.items.map((i) => <TitleCard key={i.id} item={i} isBoard={isBoard} nowMs={nowMs} />)}
                  </div>
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
