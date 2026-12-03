'use server'

import { requireBoard } from './admin-actions'
import { fetchRosterRowByEmail, normalizeEmail, type MemberRecord } from '@/lib/roster'
import { renderWelcome, sendMembershipEmail } from '@/lib/membership/emails'
import { recordAudit, type AuditEntry } from '@/lib/audit'

type Actor = { memberId?: string; email: string }
type Deps = {
  fetchRow: (email: string) => Promise<MemberRecord | null>
  sendEmail: (to: string, subject: string, html: string) => Promise<void>
  recordAudit: (e: AuditEntry) => Promise<void>
}

const fmt = (d: Date) => `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`

// Board: re-send the welcome email to a current member (e.g. one who never got it), with an optional
// note. Name/tier/expiry/recipient all come from the live roster row — never from the client.
export async function applyResendWelcome(
  deps: Deps, actor: Actor | null, memberEmail: string, note: string,
): Promise<{ ok: boolean; reason?: string }> {
  if (!actor) return { ok: false, reason: 'Not authorized.' }
  const row = await deps.fetchRow(normalizeEmail(memberEmail))
  if (!row || !row.emailAddress || !row.emailAddress.includes('@')) return { ok: false, reason: 'No roster row with a real email address.' }
  if (!row.current) return { ok: false, reason: 'Member is not current — welcome emails are for active members.' }
  const firstName = (row.name ?? '').trim().split(/\s+/)[0] || 'there'
  const tier = row.tier?.toLowerCase() === 'couple' ? 'Couple' : 'Single'
  const cleanNote = note.trim().slice(0, 600)
  const { subject, html } = renderWelcome({ firstName, tier, expiration: row.expires ? fmt(row.expires) : 'your renewal date', note: cleanNote })
  try {
    await deps.sendEmail(row.emailAddress, subject, html)
  } catch (e) {
    return { ok: false, reason: `Email failed: ${e instanceof Error ? e.message : String(e)}` }
  }
  await deps.recordAudit({
    actorMemberId: actor.memberId, actorEmail: actor.email,
    action: 'resend-welcome', targetLabel: row.name ?? row.emailAddress,
    detail: cleanNote ? `sent to ${row.emailAddress} with note` : `sent to ${row.emailAddress}`,
  })
  return { ok: true }
}

export async function resendWelcomeAction(memberEmail: string, note: string) {
  return applyResendWelcome(
    { fetchRow: fetchRosterRowByEmail, sendEmail: sendMembershipEmail, recordAudit },
    await requireBoard(), memberEmail, note,
  )
}
