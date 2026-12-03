// src/app/members/resources/page.tsx
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { HOWTO_PAGES } from '@/lib/resources-links'
import { categoriesForViewer } from '@/lib/knowledge/categories'
import { artifactCategoryVisual, categoryVisual } from '@/lib/ui/category-visuals'
import type { ArtifactCategory } from '@/lib/artifacts/categories'
import { PageHeader, SectionLabel, IconTile } from '@/components/ui'

export const dynamic = 'force-dynamic'

const LIBRARY: { href: string; category: ArtifactCategory; desc: string }[] = [
  { href: '/members/resources/presentations', category: 'presentation', desc: 'Talks & slide decks' },
  { href: '/members/resources/technique-nuggets', category: 'technique-nugget', desc: 'Short how-tos' },
  { href: '/members/resources/workshop-guides', category: 'workshop-guide', desc: 'Hands-on guides' },
  { href: '/members/resources/recipes', category: 'recipe', desc: 'Club & member recipes' },
]

const GRID = 'grid grid-cols-2 md:grid-cols-4 gap-3'

export default async function ResourcesPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')

  const isBoard = !!session.user.isBoard

  const notesCount = await prisma.article.count({
    where: { kind: 'meeting-notes', category: { in: categoriesForViewer(isBoard) } },
  })

  const notesVisual = categoryVisual('meeting')

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-6 py-8">
      <PageHeader eyebrow="🧭 Members" title="Resources" lead="Guides, knowledge, and how the club runs." />

      <SectionLabel icon="🧭">How-to</SectionLabel>
      <div className={GRID}>
        {HOWTO_PAGES.map((p) => (
          <IconTile key={p.href} href={p.href} icon={p.icon} color={p.color} title={p.title} sub={p.desc} />
        ))}
      </div>

      <SectionLabel icon="📚">Library</SectionLabel>
      <div className={GRID}>
        <IconTile href="/members/resources/notes" icon={notesVisual.icon} color={notesVisual.color}
          title="Meeting notes" count={notesCount || undefined} sub="Recaps from each meeting" />
        {LIBRARY.map((l) => {
          const v = artifactCategoryVisual(l.category)
          return <IconTile key={l.href} href={l.href} icon={v.icon} color={v.color} title={v.label} sub={l.desc} />
        })}
      </div>

      <SectionLabel icon="⚖️">Governance</SectionLabel>
      <div className={GRID}>
        <IconTile href="/members/governance" icon="⚖️" color="#7f9cf5" title="Governance" sub="Board, conduct, bylaws, articles" />
      </div>
    </div>
  )
}
