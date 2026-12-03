import { describe, it, expect, vi } from 'vitest'
import { processPayment } from './process-payment'
import type { Ipn } from './paypal-ipn'

const baseIpn: Ipn = { txnId: 'T1', email: 'petehpray@yahoo.com', firstName: 'Peter', lastName: 'Pray', amount: 40, fee: 0, status: 'completed', txnType: 'web_accept', noteEmails: [], custom: '', receiverEmail: '' }
function deps(over: Partial<Parameters<typeof processPayment>[1]> = {}) {
  return {
    readMembers: async () => [{ rowNumber: 11, tab: 'current' as const, name: 'Peter Pray', emails: ['petehpray@gmail.com'], expires: null }],
    writeCells: vi.fn(async () => {}), moveRow: vi.fn(async () => 11), appendNew: vi.fn(async () => 99),
    sendEmail: vi.fn(async () => {}), queuePending: vi.fn(async () => {}),
    alreadyProcessed: async () => false, markProcessed: vi.fn(async () => {}), now: new Date('2026-09-08T00:00:00Z'),
    ...over,
  }
}
describe('processPayment', () => {
  it('Peter (yahoo pay, gmail row) -> NAME REVIEW, not a duplicate, sends soft ack', async () => {
    const d = deps()
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('review')
    expect(d.queuePending).toHaveBeenCalledWith(baseIpn, [{ rowNumber: 11, tab: 'current' }])
    expect(d.appendNew).not.toHaveBeenCalled()   // the bug that was: NO new duplicate row
    expect(d.sendEmail).toHaveBeenCalled()         // soft finalizing ack
  })
  it('name-review candidate on the LAPSED tab -> queuePending carries tab: "lapsed" (not just a bare row number)', async () => {
    const d = deps({ readMembers: async () => [{ rowNumber: 11, tab: 'lapsed' as const, name: 'Peter Pray', emails: ['petehpray@gmail.com'], expires: null }] })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('review')
    expect(d.queuePending).toHaveBeenCalledWith(baseIpn, [{ rowNumber: 11, tab: 'lapsed' }])
  })
  it('exact email match -> renewal writes the existing row, resets reminders', async () => {
    const d = deps({ readMembers: async () => [{ rowNumber: 11, tab: 'current', name: 'Peter Pray', emails: ['petehpray@yahoo.com'], expires: null }] })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('renewed')
    expect(d.writeCells).toHaveBeenCalledWith('current', 11, expect.objectContaining({ 'Current': 'Yes', 'Last Reminder Sent': '', 'Reminder Count': '0' }))
  })
  it('renewal from a NEW email (matched by normalized) -> catalogs it as a Payment Emails alias', async () => {
    // Member's known emails don't include the exact payer address; matcher hits
    // via normalized (gmail dots). The new address should be appended to the
    // Payment Emails alias column so it exact-matches next time.
    const ipn = { ...baseIpn, email: 'pete.h.pray@gmail.com' }
    const d = deps({ readMembers: async () => [{ rowNumber: 11, tab: 'current', name: 'Peter Pray', emails: ['petehpray@gmail.com'], expires: null }] })
    const r = await processPayment(ipn, d)
    expect(r.outcome).toBe('renewed')
    expect(d.writeCells).toHaveBeenCalledWith('current', 11, expect.objectContaining({ 'Payment Emails': 'pete.h.pray@gmail.com' }))
  })
  it('renewal from an ALREADY-known email -> does NOT rewrite Payment Emails', async () => {
    const d = deps({ readMembers: async () => [{ rowNumber: 11, tab: 'current', name: 'Peter Pray', emails: ['petehpray@yahoo.com'], expires: null }] })
    await processPayment(baseIpn, d)
    const call = (d.writeCells as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(call[2]).not.toHaveProperty('Payment Emails')
  })
  it('early renewal (30 days still remaining) -> credits the remaining days onto the new Expires, and the email reflects the credit', async () => {
    const now = new Date('2026-09-08T00:00:00Z')
    const futureExpires = new Date(now.getTime() + 30 * 86400000) // 30 days out
    const expiresStr = `${futureExpires.getUTCMonth() + 1}/${futureExpires.getUTCDate()}/${futureExpires.getUTCFullYear()}`
    const d = deps({
      readMembers: async () => [{ rowNumber: 11, tab: 'current', name: 'Peter Pray', emails: ['petehpray@yahoo.com'], expires: expiresStr }],
      now,
    })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('renewed')

    const expectedNewExpires = new Date(now.getTime() + (365 + 30) * 86400000)
    const expectedStr = `${expectedNewExpires.getUTCMonth() + 1}/${expectedNewExpires.getUTCDate()}/${expectedNewExpires.getUTCFullYear()}`
    expect(d.writeCells).toHaveBeenCalledWith('current', 11, expect.objectContaining({ Expires: expectedStr }))

    // Renewal email must reflect the credited days (renderRenewal's daysCredited line).
    expect(d.sendEmail).toHaveBeenCalled()
    const [, , html] = (d.sendEmail as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(html).toContain('Days credited for renewing early: 30')
  })
  it('duplicate txn -> skipped, no writes/emails', async () => {
    const d = deps({ alreadyProcessed: async () => true })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('duplicate')
    expect(d.writeCells).not.toHaveBeenCalled(); expect(d.sendEmail).not.toHaveBeenCalled()
  })
  it('unknown amount -> skipped-tier', async () => {
    const r = await processPayment({ ...baseIpn, amount: 12 }, deps())
    expect(r.outcome).toBe('skipped-tier')
  })
  it('$65 Couple new-member payment -> appends the primary row AND a partner placeholder row (NEEDS UPDATE sentinel, no noteEmails)', async () => {
    const coupleIpn: Ipn = { ...baseIpn, amount: 65 }
    const d = deps({ readMembers: async () => [] }) // no existing rows -> 'none' match -> new member
    const r = await processPayment(coupleIpn, d)
    expect(r.outcome).toBe('new')
    expect(d.appendNew).toHaveBeenCalledTimes(2)
    // 1st call: the primary (paying) member's row.
    expect(d.appendNew).toHaveBeenNthCalledWith(1, expect.objectContaining({ Name: 'Peter Pray', Tier: 'Couple', 'Email Address': 'petehpray@yahoo.com' }))
    // 2nd call: the partner placeholder. Name stays the sentinel; with zero
    // noteEmails the Email Address also stays the NEEDS UPDATE sentinel —
    // findPartnerPlaceholders (roster.ts) now keys off the NAME sentinel, but
    // this is still the "nothing to autofill" case.
    expect(d.appendNew).toHaveBeenNthCalledWith(2, expect.objectContaining({ Name: '[Partner of Peter Pray - UPDATE]', Tier: 'Couple', 'Email Address': 'NEEDS UPDATE' }))
  })
  it('$65 Couple new-member payment with exactly ONE noteEmail -> partner row Email Address is auto-filled with it', async () => {
    const coupleIpn: Ipn = { ...baseIpn, amount: 65, noteEmails: ['partner@x.com'] }
    const d = deps({ readMembers: async () => [] })
    const r = await processPayment(coupleIpn, d)
    expect(r.outcome).toBe('new')
    expect(d.appendNew).toHaveBeenCalledTimes(2)
    expect(d.appendNew).toHaveBeenNthCalledWith(2, expect.objectContaining({
      Name: '[Partner of Peter Pray - UPDATE]',
      Tier: 'Couple',
      'Email Address': 'partner@x.com',
    }))
  })
  it('$65 Couple new-member payment with ZERO noteEmails -> partner row Email Address stays NEEDS UPDATE', async () => {
    const coupleIpn: Ipn = { ...baseIpn, amount: 65, noteEmails: [] }
    const d = deps({ readMembers: async () => [] })
    const r = await processPayment(coupleIpn, d)
    expect(r.outcome).toBe('new')
    expect(d.appendNew).toHaveBeenNthCalledWith(2, expect.objectContaining({
      Name: '[Partner of Peter Pray - UPDATE]',
      Tier: 'Couple',
      'Email Address': 'NEEDS UPDATE',
    }))
  })
  it('$65 Couple new-member payment with MORE THAN ONE noteEmail -> ambiguous, does NOT guess, stays NEEDS UPDATE', async () => {
    const coupleIpn: Ipn = { ...baseIpn, amount: 65, noteEmails: ['a@x.com', 'b@x.com'] }
    const d = deps({ readMembers: async () => [] })
    const r = await processPayment(coupleIpn, d)
    expect(r.outcome).toBe('new')
    expect(d.appendNew).toHaveBeenNthCalledWith(2, expect.objectContaining({
      Name: '[Partner of Peter Pray - UPDATE]',
      Tier: 'Couple',
      'Email Address': 'NEEDS UPDATE',
    }))
  })
  it('$40 Single new-member payment -> appends only ONE row (no partner placeholder)', async () => {
    const d = deps({ readMembers: async () => [] })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('new')
    expect(d.appendNew).toHaveBeenCalledTimes(1)
  })
})

// I1 regression: every mutating path must claim the txn (markProcessed)
// BEFORE its first roster mutation (writeCells/appendNew/queuePending). If
// the function crashes/times out after a mutation but before markProcessed,
// a PayPal retry re-processes (alreadyProcessed=false) and double-renews —
// Expires jumps another ~year, compounded by day-credit. Claiming first
// means a retry short-circuits at the alreadyProcessed guard instead.
describe('processPayment idempotency: markProcessed is called BEFORE the first mutation', () => {
  function orderedDeps(over: Partial<Parameters<typeof processPayment>[1]> = {}) {
    const callOrder: string[] = []
    const d = {
      readMembers: async () => [{ rowNumber: 11, tab: 'current' as const, name: 'Peter Pray', emails: ['petehpray@yahoo.com'], expires: null }],
      writeCells: vi.fn(async () => { callOrder.push('writeCells') }),
      moveRow: vi.fn(async () => { callOrder.push('moveRow'); return 11 }),
      appendNew: vi.fn(async () => { callOrder.push('appendNew'); return 99 }),
      sendEmail: vi.fn(async () => { callOrder.push('sendEmail') }),
      queuePending: vi.fn(async () => { callOrder.push('queuePending') }),
      alreadyProcessed: async () => false,
      markProcessed: vi.fn(async () => { callOrder.push('markProcessed') }),
      now: new Date('2026-09-08T00:00:00Z'),
      ...over,
    }
    return { d, callOrder }
  }

  function firstMutationIndex(callOrder: string[]): number {
    const mutations = ['writeCells', 'moveRow', 'appendNew', 'queuePending']
    return callOrder.findIndex((c) => mutations.includes(c))
  }

  it('renewal path (exact email match): markProcessed index < first writeCells index', async () => {
    const { d, callOrder } = orderedDeps()
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('renewed')
    const markIdx = callOrder.indexOf('markProcessed')
    expect(markIdx).toBeGreaterThanOrEqual(0)
    expect(markIdx).toBeLessThan(firstMutationIndex(callOrder))
  })

  it('reactivation path (lapsed-tab match): markProcessed index < first moveRow/writeCells index', async () => {
    const { d, callOrder } = orderedDeps({
      readMembers: async () => [{ rowNumber: 11, tab: 'lapsed' as const, name: 'Peter Pray', emails: ['petehpray@yahoo.com'], expires: null }],
    })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('reactivated')
    const markIdx = callOrder.indexOf('markProcessed')
    expect(markIdx).toBeGreaterThanOrEqual(0)
    expect(markIdx).toBeLessThan(firstMutationIndex(callOrder))
  })

  it('name-review path: markProcessed index < queuePending index', async () => {
    // baseIpn pays via yahoo but the roster row has a gmail address -> no
    // exact/normalized/alias match, so matchPayment falls through to
    // name-review (mirrors the "Peter (yahoo pay, gmail row)" fixture above).
    const { d, callOrder } = orderedDeps({
      readMembers: async () => [{ rowNumber: 11, tab: 'current' as const, name: 'Peter Pray', emails: ['petehpray@gmail.com'], expires: null }],
    })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('review')
    const markIdx = callOrder.indexOf('markProcessed')
    expect(markIdx).toBeGreaterThanOrEqual(0)
    expect(markIdx).toBeLessThan(firstMutationIndex(callOrder))
  })

  it('new-member path: markProcessed index < first appendNew index', async () => {
    const { d, callOrder } = orderedDeps({ readMembers: async () => [] })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('new')
    const markIdx = callOrder.indexOf('markProcessed')
    expect(markIdx).toBeGreaterThanOrEqual(0)
    expect(markIdx).toBeLessThan(firstMutationIndex(callOrder))
  })

  it('duplicate txn -> markProcessed never called again, no mutation happens', async () => {
    const { d, callOrder } = orderedDeps({ alreadyProcessed: async () => true })
    const r = await processPayment(baseIpn, d)
    expect(r.outcome).toBe('duplicate')
    expect(callOrder).toEqual([]) // neither markProcessed nor any mutation ran
  })

  it('skipped-tier -> markProcessed not called (not committed to mutating)', async () => {
    const { d, callOrder } = orderedDeps()
    const r = await processPayment({ ...baseIpn, amount: 12 }, d)
    expect(r.outcome).toBe('skipped-tier')
    expect(callOrder).toEqual([])
  })
})

// Dual (Couple) memberships are TWO people = two roster rows. A renewal payment matches ONE row (whoever
// paid); the partner's row must get the same new Expires, or it silently lapses a year early.
describe('processPayment: Dual renewal extends the partner row too', () => {
  const now = new Date('2026-09-08T00:00:00Z')
  const coupleIpn: Ipn = { ...baseIpn, txnId: 'C1', email: 'kate@x.com', firstName: 'Kate', lastName: 'Kay', amount: 65 }
  type M = import('./match').MatchMember
  const kate: M = { rowNumber: 25, tab: 'current', name: 'Kate Kay', emails: ['kate@x.com'], ownEmails: ['kate@x.com'], partnerEmails: [], tier: 'Couple', expires: '9/1/2026' }
  const tom: M = { rowNumber: 26, tab: 'current', name: 'Tom Kay', emails: ['tom@x.com', 'kate@x.com'], ownEmails: ['tom@x.com'], partnerEmails: ['kate@x.com'], tier: 'Couple', expires: '9/1/2026' }
  const other: M = { rowNumber: 27, tab: 'current', name: 'Zed Zee', emails: ['zed@x.com'], ownEmails: ['zed@x.com'], partnerEmails: [], tier: 'Single', expires: '9/1/2026' }
  const newExp = (() => { const e = new Date(now.getTime() + 365 * 86400000); return `${e.getUTCMonth() + 1}/${e.getUTCDate()}/${e.getUTCFullYear()}` })()

  it('payer row and the partner row (linked via Partner Email) both get the new Expires', async () => {
    const d = deps({ readMembers: async () => [kate, tom, other], now })
    const r = await processPayment(coupleIpn, d)
    expect(r.outcome).toBe('renewed')
    expect(d.writeCells).toHaveBeenCalledWith('current', 25, expect.objectContaining({ Expires: newExp, Tier: 'Couple' }))
    expect(d.writeCells).toHaveBeenCalledWith('current', 26, expect.objectContaining({ Expires: newExp, Tier: 'Couple', Current: 'Yes', 'Reminder Count': '0' }))
    expect(d.writeCells).not.toHaveBeenCalledWith('current', 27, expect.anything())
  })
  it('link works in either direction: partner pays, the row that lists them as Partner Email is extended', async () => {
    const d = deps({ readMembers: async () => [tom, kate], now })
    await processPayment({ ...coupleIpn, email: 'tom@x.com', firstName: 'Tom' }, d)
    expect(d.writeCells).toHaveBeenCalledWith('current', 26, expect.objectContaining({ Expires: newExp }))
    expect(d.writeCells).toHaveBeenCalledWith('current', 25, expect.objectContaining({ Expires: newExp }))
  })
  it('a still-unfilled "[Partner of X - UPDATE]" placeholder counts as the partner', async () => {
    const ph: M = { rowNumber: 31, tab: 'current', name: '[Partner of Kate Kay - UPDATE]', emails: [], ownEmails: [], partnerEmails: [], tier: 'Couple', expires: '9/1/2026' }
    const d = deps({ readMembers: async () => [kate, ph], now })
    await processPayment(coupleIpn, d)
    expect(d.writeCells).toHaveBeenCalledWith('current', 31, expect.objectContaining({ Expires: newExp }))
  })
  it('partner on the Lapsed tab is moved back to current, then extended', async () => {
    const lapsedTom: M = { ...tom, tab: 'lapsed', rowNumber: 4 }
    const moveRow = vi.fn(async () => 40)
    const d = deps({ readMembers: async () => [kate, lapsedTom], moveRow, now })
    await processPayment(coupleIpn, d)
    expect(moveRow).toHaveBeenCalledWith('lapsed', 4, 'current')
    expect(d.writeCells).toHaveBeenCalledWith('current', 40, expect.objectContaining({ Expires: newExp, Current: 'Yes' }))
  })
  it('both on Lapsed: re-reads the roster after moving the payer so the partner row number is not stale', async () => {
    const lk: M = { ...kate, tab: 'lapsed', rowNumber: 3 }
    const lt: M = { ...tom, tab: 'lapsed', rowNumber: 4 }
    const shifted: M = { ...tom, tab: 'lapsed', rowNumber: 3 } // payer's row left the tab → partner shifted up
    let reads = 0
    const readMembers = async () => (reads++ === 0 ? [lk, lt] : [{ ...kate, rowNumber: 40 }, shifted])
    const moveRow = vi.fn(async () => 41)
    const d = deps({ readMembers, moveRow, now })
    expect((await processPayment(coupleIpn, d)).outcome).toBe('reactivated')
    expect(moveRow).toHaveBeenNthCalledWith(2, 'lapsed', 3, 'current')
  })
  it('Couple payment from a member with NO partner row -> appends a partner placeholder so the Dual counts as two', async () => {
    const solo: M = { ...kate, tier: 'Single' }
    const d = deps({ readMembers: async () => [solo], now })
    await processPayment(coupleIpn, d)
    expect(d.appendNew).toHaveBeenCalledWith(expect.objectContaining({ Name: '[Partner of Kate Kay - UPDATE]', Tier: 'Couple', Expires: newExp, 'Email Address': 'NEEDS UPDATE' }))
  })
  it('Single renewal never touches another row', async () => {
    const d = deps({ readMembers: async () => [{ ...kate, tier: 'Single' }, tom], now })
    await processPayment({ ...coupleIpn, amount: 40 }, d)
    expect(d.writeCells).toHaveBeenCalledTimes(1)
    expect(d.appendNew).not.toHaveBeenCalled()
  })
})
