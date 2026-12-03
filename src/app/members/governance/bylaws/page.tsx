import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { BylawsBody, BYLAWS_SECTIONS } from '@/components/governance/BylawsBody'
import { DocContents } from '@/components/governance/DocContents'
import { PageHeader, Badge } from '@/components/ui'
import { getGovernance } from '@/lib/governance/governance'
import { anchorHeadings, tocEntry } from '@/lib/ui/doc-toc'
export const dynamic = 'force-dynamic'
export default async function BylawsPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const gov = await getGovernance('bylaws')
  // DB body: inject heading ids server-side for the contents list (trusted, board-authored HTML).
  const anchored = gov ? anchorHeadings(gov.bodyHtml) : null
  const toc = anchored ? anchored.toc : BYLAWS_SECTIONS.map((t) => tocEntry(t))
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8">
      <PageHeader
        back={{ href: '/members/governance', label: 'Governance' }}
        eyebrow="⚖️ Governance"
        title="Bylaws"
        lead="Holly Springs Brüsaders · operating as Wake County Brusaders"
      />
      <div className="rounded-xl border border-amber-400/40 bg-amber-400/[0.06] p-3.5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge color="#fbbf24">⏳ Draft v2.0</Badge>
          <span className="font-semibold text-amber-300">Pending member ratification</span>
        </div>
        <details className="mt-2 group">
          <summary className="cursor-pointer text-foreground/60 hover:text-foreground text-xs list-none [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span> What this means
          </summary>
          <p className="mt-2 text-foreground/75">
            This is a proposed rewrite of the bylaws currently in force. It is not yet adopted. Per the current bylaws
            (Article Nine), amending the bylaws requires the Board to put the change to the membership with 30 days&apos;
            notice, followed by a member vote. Provided here for review during that process.
          </p>
        </details>
      </div>
      <DocContents toc={toc} />
      {anchored ? (
        <div
          className="mt-6 text-foreground/75 text-[15px] leading-relaxed space-y-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:scroll-mt-20 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-2 [&_li]:my-0.5 [&_a]:text-accent [&_a]:hover:underline [&_strong]:font-semibold [&_em]:italic"
          dangerouslySetInnerHTML={{ __html: anchored.html }}
        />
      ) : (
        <div className="mt-6"><BylawsBody /></div>
      )}
    </div>
  )
}
