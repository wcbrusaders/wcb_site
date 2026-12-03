'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import {
  confirmFinding, rejectFinding, assignFinding, dismissFinding, setResultsUrl, checkCompNow,
} from '@/lib/results-scan/findings'

// Results-finder actions. Members may only act on findings matched to THEM (enforced in the
// core by matchedMemberId); everything else is board-only, checked here server-side.
async function requireMember() {
  const session = await auth()
  const memberId = session?.user?.memberId
  if (!memberId) throw new Error('unauthorized')
  return { memberId, isBoard: !!session!.user!.isBoard }
}
async function requireBoard() {
  const m = await requireMember()
  if (!m.isBoard) throw new Error('forbidden')
  return m
}
function revalidateComps() { revalidatePath('/members/competitions', 'layout'); revalidatePath('/members') }

export async function confirmFindingAction(findingId: string) {
  const { memberId } = await requireMember()
  const r = await confirmFinding(String(findingId), memberId)
  if (r.ok) revalidateComps()
  return r
}
export async function rejectFindingAction(findingId: string) {
  const { memberId } = await requireMember()
  const r = await rejectFinding(String(findingId), memberId)
  if (r.ok) revalidateComps()
  return r
}
export async function assignFindingAction(findingId: string, targetMemberId: string) {
  const { memberId } = await requireBoard()
  const r = await assignFinding(String(findingId), String(targetMemberId), { memberId })
  if (r.ok) revalidateComps()
  return r
}
export async function dismissFindingAction(findingId: string) {
  const { memberId } = await requireBoard()
  const r = await dismissFinding(String(findingId), { memberId })
  if (r.ok) revalidateComps()
  return r
}

export type CheckOutcome = { ok: true; status: 'found' | 'none' | 'manual' | 'pending'; reason: string | null; medals: number } | { ok: false }

export async function checkCompNowAction(compId: string): Promise<CheckOutcome> {
  await requireBoard()
  const r = await checkCompNow(String(compId))
  revalidateComps()
  return r.ok ? { ok: true, status: r.summary.status, reason: r.summary.reason, medals: r.summary.medals } : { ok: false }
}
export async function setResultsUrlAction(compId: string, url: string | null): Promise<CheckOutcome> {
  await requireBoard()
  const r = await setResultsUrl(String(compId), typeof url === 'string' ? url : null)
  revalidateComps()
  return r.ok ? { ok: true, status: r.summary.status, reason: r.summary.reason, medals: r.summary.medals } : { ok: false }
}
