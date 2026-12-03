import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { listMemberComps, listPastComps, listOfficerComps, listMyEntries } from '@/lib/competitions'
import { AddCompetitionForm } from '@/components/members/AddCompetitionForm'
import { OfficerCompetitions } from '@/components/members/OfficerCompetitions'
import { PageHeader, EmptyState } from '@/components/ui'
import { CompTabs, parseCompTab } from '@/components/members/comps/CompTabs'
import { CompTile } from '@/components/members/comps/CompTile'
import { MyBeersTab } from '@/components/members/comps/MyBeersTab'
import { ResultsTab } from '@/components/members/comps/ResultsTab'
import { FoundMedals, ResultsNudges } from '@/components/members/comps/FoundMedals'
import { ResultsInbox } from '@/components/members/comps/ResultsInbox'
import { listMyFindings, listManualNudges, getResultsInbox } from '@/lib/results-scan/findings'

export const dynamic = 'force-dynamic'

// Competitions: tabs (server-rendered via ?tab=) — Upcoming tiles · My beers · Results ·
// Officer (board). Each comp's details/forms live on /members/competitions/[id].
export default async function CompetitionsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const session = await auth()
  if (!session?.user?.memberId) redirect('/login')
  const memberId = session.user.memberId
  const isBoard = !!session.user.isBoard
  const tab = parseCompTab((await searchParams).tab, isBoard)
  const nowMs = new Date().getTime()
  // Fail-soft: the results check never takes the page down.
  const [found, nudges] = await Promise.all([listMyFindings(memberId).catch(() => []), listManualNudges(memberId).catch(() => [])])

  let body: React.ReactNode
  if (tab === 'mine') {
    body = <MyBeersTab mine={await listMyEntries(memberId)} nowMs={nowMs} />
  } else if (tab === 'results') {
    const [past, active] = await Promise.all([listPastComps(), listMemberComps(memberId, { isBoard })])
    body = <ResultsTab past={past} active={active} />
  } else if (tab === 'officer') {
    // parseCompTab only yields 'officer' for the board; the inbox actions re-check isBoard server-side.
    const [comps, inbox] = await Promise.all([listOfficerComps(), getResultsInbox()])
    body = (
      <>
        <ResultsInbox inbox={inbox} />
        {comps.length ? <OfficerCompetitions comps={comps} /> : <EmptyState icon="🚚">No active comps.</EmptyState>}
      </>
    )
  } else {
    // isBoard: contributor names are board-only (stripped in the data layer for members).
    const comps = await listMemberComps(memberId, { isBoard })
    body = comps.length === 0
      ? <EmptyState icon="🏆">No active comps — tap “+ Add comp”.</EmptyState>
      : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {comps.map((c) => <CompTile key={c.id} comp={c} nowMs={nowMs} />)}
        </div>
      )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      <AddCompetitionForm>
        <PageHeader eyebrow="🏆 Members" title="Competitions" />
      </AddCompetitionForm>
      {(found.length > 0 || nudges.length > 0) && (
        <div className="space-y-3 mb-6">
          <FoundMedals findings={found} />
          <ResultsNudges nudges={nudges} />
        </div>
      )}
      <CompTabs active={tab} isBoard={isBoard} />
      {body}
    </div>
  )
}
