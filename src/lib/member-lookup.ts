import type { Prisma } from '@prisma/client'

type MemberDb = { member: { findFirst: (args: Prisma.MemberFindFirstArgs) => Promise<unknown> } }

/**
 * Find the Member row for an email, preferring a row whose OWN Email Address it is over a row that only
 * lists it as a Google Email (a Dual partner's address typed into the other partner's Google Email
 * column must resolve to the partner, not the payer). Within each column, current rows win, then the
 * most recently updated. A current Google-Email row still beats a non-current own row.
 */
export async function findMemberByEmail<S extends Prisma.MemberSelect>(
  db: MemberDb,
  email: string,
  select: S,
): Promise<Prisma.MemberGetPayload<{ select: S }> | null> {
  const find = (where: Prisma.MemberWhereInput) =>
    db.member.findFirst({
      where,
      orderBy: [{ current: 'desc' }, { updatedAt: 'desc' }],
      select: { ...select, current: true },
    }) as Promise<(Prisma.MemberGetPayload<{ select: S }> & { current: boolean }) | null>
  const [own, viaGoogle] = await Promise.all([find({ OR: [{ emailAddress: email }] }), find({ OR: [{ googleEmail: email }] })])
  if (own && viaGoogle && viaGoogle.current && !own.current) return viaGoogle
  return own ?? viaGoogle
}
