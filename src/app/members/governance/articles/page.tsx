import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { ArticlesBody, ARTICLES_SECTIONS } from '@/components/governance/ArticlesBody'
import { DocContents } from '@/components/governance/DocContents'
import { PageHeader, Badge } from '@/components/ui'
import { tocEntry } from '@/lib/ui/doc-toc'
export const dynamic = 'force-dynamic'
export default async function ArticlesPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8">
      <PageHeader
        back={{ href: '/members/governance', label: 'Governance' }}
        eyebrow="⚖️ Governance"
        title="Articles of Incorporation"
        lead="Holly Springs Brüsaders · legal founding document (public record)"
      />
      <Badge color="#7f9cf5">🏛️ Filed · public record</Badge>
      <DocContents toc={ARTICLES_SECTIONS.map((t) => tocEntry(t))} />
      <div><ArticlesBody /></div>
    </div>
  )
}
