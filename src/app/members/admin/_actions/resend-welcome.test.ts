import { describe, it, expect, vi } from 'vitest'
import { applyResendWelcome } from './resend-welcome'
import type { AuditEntry } from '@/lib/audit'
import type { MemberRecord } from '@/lib/roster'

const actor = { memberId: 'm-actor', email: 'board@wcb.com' }
const alan = {
  emailAddress: 'alan@x.com', googleEmail: null, name: 'Alan Ingersoll', tier: 'Couple', current: true,
  expires: new Date(Date.UTC(2027, 7, 29)), membershipState: 'active',
} as unknown as MemberRecord

function deps(row: MemberRecord | null = alan) {
  return {
    fetchRow: vi.fn(async () => row),
    sendEmail: vi.fn(async (_to: string, _s: string, _h: string) => {}),
    recordAudit: vi.fn(async (_e: AuditEntry) => {}),
  }
}

describe('applyResendWelcome', () => {
  it('rejects non-board without sending', async () => {
    const d = deps()
    expect((await applyResendWelcome(d, null, 'alan@x.com', '')).ok).toBe(false)
    expect(d.sendEmail).not.toHaveBeenCalled()
  })
  it('sends the welcome to the ROSTER email with tier/expiry from the roster, plus the note; audits', async () => {
    const d = deps()
    const r = await applyResendWelcome(d, actor, 'ALAN@x.com', 'We found you never got one — making it right!')
    expect(r.ok).toBe(true)
    const [to, subject, html] = d.sendEmail.mock.calls[0]
    expect(to).toBe('alan@x.com')
    expect(subject).toMatch(/Welcome/)
    expect(html).toContain('Hey Alan!')
    expect(html).toContain('Dual')
    expect(html).toContain('8/29/2027')
    expect(html).toContain('We found you never got one — making it right!')
    expect(d.recordAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'resend-welcome', targetLabel: 'Alan Ingersoll' }))
  })
  it('refuses a member who is not on the roster or not current', async () => {
    expect((await applyResendWelcome(deps(null), actor, 'nobody@x.com', '')).ok).toBe(false)
    const lapsed = { ...alan, current: false } as MemberRecord
    const d = deps(lapsed)
    expect((await applyResendWelcome(d, actor, 'alan@x.com', '')).ok).toBe(false)
    expect(d.sendEmail).not.toHaveBeenCalled()
  })
  it('refuses rows without a real email (placeholder partner rows)', async () => {
    const ph = { ...alan, emailAddress: 'needs update' } as MemberRecord
    const d = deps(ph)
    expect((await applyResendWelcome(d, actor, 'needs update', '')).ok).toBe(false)
    expect(d.sendEmail).not.toHaveBeenCalled()
  })
  it('HTML-escapes the note', async () => {
    const d = deps()
    await applyResendWelcome(d, actor, 'alan@x.com', '<script>x</script> & more')
    const html = d.sendEmail.mock.calls[0][2]
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt; &amp; more')
  })
  it('no note → no note block', async () => {
    const d = deps()
    await applyResendWelcome(d, actor, 'alan@x.com', '   ')
    expect(d.sendEmail.mock.calls[0][2]).not.toContain('class="note"')
  })
})
