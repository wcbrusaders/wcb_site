import { matchPayment, type MatchMember } from './match'
import { tierFromAmount, computeExpiration } from './tiers'
import { renderWelcome, renderRenewal } from './emails'
import { normalizeEmail } from '@/lib/roster'
import type { Ipn } from './paypal-ipn'

export type PendingCandidate = { rowNumber: number; tab: 'current' | 'lapsed' }

export interface ProcessDeps {
  readMembers: () => Promise<MatchMember[]>
  writeCells: (tab: 'current' | 'lapsed', row: number, updates: Record<string, string>) => Promise<void>
  moveRow: (from: 'current' | 'lapsed', row: number, to: 'current' | 'lapsed') => Promise<number>
  appendNew: (row: Record<string, string>) => Promise<number>
  sendEmail: (to: string, subject: string, html: string) => Promise<void>
  // Carries each candidate's TAB alongside its rowNumber — a name-review
  // candidate can live on EITHER tab (matchPayment scans both), and row
  // numbers are only unique WITHIN a tab. Losing the tab here was the root
  // of a data-corruption bug: a board confirm on a lapsed-tab candidate
  // would silently read/write an unrelated current-tab row sharing that
  // same physical row number.
  queuePending: (payload: Ipn, candidates: PendingCandidate[]) => Promise<void>
  alreadyProcessed: (txnId: string) => Promise<boolean>
  markProcessed: (txnId: string) => Promise<void>
  now: Date
}

type Outcome = 'renewed' | 'new' | 'reactivated' | 'review' | 'skipped-tier' | 'duplicate'

function fmtDate(d: Date): string {
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`
}

// ── Dual (Couple) partner rows ──────────────────────────────────────────────────────────────────
// A Dual membership is two people on two roster rows. They're linked by either row's Partner Email
// pointing at the other's own address, or (before the board fills it in) by the
// "[Partner of <Name> - UPDATE]" placeholder that a new Couple signup appends.
const realEmails = (list?: string[]) => new Set((list ?? []).map((e) => normalizeEmail(e)).filter((e) => e.includes('@')))
const overlaps = (a: Set<string>, b: Set<string>) => [...a].some((e) => b.has(e))
const lc = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

/** Same person by identity (name + an own email) — NOT by row: row numbers shift when rows move. */
function isSamePerson(a: MatchMember, b: MatchMember): boolean {
  return lc(a.name) !== '' && lc(a.name) === lc(b.name) && overlaps(realEmails(a.ownEmails), realEmails(b.ownEmails))
}

export function isPartnerOf(payer: MatchMember, row: MatchMember): boolean {
  if (isSamePerson(payer, row)) return false
  const payerOwn = realEmails(payer.ownEmails), rowOwn = realEmails(row.ownEmails)
  if (overlaps(realEmails(row.partnerEmails), payerOwn)) return true
  if (overlaps(realEmails(payer.partnerEmails), rowOwn)) return true
  return lc(payer.name) !== '' && lc(row.name).startsWith(`[partner of ${lc(payer.name)}`)
}

/** Couple renewal: give the partner's row the same new expiry (moving it back from Lapsed if needed).
 *  Re-reads the roster first — moving the payer's row shifts row numbers on the tab it left. If no
 *  partner row exists yet, append a placeholder so the Dual counts as two members. */
async function extendPartner(payer: MatchMember, payerRow: number, ipn: Ipn, deps: ProcessDeps, expires: string, paymentDate: string) {
  // The payer now lives on the current tab at payerRow; never pick that row as their own partner.
  const fresh = (await deps.readMembers()).filter((m) => !(m.tab === 'current' && m.rowNumber === payerRow))
  const partner = fresh.find((m) => m.tab === 'current' && isPartnerOf(payer, m)) ?? fresh.find((m) => isPartnerOf(payer, m))
  const updates = { Tier: 'Couple', Expires: expires, 'Payment Date': paymentDate, Current: 'Yes', 'Last Reminder Sent': '', 'Reminder Count': '0' }
  if (partner) {
    const row = partner.tab === 'lapsed' ? await deps.moveRow('lapsed', partner.rowNumber, 'current') : partner.rowNumber
    await deps.writeCells('current', row, updates)
    return
  }
  const payerName = payer.name?.trim() || `${ipn.firstName} ${ipn.lastName}`.trim()
  await deps.appendNew({
    Name: `[Partner of ${payerName} - UPDATE]`,
    Tier: 'Couple',
    'Email Address': ipn.noteEmails.length === 1 ? ipn.noteEmails[0] : 'NEEDS UPDATE',
    'Payment Date': paymentDate,
    Expires: expires,
    Current: 'Yes',
  })
}

export async function processPayment(ipn: Ipn, deps: ProcessDeps): Promise<{ outcome: Outcome }> {
  if (await deps.alreadyProcessed(ipn.txnId)) {
    return { outcome: 'duplicate' }
  }

  const tier = tierFromAmount(ipn.amount)
  if (!tier) {
    return { outcome: 'skipped-tier' }
  }

  const members = await deps.readMembers()
  const result = matchPayment({ email: ipn.email, firstName: ipn.firstName, lastName: ipn.lastName }, members)

  if (result.kind === 'exact' || result.kind === 'normalized' || result.kind === 'alias') {
    const member = result.member
    // Credit remaining days on the member's CURRENT expiry (renewal or
    // reactivation) rather than resetting to a flat 365 days — an early
    // renewer keeps the time they already paid for.
    const { expires, daysCredited } = computeExpiration(member.expires, deps.now)
    const paymentDate = fmtDate(deps.now)

    // Auto-catalog: if this payer email isn't already one of the member's known
    // emails, append it to their 'Payment Emails' alias column so a future
    // payment from the same address exact-matches. member.emails already holds
    // every known address (incl. existing aliases); member.paymentEmails is the
    // raw alias-column cell we append to so we don't clobber existing aliases.
    const payer = normalizeEmail(ipn.email)
    const knownEmails = new Set(member.emails.map((e) => normalizeEmail(e)))
    const aliasWrite: Record<string, string> = {}
    if (payer && !knownEmails.has(payer)) {
      const existing = (member.paymentEmails ?? '').split(',').map((e) => e.trim()).filter(Boolean)
      aliasWrite['Payment Emails'] = [...existing, payer].join(', ')
    }

    // Claim the txn BEFORE the first mutation: from here on we're committed
    // to mutating the roster, so a crash/timeout after this point but before
    // completion must make a PayPal retry short-circuit at the
    // `alreadyProcessed` guard above rather than double-renew (which would
    // jump Expires by another ~year, compounded by day-credit).
    await deps.markProcessed(ipn.txnId)

    if (member.tab === 'lapsed') {
      const newRow = await deps.moveRow('lapsed', member.rowNumber, 'current')
      await deps.writeCells('current', newRow, {
        Tier: tier,
        Expires: expires,
        'Payment Date': paymentDate,
        Current: 'Yes',
        'Last Reminder Sent': '',
        'Reminder Count': '0',
        ...aliasWrite,
      })
      if (tier === 'Couple') await extendPartner(member, newRow, ipn, deps, expires, paymentDate)
      const { subject, html } = renderRenewal({ firstName: ipn.firstName, tier, expiration: expires, daysCredited })
      await deps.sendEmail(ipn.email, subject, html)
      return { outcome: 'reactivated' }
    }

    await deps.writeCells('current', member.rowNumber, {
      Tier: tier,
      Expires: expires,
      'Payment Date': paymentDate,
      Current: 'Yes',
      'Last Reminder Sent': '',
      'Reminder Count': '0',
      ...aliasWrite,
    })
    if (tier === 'Couple') await extendPartner(member, member.rowNumber, ipn, deps, expires, paymentDate)
    const { subject, html } = renderRenewal({ firstName: ipn.firstName, tier, expiration: expires, daysCredited })
    await deps.sendEmail(ipn.email, subject, html)
    return { outcome: 'renewed' }
  }

  if (result.kind === 'name-review') {
    const candidates = result.candidates.map((c) => ({ rowNumber: c.rowNumber, tab: c.tab }))
    // Claim before the first mutation (queuePending), same reasoning as above.
    await deps.markProcessed(ipn.txnId)
    await deps.queuePending(ipn, candidates)
    const softAckHtml = `<p>Hi ${ipn.firstName},</p><p>We received your payment and are finalizing your membership. You'll get a confirmation email shortly.</p>`
    await deps.sendEmail(ipn.email, 'Payment received — finalizing your membership', softAckHtml)
    return { outcome: 'review' }
  }

  // none: brand-new member
  const { expires } = computeExpiration(null, deps.now)
  const paymentDate = fmtDate(deps.now)
  // Claim before the first mutation (appendNew), same reasoning as above.
  await deps.markProcessed(ipn.txnId)
  await deps.appendNew({
    Name: `${ipn.firstName} ${ipn.lastName}`.trim(),
    Tier: tier,
    'Email Address': ipn.email,
    'Payment Date': paymentDate,
    Expires: expires,
    Current: 'Yes',
    'Join Date': paymentDate,
  })
  // A Couple/Dual signup is really two people, but PayPal only tells us
  // about the one who paid. Append a placeholder row for the partner so the
  // board can complete it later (completePartnerAction) — the NAME always
  // stays the '[Partner of X - UPDATE]' sentinel (the partner's name isn't
  // reliably parseable from the IPN payload), which is what
  // findPartnerPlaceholders (roster.ts) now keys on.
  //
  // The partner's EMAIL, though, PayPal often DOES carry — in the payment
  // note field, parsed into ipn.noteEmails (payer's own address already
  // excluded, lowercased + deduped). Auto-fill it onto the partner row only
  // when it's unambiguous:
  //   - exactly one noteEmail -> that's the partner's, use it
  //   - zero -> nothing to fill, keep the NEEDS UPDATE sentinel
  //   - more than one -> ambiguous (can't tell which is the partner's);
  //     do NOT guess, keep NEEDS UPDATE so it flags for board review
  const partnerEmail = ipn.noteEmails.length === 1 ? ipn.noteEmails[0] : 'NEEDS UPDATE'
  if (tier === 'Couple') {
    await deps.appendNew({
      Name: `[Partner of ${ipn.firstName} ${ipn.lastName} - UPDATE]`.trim(),
      Tier: tier,
      'Email Address': partnerEmail,
      'Payment Date': paymentDate,
      Expires: expires,
      Current: 'Yes',
    })
  }
  const { subject, html } = renderWelcome({ firstName: ipn.firstName, tier, expiration: expires })
  await deps.sendEmail(ipn.email, subject, html)
  return { outcome: 'new' }
}
