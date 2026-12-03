// Board "Recent payments" panel: who renewed/joined lately (from the roster — the source of truth,
// so cash and hand-entered payments show too) plus any PayPal payment that reached the site but did
// NOT apply to the roster (wrong amount, needs review, error, refund) so nothing vanishes silently.

export type RosterPayer = {
  name: string | null
  tier: string | null
  emailAddress: string | null
  googleEmail: string | null
  partnerEmail: string | null
  paymentDate: Date | null
  joinDate: Date | null
  expires: Date | null
  membershipState: string
}

export type PaymentEventLite = {
  txnId: string
  createdAt: Date
  amount: number
  payerName: string | null
  payerEmail: string | null
  outcome: string
}

export type RecentEntry = {
  date: Date
  names: string[]
  tier: string | null
  kind: 'New' | 'Renewed'
  expires: Date | null
  paypal: boolean
  lapsed: boolean
}

export type RecentIssue = PaymentEventLite & { label: string }

export type RecentPayments = {
  entries: RecentEntry[]
  issues: RecentIssue[]
  totals: { renewedPeople: number; newPeople: number }
  windowDays: number
}

const APPLIED = new Set(['renewed', 'new', 'reactivated'])
const DAY = 86400000
const ymd = (d: Date) => d.toISOString().slice(0, 10)
const lc = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

export function eventOutcomeLabel(outcome: string, amount: number): string {
  if (outcome === 'skipped-tier') return `Paid $${amount.toFixed(2)} — not $40 or $65, so it wasn't applied to anyone. Update the roster by hand.`
  if (outcome === 'review') return 'Name matched but email didn\'t — waiting for board review (see "Payments needing review").'
  if (outcome === 'error') return 'The site hit an error applying this payment — check the roster by hand.'
  if (outcome.startsWith('not-processed:')) {
    const status = outcome.slice('not-processed:'.length) || 'unknown'
    return `PayPal reported this as "${status}" — not applied. Check PayPal (refunds/reversals need a manual roster fix).`
  }
  return outcome
}

function linked(a: RosterPayer, b: RosterPayer): boolean {
  const own = (m: RosterPayer) => [lc(m.emailAddress), lc(m.googleEmail)].filter((e) => e.includes('@'))
  const pa = lc(a.partnerEmail), pb = lc(b.partnerEmail)
  return (pa !== '' && own(b).includes(pa)) || (pb !== '' && own(a).includes(pb)) ||
    lc(b.name).startsWith(`[partner of ${lc(a.name)}`) || lc(a.name).startsWith(`[partner of ${lc(b.name)}`)
}

function eventMatches(e: PaymentEventLite, people: RosterPayer[], date: Date): boolean {
  if (!APPLIED.has(e.outcome)) return false
  if (Math.abs(+e.createdAt - +date) > 2 * DAY) return false // roster dates are calendar days, events are timestamps
  return people.some((p) =>
    (lc(e.payerEmail) !== '' && [lc(p.emailAddress), lc(p.googleEmail)].includes(lc(e.payerEmail))) ||
    (lc(e.payerName) !== '' && lc(e.payerName) === lc(p.name)))
}

export function buildRecentPayments(
  members: RosterPayer[],
  events: PaymentEventLite[],
  now: Date,
  opts: { windowDays?: number; resolvedTxnIds?: Set<string> } = {},
): RecentPayments {
  const windowDays = opts.windowDays ?? 120
  const since = now.getTime() - windowDays * DAY
  const recent = members
    .filter((m) => m.paymentDate && m.paymentDate.getTime() >= since && m.membershipState !== 'former') // 'former' = gone from the roster
    .sort((a, b) => +b.paymentDate! - +a.paymentDate!)

  const used = new Set<RosterPayer>()
  const entries: RecentEntry[] = []
  let renewedPeople = 0, newPeople = 0
  for (const m of recent) {
    if (used.has(m)) continue
    used.add(m)
    const group = [m]
    if (lc(m.tier) === 'couple') {
      const partner = recent.find((o) => !used.has(o) && lc(o.tier) === 'couple' && ymd(o.paymentDate!) === ymd(m.paymentDate!) && linked(m, o))
      if (partner) { used.add(partner); group.push(partner) }
    }
    // Placeholder rows ("[Partner of X - UPDATE]") sort after the real name.
    group.sort((a, b) => Number(lc(a.name).startsWith('[')) - Number(lc(b.name).startsWith('[')))
    const date = m.paymentDate!
    const isNew = group.some((g) => g.joinDate && ymd(g.joinDate) === ymd(date))
    if (isNew) newPeople += group.length; else renewedPeople += group.length
    entries.push({
      date,
      names: group.map((g) => g.name ?? '(no name)'),
      tier: m.tier,
      kind: isNew ? 'New' : 'Renewed',
      expires: m.expires,
      paypal: events.some((e) => eventMatches(e, group, date)),
      lapsed: group.every((g) => g.membershipState === 'lapsed'),
    })
  }

  const issues = events
    .filter((e) => e.createdAt.getTime() >= since && !APPLIED.has(e.outcome) && e.outcome !== 'duplicate')
    .filter((e) => !(e.outcome === 'review' && opts.resolvedTxnIds?.has(e.txnId)))
    .sort((a, b) => +b.createdAt - +a.createdAt)
    .map((e) => ({ ...e, label: eventOutcomeLabel(e.outcome, e.amount) }))

  return { entries, issues, totals: { renewedPeople, newPeople }, windowDays }
}
