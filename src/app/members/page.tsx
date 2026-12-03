import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getMemberDashboard, visibleCards } from '@/lib/dashboard'
import { listOfficerComps, computeBannerItems } from '@/lib/competitions'
import { listMyOpenLoans, loanSummary, partnerName } from '@/lib/hub'
import { CompBanner } from '@/components/members/CompBanner'
import { MembershipHero } from '@/components/members/hub/MembershipHero'
import { HubTiles } from '@/components/members/hub/HubTiles'
import { PageHeader } from '@/components/ui'
import { FoundMedals, ResultsNudges } from '@/components/members/comps/FoundMedals'
import { listMyFindings, listManualNudges } from '@/lib/results-scan/findings'
import { getShaStandings } from '@/lib/sha-standings'
import { ShaCircuitCard } from '@/components/members/hub/ShaCircuitCard'

// Members hub: a graphical dashboard. Everything here is a server component,
// so Prisma Dates stay real Dates (no RSC string-boundary trap).
export default async function MembersPage() {
  const session = await auth()
  if (!session?.user?.email) redirect('/login')
  const email = session.user.email
  const memberId = session.user.memberId
  const isBoard = !!session.user.isBoard
  const now = new Date()

  const [rec, comps, loans, found, nudges, sha] = await Promise.all([
    getMemberDashboard(email),
    memberId ? listOfficerComps({ now }) : Promise.resolve([]),
    memberId ? listMyOpenLoans(memberId) : Promise.resolve(null),
    // Fail-soft: the results check is a nicety — never let it take down the hub.
    memberId ? listMyFindings(memberId).catch(() => []) : Promise.resolve([]),
    memberId ? listManualNudges(memberId, { now }).catch(() => []) : Promise.resolve([]),
    // Never throws (null on any failure); cached 6h by Next's data cache.
    getShaStandings(),
  ])
  const cards = rec ? visibleCards(rec) : []
  const partner = rec?.partnerEmail ? { email: rec.partnerEmail, name: await partnerName(rec.partnerEmail) } : null
  const bannerItems = memberId ? computeBannerItems(comps, memberId, isBoard, now) : []
  // Only the fields the strip needs — never the comp objects themselves (they
  // carry the board-only contributor list).
  const comingUp = comps.map((c) => ({
    id: c.id, name: c.name,
    registrationDeadline: c.registrationDeadline, shippingDeadline: c.shippingDeadline, resultsDate: c.resultsDate,
  }))
  const myEntries = memberId ? comps.reduce((n, c) => n + c.entries.filter((e) => e.memberId === memberId).length, 0) : 0

  return (
    <div className="min-h-screen bg-background">
      <main className="max-w-6xl mx-auto px-4 md:px-6 py-8 space-y-8">
        {(found.length > 0 || nudges.length > 0) && (
          <div className="space-y-3">
            <FoundMedals findings={found} />
            <ResultsNudges nudges={nudges} />
          </div>
        )}
        {rec ? (
          <MembershipHero email={email} rec={rec} cards={cards} partner={partner} now={now} />
        ) : (
          <div>
            <PageHeader eyebrow="Members Hub" title="Welcome" lead={email} />
            <div className="rounded-2xl border border-border/50 bg-card-bg/30 p-6">
              <p className="text-foreground/70">
                <span aria-hidden>⏳</span> We couldn&apos;t load your membership details — they may still be syncing.
                Contact an officer if this persists.
              </p>
            </div>
          </div>
        )}

        <CompBanner comps={comingUp} items={bannerItems} now={now} />

        <HubTiles
          isBoard={isBoard}
          openComps={comps.length}
          myEntries={myEntries}
          equipment={loans ? loanSummary(loans, 'equipment', now) : null}
          books={loans ? loanSummary(loans, 'book', now) : null}
        />

        {sha && <ShaCircuitCard sha={sha} />}

        <Link href="/members/resources/getting-started"
          className="group flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/[0.06] hover:bg-accent/[0.1] hover:-translate-y-0.5 transition-all duration-150 p-4">
          <span aria-hidden className="text-2xl">🧭</span>
          <span className="min-w-0">
            <span className="block font-bold">New here? Start here →</span>
            <span className="block text-xs text-foreground/60 mt-0.5">Borrow gear · enter comps · grain buys · the bot</span>
          </span>
        </Link>
      </main>
    </div>
  )
}
