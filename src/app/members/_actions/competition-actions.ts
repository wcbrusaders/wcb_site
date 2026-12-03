'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import {
  addCompetition, editCompetition, setCompDates, deleteCompetition, addEntryFor, editEntry, deleteEntry,
  addShipment, editShipment, deleteShipment,
  type NewCompetitionInput, type NewEntryInput, type EntryPatch, type CompDetailsPatch,
} from '@/lib/competitions'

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
// 'layout' scope revalidates the list AND every /members/competitions/[id] detail page.
function revalidateComps() { revalidatePath('/members/competitions', 'layout'); revalidatePath('/members') }

export async function addCompetitionAction(input: NewCompetitionInput) {
  const { memberId } = await requireMember()
  const r = await addCompetition(input, memberId)
  if (r.ok) revalidateComps()
  return r
}
export async function editCompetitionAction(id: string, patch: CompDetailsPatch) {
  const { memberId, isBoard } = await requireMember()
  const r = await editCompetition(id, patch, { memberId, isBoard })
  if (r.ok) revalidateComps()
  return r
}
export async function setCompDatesAction(id: string, patch: { registrationDeadline?: string; shippingDeadline?: string; resultsDate?: string | null }) {
  const { memberId, isBoard } = await requireMember()
  const r = await setCompDates(id, patch, { memberId, isBoard })
  if (r.ok) revalidateComps()
  return r
}
export async function deleteCompetitionAction(id: string) {
  await requireBoard()
  const r = await deleteCompetition(id)
  if (r.ok) revalidateComps()
  return r
}
export async function addShipmentAction(compId: string, carrier: string, tracking: string) {
  await requireBoard()
  const r = await addShipment(compId, carrier, tracking)
  if (r.ok) revalidateComps()
  return r
}
export async function editShipmentAction(shipmentId: string, carrier: string, tracking: string) {
  await requireBoard()
  const r = await editShipment(shipmentId, carrier, tracking)
  if (r.ok) revalidateComps()
  return r
}
export async function deleteShipmentAction(shipmentId: string) {
  await requireBoard()
  const r = await deleteShipment(shipmentId)
  if (r.ok) revalidateComps()
  return r
}
// brewerId (optional): log the beer for ANOTHER member — their Dual partner, or anyone on the
// roster for the board. The core (addEntryFor → canLogFor) re-checks who may log for whom.
export async function addEntryAction(competitionId: string, input: NewEntryInput, brewerId?: string | null) {
  const { memberId, isBoard } = await requireMember()
  const r = await addEntryFor(competitionId, input, { memberId, isBoard }, brewerId)
  if (r.ok) revalidateComps()
  return r
}
// Owner edits any allowlisted field; board may also set another member's result/score; a Dual
// partner may tick Registered / Bottled.
// The core (editEntry) allowlists + validates the untrusted patch.
export async function editEntryAction(entryId: string, patch: EntryPatch) {
  const { memberId, isBoard } = await requireMember()
  const r = await editEntry(entryId, patch, { memberId, isBoard })
  if (r.ok) revalidateComps()
  return r
}
export async function deleteEntryAction(entryId: string) {
  const { memberId } = await requireMember()
  const r = await deleteEntry(entryId, memberId)
  if (r.ok) revalidateComps()
  return r
}
