// src/app/members/governance/page.tsx
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { PageHeader, SectionLabel, IconTile, Badge } from '@/components/ui'

export const dynamic = 'force-dynamic'

// Status = icon + word + color (never color alone).
const STATUS = {
  public: { color: '#7f9cf5', text: '🌐 Public' },
  ratified: { color: '#4ade80', text: '✓ Ratified' },
  draft: { color: '#fbbf24', text: '⏳ Draft v2.0' },
  record: { color: '#7f9cf5', text: '🏛️ Public record' },
} as const

const DOCS: { href: string; title: string; icon: string; color: string; status: keyof typeof STATUS; note: string; external?: boolean }[] = [
  { href: '/board', title: 'The Board', icon: '👥', color: '#7f9cf5', status: 'public', note: 'Who runs the club · Ombudsman', external: true },
  { href: '/code-of-conduct', title: 'Code of Conduct', icon: '🤝', color: '#66bb6a', status: 'ratified', note: 'Aug 15, 2026', external: true },
  { href: '/members/governance/bylaws', title: 'Bylaws', icon: '📜', color: '#ff9500', status: 'draft', note: 'Pending member vote' },
  { href: '/members/governance/articles', title: 'Articles of Incorporation', icon: '🏛️', color: '#b388ff', status: 'record', note: 'Legal founding document' },
]

export default async function GovernancePage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8">
      <PageHeader eyebrow="⚖️ Governance" title="Governance" lead="How the club is run." />
      <SectionLabel icon="📚">Documents</SectionLabel>
      <div className="grid grid-cols-2 gap-3">
        {DOCS.map((d) => {
          const s = STATUS[d.status]
          return (
            <IconTile key={d.href} href={d.href} external={d.external} icon={d.icon} color={d.color} title={d.title}
              sub={<span className="flex flex-col items-start gap-1.5 mt-1"><Badge color={s.color}>{s.text}</Badge><span>{d.note}</span></span>} />
          )
        })}
      </div>
    </div>
  )
}
