// Read-only helpers for the members hub (/members) dashboard.
//
// Pure helpers (renewalState, tenureShort, loanSummary, compMilestones,
// fmtDay) have no db/react imports so they unit-test cleanly; the two small
// queries take an injectable db like the rest of src/lib.

import { prisma } from './db'
import { normalizeEmail } from './roster'

const DAY = 86_400_000
/** Length of a membership year — the ring shows the fraction of this left. */
export const MEMBERSHIP_YEAR_DAYS = 365
/** Mirrors membershipStatus(): within this many days = "renews soon". */
export const RENEW_SOON_DAYS = 30

const valid = (d: Date | string | null | undefined): Date | null => {
  if (d == null) return null
  const x = new Date(d)
  return isNaN(x.getTime()) ? null : x
}

/** "May 1, 2027" for a date-only value (stored as midnight UTC). '' if missing/invalid. */
export function fmtDay(d: Date | string | null | undefined): string {
  const x = valid(d)
  return x ? x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''
}

// ── Renewal ring ───────────────────────────────────────────────────────────────
export type RenewalKind = 'active' | 'soon' | 'expired' | 'inactive' | 'unknown'
export type RenewalState = {
  kind: RenewalKind
  /** Whole days until expiry (negative = past). null when no expiry date. */
  daysLeft: number | null
  /** 0..1 fraction of the membership year remaining (0 when expired/inactive/unknown). */
  fraction: number
}

export function renewalState(
  r: { current: boolean; expires: Date | string | null },
  now: Date = new Date(),
): RenewalState {
  const exp = valid(r.expires)
  const daysLeft = exp ? Math.ceil((exp.getTime() - now.getTime()) / DAY) : null
  if (!r.current) return { kind: 'inactive', daysLeft, fraction: 0 }
  if (daysLeft == null) return { kind: 'unknown', daysLeft, fraction: 0 }
  if (daysLeft < 0) return { kind: 'expired', daysLeft, fraction: 0 }
  const fraction = Math.min(1, daysLeft / MEMBERSHIP_YEAR_DAYS)
  return { kind: daysLeft <= RENEW_SOON_DAYS ? 'soon' : 'active', daysLeft, fraction }
}

// ── Tenure stat ────────────────────────────────────────────────────────────────
/** Compact tenure for a big-number tile: "2 yrs", "1 yr", "5 mo", "<1 mo". '' if unknown/future. */
export function tenureShort(joinDate: Date | string | null, now: Date = new Date()): string {
  const j = valid(joinDate)
  if (!j || j.getTime() > now.getTime()) return ''
  let months = (now.getUTCFullYear() - j.getUTCFullYear()) * 12 + (now.getUTCMonth() - j.getUTCMonth())
  if (now.getUTCDate() < j.getUTCDate()) months -= 1
  if (months < 0) months = 0
  const years = Math.floor(months / 12)
  if (years >= 1) return `${years} yr${years === 1 ? '' : 's'}`
  return months === 0 ? '<1 mo' : `${months} mo`
}

// ── Loans ──────────────────────────────────────────────────────────────────────
export type LoanLite = { category: 'book' | 'equipment'; dueAt: Date | string }
export type LoanSummary = { count: number; overdue: number; soonestDue: Date | null }

export function loanSummary(loans: LoanLite[], category: LoanLite['category'], now: Date = new Date()): LoanSummary {
  const mine = loans.filter((l) => l.category === category).map((l) => valid(l.dueAt)).filter((d): d is Date => !!d)
  mine.sort((a, b) => a.getTime() - b.getTime())
  return {
    count: mine.length,
    overdue: mine.filter((d) => d.getTime() < now.getTime()).length,
    soonestDue: mine[0] ?? null,
  }
}

/** The signed-in member's open (unreturned) loans — just category + due date. */
export async function listMyOpenLoans(memberId: string, deps: { db?: typeof prisma } = {}): Promise<LoanLite[]> {
  const db = deps.db ?? prisma
  const loans = await db.loan.findMany({
    where: { memberId, returnedAt: null },
    select: { dueAt: true, copy: { select: { item: { select: { category: true } } } } },
    orderBy: { dueAt: 'asc' },
  })
  return loans.map((l) => ({
    category: (l.copy?.item?.category ?? 'equipment') as LoanLite['category'],
    dueAt: l.dueAt,
  }))
}

/** The roster name for a partner email (null if not found / sentinel email). */
export async function partnerName(email: string | null, deps: { db?: typeof prisma } = {}): Promise<string | null> {
  if (!email || !email.includes('@')) return null
  const db = deps.db ?? prisma
  const e = normalizeEmail(email)
  const m = await db.member.findFirst({
    where: { OR: [{ emailAddress: e }, { googleEmail: e }] },
    select: { name: true },
  })
  return m?.name ?? null
}

// ── Competition milestones (Coming up strip) ──────────────────────────────────
export type Milestone = { key: 'register' | 'arrive' | 'awards'; label: string; date: Date }

/** Registration → beer arrives by → awards (awards only once set). */
export function compMilestones(c: {
  registrationDeadline: Date | string; shippingDeadline: Date | string; resultsDate: Date | string | null
}): Milestone[] {
  const out: Milestone[] = []
  const reg = valid(c.registrationDeadline)
  const ship = valid(c.shippingDeadline)
  const awards = valid(c.resultsDate)
  if (reg) out.push({ key: 'register', label: 'Register', date: reg })
  if (ship) out.push({ key: 'arrive', label: 'Beer arrives', date: ship })
  if (awards) out.push({ key: 'awards', label: 'Awards', date: awards })
  return out
}
