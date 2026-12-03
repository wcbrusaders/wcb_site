import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { listMemberComps, listPastComps, listOfficerComps, listMyEntries } from '@/lib/competitions'
import { buildDonateUrl } from '@/lib/paypal-donate-url'
import { AddCompetitionForm } from '@/components/members/AddCompetitionForm'
import { CompetitionCard } from '@/components/members/CompetitionCard'
import { OfficerCompetitions } from '@/components/members/OfficerCompetitions'
import { PageHeader, EmptyState, SectionLabel } from '@/components/ui'
import { CompetitionHistory } from '@/components/members/CompetitionHistory'

// The club PayPal merchant id is a public payment identifier but is kept a
// SERVER env var (not NEXT_PUBLIC_*) — this page is a server component, so we
// build the donate URL here (where process.env is available) and pass only
// the resulting string down to the client CompetitionCard. If the env var is
// unset, buildDonateUrl still returns a URL (with an empty `business`) rather
// than throwing — a missing env var shouldn't crash the page. No amount is
// sent (donor chooses); the "$15 suggested" nudge is on-page copy only.

export default async function CompetitionsPage() {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const memberId = session.user.memberId
  const isBoard = !!session.user.isBoard

  // Pass isBoard so the contributor list (payer names) is only included for
  // board viewers — non-board members get the public total but not the names.
  const comps = await listMemberComps(memberId, { isBoard })
  const [past, mine] = await Promise.all([listPastComps(), listMyEntries(memberId)])

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      <AddCompetitionForm>
        <PageHeader eyebrow="🏆 Members" title="Competitions" lead="Your comps, your beers, your medals." />
      </AddCompetitionForm>

      <SectionLabel icon="⏳">Active · {comps.length}</SectionLabel>

      {comps.length === 0 ? (
        <EmptyState icon="🏆">No active competitions — tap “+ Add comp” to start one.</EmptyState>
      ) : (
        <div className="space-y-4">
          {comps.map((c) => {
            const donateUrl = buildDonateUrl({
              merchantId: process.env.CLUB_PAYPAL_MERCHANT_ID ?? '',
              compId: c.id,
              compName: c.name,
            })
            return <CompetitionCard key={c.id} comp={c} viewerIsBoard={isBoard} viewerId={memberId} donateUrl={donateUrl} />
          })}
        </div>
      )}

      <CompetitionHistory past={past} mine={mine} viewerId={memberId} isBoard={isBoard} />

      {isBoard && <OfficerCompetitions comps={await listOfficerComps()} />}
    </div>
  )
}
