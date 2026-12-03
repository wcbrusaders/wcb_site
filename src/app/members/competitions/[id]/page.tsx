import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getMemberComp, listMyEntries, resultsOpen, brewerChoices } from '@/lib/competitions'
import { pastBeerChips } from '@/lib/comp-format'
import { buildDonateUrl } from '@/lib/paypal-donate-url'
import { SectionLabel } from '@/components/ui'
import { CompHero } from '@/components/members/comps/CompHero'
import { MyBeers } from '@/components/members/comps/MyBeers'
import { ShippingPanel } from '@/components/members/comps/ShippingPanel'
import { ChipInPanel } from '@/components/members/comps/ChipInPanel'
import { WhoEntered } from '@/components/members/comps/WhoEntered'
import { provenanceFor } from '@/lib/results-scan/findings'

export const dynamic = 'force-dynamic'

// One competition: hero (next step + timeline) → your beers → getting it there → chip in →
// who entered. Works for active AND archived comps.
export default async function CompetitionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const memberId = session.user.memberId
  const isBoard = !!session.user.isBoard

  const { id } = await params
  // isBoard gates the contributor LIST (payer names) in the data layer; members get the total only.
  // brewers: who "Add a beer" may log for (Dual partner; board → whole roster). Fail-soft to Me only.
  const [comp, mine, brewers] = await Promise.all([
    getMemberComp(id, memberId, { isBoard }), listMyEntries(memberId),
    brewerChoices({ memberId, isBoard }).catch(() => ({ partners: [], others: [] })),
  ])
  if (!comp) notFound()
  // "Re-enter one of yours" chips: my beers from OTHER comps, newest first, primitives only.
  const pastBeers = pastBeerChips(mine.filter((e) => e.compId !== comp.id))
  // entryId → results page, for medals that came from the results check ("🔎 Found on results page ↗").
  const foundOn = await provenanceFor(comp.myEntries.filter((e) => e.result).map((e) => e.id)).catch(() => ({}))

  // My Dual partner's beers here: I can tick Registered / Bottled + remove them (server re-checks).
  const partnerIds = new Set(brewers.partners.map((p) => p.id))
  const partnerEntries = comp.allEntries.filter((e) => partnerIds.has(e.memberId))

  const now = new Date()
  const canReport = resultsOpen(comp.shippingDeadline, now)
  const showShipping = comp.shipments.length > 0 || comp.allEntries.some((e) => e.channel === 'club_ship')
  const showChipIn = !comp.isPast || comp.contributionTotal > 0
  // The club PayPal merchant id is a SERVER env var; build the URL here and pass only the string.
  // Unset env still yields a URL (empty business) rather than crashing the page.
  const donateUrl = buildDonateUrl({ merchantId: process.env.CLUB_PAYPAL_MERCHANT_ID ?? '', compId: comp.id, compName: comp.name })

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8">
      <Link href={comp.isPast ? '/members/competitions?tab=results' : '/members/competitions'} className="text-sm text-foreground/50 hover:text-accent">← Competitions</Link>
      <div className="mt-3">
        <CompHero comp={comp} viewerIsBoard={isBoard} viewerId={memberId} nowMs={now.getTime()} />
      </div>

      <section id="your-beers" className="scroll-mt-24 mt-10">
        <SectionLabel icon="🍺">Your beers{comp.myEntries.length ? ` · ${comp.myEntries.length}` : ''}</SectionLabel>
        <MyBeers compId={comp.id} homepageUrl={comp.homepageUrl || null} pastBeers={pastBeers} entries={comp.myEntries} partnerEntries={partnerEntries} brewers={brewers} isPast={comp.isPast} canReport={canReport} foundOn={foundOn}
          shipped={comp.shippedAt != null} delivered={comp.deliveryStatus === 'delivered'} />
      </section>

      {showShipping && (
        <section className="mt-10">
          <SectionLabel icon="🚚">Getting it there</SectionLabel>
          <ShippingPanel comp={comp} viewerIsBoard={isBoard} />
        </section>
      )}

      {showChipIn && (
        <section className="mt-10">
          <SectionLabel icon="💸">Chip in for shipping</SectionLabel>
          <ChipInPanel total={comp.contributionTotal} contributions={comp.contributions} donateUrl={donateUrl}
            viewerIsBoard={isBoard} showButton={!comp.isPast} />
        </section>
      )}

      <section className="mt-10">
        <SectionLabel icon="👥">Who entered</SectionLabel>
        <WhoEntered entries={comp.allEntries} found={comp.found} viewerIsBoard={isBoard} viewerId={memberId} canReport={canReport} />
      </section>
    </div>
  )
}
