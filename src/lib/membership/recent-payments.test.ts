import { describe, it, expect } from 'vitest'
import { buildRecentPayments, eventOutcomeLabel, type RosterPayer, type PaymentEventLite } from './recent-payments'

const NOW = new Date('2026-12-03T12:00:00Z')
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const m = (over: Partial<RosterPayer>): RosterPayer => ({
  name: 'Jane Doe', tier: 'Single', emailAddress: 'jane@x.com', googleEmail: null, partnerEmail: null,
  paymentDate: day('2026-11-20'), joinDate: day('2024-01-10'), expires: day('2027-11-20'), membershipState: 'active', ...over,
})
const ev = (over: Partial<PaymentEventLite>): PaymentEventLite => ({
  txnId: 'T1', createdAt: new Date('2026-11-20T15:00:00Z'), amount: 40, payerName: 'Jane Doe', payerEmail: 'jane@x.com', outcome: 'renewed', ...over,
})

describe('buildRecentPayments', () => {
  it('lists roster payments in the window, newest first, as renewed vs new', () => {
    const r = buildRecentPayments([
      m({ name: 'Old Timer', paymentDate: day('2026-11-02') }),
      m({ name: 'New Person', emailAddress: 'new@x.com', paymentDate: day('2026-11-13'), joinDate: day('2026-11-13') }),
      m({ name: 'Ancient', paymentDate: day('2026-01-01') }), // outside 120d window
    ], [], NOW)
    expect(r.entries.map((e) => [e.names.join(' & '), e.kind])).toEqual([['New Person', 'New'], ['Old Timer', 'Renewed']])
  })
  it('skips records no longer on the roster at all (membershipState "former", e.g. a replaced placeholder)', () => {
    const r = buildRecentPayments([m({}), m({ name: '[Partner of Jane Doe - UPDATE]', emailAddress: 'needs update', membershipState: 'former' })], [], NOW)
    expect(r.entries.map((e) => e.names[0])).toEqual(['Jane Doe'])
  })
  it('groups a Dual pair (linked by Partner Email) into one entry', () => {
    const r = buildRecentPayments([
      m({ name: 'Keith I', tier: 'Couple', emailAddress: 'k@x.com', partnerEmail: 'a@x.com', paymentDate: day('2026-08-29'), joinDate: day('2026-08-29') }),
      m({ name: 'Alan I', tier: 'Couple', emailAddress: 'a@x.com', partnerEmail: 'k@x.com', paymentDate: day('2026-08-29'), joinDate: null }),
    ], [], NOW)
    expect(r.entries).toHaveLength(1)
    expect(r.entries[0]).toMatchObject({ names: ['Keith I', 'Alan I'], tier: 'Couple', kind: 'New' })
  })
  it('marks a roster entry as PayPal-confirmed when a webhook event for that member applied that day', () => {
    const r = buildRecentPayments([m({})], [ev({})], NOW)
    expect(r.entries[0].paypal).toBe(true)
    expect(r.issues).toEqual([])
  })
  it('matches the event by payer name when PayPal used a different email', () => {
    const r = buildRecentPayments([m({})], [ev({ payerEmail: 'other@y.com' })], NOW)
    expect(r.entries[0].paypal).toBe(true)
  })
  it('surfaces payments that did NOT apply (wrong amount, review, error) as issues', () => {
    const r = buildRecentPayments([], [
      ev({ txnId: 'A', outcome: 'skipped-tier', amount: 41.5 }),
      ev({ txnId: 'B', outcome: 'review' }),
      ev({ txnId: 'C', outcome: 'error' }),
      ev({ txnId: 'D', outcome: 'renewed' }), // applied but member row not in window → not an issue
    ], NOW)
    expect(r.issues.map((i) => i.txnId)).toEqual(['A', 'B', 'C'])
  })
  it('a review that the board already resolved is not an issue', () => {
    const r = buildRecentPayments([], [ev({ outcome: 'review' })], NOW, { resolvedTxnIds: new Set(['T1']) })
    expect(r.issues).toEqual([])
  })
  it('totals: people renewed vs joined in the window (a Dual counts as two people)', () => {
    const r = buildRecentPayments([
      m({ name: 'A', emailAddress: 'a1@x.com' }),
      m({ name: 'K', tier: 'Couple', emailAddress: 'k@x.com', partnerEmail: 'p@x.com', joinDate: day('2026-11-20') }),
      m({ name: 'P', tier: 'Couple', emailAddress: 'p@x.com', partnerEmail: 'k@x.com', joinDate: null }),
    ], [], NOW)
    expect(r.totals).toEqual({ renewedPeople: 1, newPeople: 2 })
  })
})

describe('eventOutcomeLabel', () => {
  it('explains each problem outcome in plain words', () => {
    expect(eventOutcomeLabel('skipped-tier', 41.5)).toMatch(/\$41\.50.*not \$40 or \$65/)
    expect(eventOutcomeLabel('review', 40)).toMatch(/review/i)
    expect(eventOutcomeLabel('error', 40)).toMatch(/error/i)
    expect(eventOutcomeLabel('not-processed:refunded', -40)).toMatch(/refunded/i)
  })
})
