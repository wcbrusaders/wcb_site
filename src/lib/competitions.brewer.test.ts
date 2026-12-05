/* eslint-disable @typescript-eslint/no-explicit-any -- loose hand-rolled Prisma fake */
import { describe, test, expect } from 'vitest'
import { isPartnerPair, canLogFor, brewerChoices, addEntryFor, addEntry, editEntry, deleteEntry } from './competitions'

// Fake names/emails only.
type M = { id: string; name: string | null; emailAddress: string | null; googleEmail: string | null; partnerEmail: string | null; current: boolean; membershipState: string }
const mem = (id: string, over: Partial<M> = {}): M => ({
  id, name: `Test ${id}`, emailAddress: `${id}@example.test`, googleEmail: null, partnerEmail: null, current: true, membershipState: 'active', ...over,
})

function fakeDb(members: M[], entries: any[] = []) {
  const matches = (m: M, w: any): boolean => {
    if (!w) return true
    if (w.id?.not !== undefined && m.id === w.id.not) return false
    if (w.name?.not === null && m.name == null) return false
    const eq = (v: string | null, c: any) => (v ?? '').toLowerCase() === String(c?.equals ?? c).toLowerCase()
    if ('emailAddress' in w && !eq(m.emailAddress, w.emailAddress)) return false
    if ('googleEmail' in w && !eq(m.googleEmail, w.googleEmail)) return false
    if (w.partnerEmail?.in && !w.partnerEmail.in.includes(m.partnerEmail)) return false
    if ('current' in w && m.current !== w.current) return false
    if (w.membershipState?.not !== undefined && m.membershipState === w.membershipState.not) return false
    if (w.OR && !w.OR.some((c: any) => matches(m, c))) return false
    return true
  }
  const created: any[] = []
  return {
    created,
    db: {
      member: {
        findUnique: async ({ where }: any) => members.find((m) => m.id === where.id) ?? null,
        findMany: async ({ where }: any) => members.filter((m) => matches(m, where)),
      },
      competition: { findUnique: async ({ where }: any) => (where.id === 'c1' ? { id: 'c1', shippingDeadline: new Date('2030-01-01') } : null) },
      compEntry: {
        findUnique: async ({ where }: any) => entries.find((e) => e.id === where.id) ?? null,
        create: async ({ data }: any) => { const row = { id: `new${created.length + 1}`, ...data }; created.push(row); return row },
        update: async ({ where, data }: any) => Object.assign(entries.find((e) => e.id === where.id), data),
        delete: async ({ where }: any) => { entries.splice(entries.findIndex((e) => e.id === where.id), 1); return {} },
      },
    } as any,
  }
}

// a ↔ b are partners (only a's row records it — the common Dual shape); c is unrelated; board is board.
const a = mem('a', { partnerEmail: 'b@example.test' })
const b = mem('b')
const c = mem('c')
const former = mem('f', { current: false, membershipState: 'former' })
const placeholder = mem('p', { emailAddress: 'NEEDS UPDATE', partnerEmail: 'NEEDS UPDATE' })
const all = () => [a, b, c, former, placeholder].map((m) => ({ ...m }))
const BEER = { beerName: 'Test Saison', style: '25B Saison', channel: 'club_ship' as const, registered: false }

describe('isPartnerPair', () => {
  test('either direction, case/space-insensitive, google email counts', () => {
    expect(isPartnerPair(a, b)).toBe(true)
    expect(isPartnerPair(mem('x', { partnerEmail: ' B@Example.TEST ' }), b)).toBe(true)
    expect(isPartnerPair(b, a)).toBe(true)
    expect(isPartnerPair(mem('x', { partnerEmail: 'y2@example.test' }), mem('y', { googleEmail: 'y2@example.test' }))).toBe(true)
    expect(isPartnerPair(a, c)).toBe(false)
  })
  test('sentinels / blanks never pair', () => {
    expect(isPartnerPair(placeholder, mem('q', { emailAddress: 'NEEDS UPDATE' }))).toBe(false)
    expect(isPartnerPair(mem('x'), mem('y'))).toBe(false)
    expect(isPartnerPair(null, b)).toBe(false)
  })
})

describe('canLogFor', () => {
  test('self always; partner (both directions); not an unrelated member', async () => {
    const { db } = fakeDb(all())
    const member = (id: string) => ({ memberId: id, isBoard: false })
    expect(await canLogFor(member('c'), 'c', { db })).toBe(true)
    expect(await canLogFor(member('a'), 'b', { db })).toBe(true)
    expect(await canLogFor(member('b'), 'a', { db })).toBe(true)
    expect(await canLogFor(member('a'), 'c', { db })).toBe(false)
  })
  test('board may pick anyone on the roster, but not a former member or a missing id', async () => {
    const { db } = fakeDb(all())
    const board = { memberId: 'c', isBoard: true }
    expect(await canLogFor(board, 'a', { db })).toBe(true)
    expect(await canLogFor(board, 'f', { db })).toBe(false)
    expect(await canLogFor(board, 'nope', { db })).toBe(false)
  })
  test('rejects non-string / empty targets', async () => {
    const { db } = fakeDb(all())
    for (const t of [undefined, null, '', 42, { id: 'b' }]) expect(await canLogFor({ memberId: 'a', isBoard: true }, t, { db })).toBe(false)
  })
})

describe('brewerChoices', () => {
  test('member: only their partner', async () => {
    const { db } = fakeDb(all())
    expect(await brewerChoices({ memberId: 'a', isBoard: false }, { db })).toEqual({ partners: [{ id: 'b', name: 'Test b' }], others: [] })
    expect(await brewerChoices({ memberId: 'b', isBoard: false }, { db })).toEqual({ partners: [{ id: 'a', name: 'Test a' }], others: [] })
    expect(await brewerChoices({ memberId: 'c', isBoard: false }, { db })).toEqual({ partners: [], others: [] })
  })
  test('board: partner first, then the roster (no self, no former)', async () => {
    const { db } = fakeDb(all())
    const r = await brewerChoices({ memberId: 'a', isBoard: true }, { db })
    expect(r.partners.map((m) => m.id)).toEqual(['b'])
    expect(r.others.map((m) => m.id).sort()).toEqual(['c', 'p'])
  })
})

describe('addEntryFor', () => {
  test('no brewer / self → the viewer', async () => {
    const { db, created } = fakeDb(all())
    expect((await addEntryFor('c1', BEER, { memberId: 'c', isBoard: false }, undefined, { db })).ok).toBe(true)
    expect((await addEntryFor('c1', BEER, { memberId: 'c', isBoard: false }, 'c', { db })).ok).toBe(true)
    expect(created.map((e) => e.memberId)).toEqual(['c', 'c'])
  })
  test('partner → created on the TARGET member', async () => {
    const { db, created } = fakeDb(all())
    expect(await addEntryFor('c1', BEER, { memberId: 'a', isBoard: false }, 'b', { db })).toEqual({ ok: true, id: 'new1' })
    expect(created[0]).toMatchObject({ memberId: 'b', competitionId: 'c1', beerName: 'Test Saison' })
  })
  test('non-partner member is forbidden; board may log for anyone on the roster', async () => {
    const { db, created } = fakeDb(all())
    expect(await addEntryFor('c1', BEER, { memberId: 'a', isBoard: false }, 'c', { db })).toEqual({ ok: false, reason: 'forbidden' })
    expect(await addEntryFor('c1', BEER, { memberId: 'c', isBoard: true }, 'f', { db })).toEqual({ ok: false, reason: 'forbidden' })
    expect((await addEntryFor('c1', BEER, { memberId: 'c', isBoard: true }, 'a', { db })).ok).toBe(true)
    expect(created.map((e) => e.memberId)).toEqual(['a'])
  })
  test('non-string brewerId → validation', async () => {
    const { db } = fakeDb(all())
    expect(await addEntryFor('c1', BEER, { memberId: 'a', isBoard: true }, { id: 'b' }, { db })).toEqual({ ok: false, reason: 'validation' })
  })
})

describe('addEntry hardening', () => {
  test('copies only allowlisted fields; rejects a bogus channel; coerces flags to booleans', async () => {
    const { db, created } = fakeDb(all())
    const evil = { ...BEER, memberId: 'c', id: 'zzz', result: 'gold', registered: 'yes', bottled: 1 } as any
    expect((await addEntry('c1', evil, 'a', { db })).ok).toBe(true)
    expect(created[0]).toEqual({ id: 'new1', competitionId: 'c1', memberId: 'a', beerName: 'Test Saison', style: '25B Saison', channel: 'club_ship', registered: false, bottled: false })
    expect(await addEntry('c1', { ...BEER, channel: 'teleport' as any }, 'a', { db })).toEqual({ ok: false, reason: 'validation' })
  })
})

describe('partner may tick Registered/Bottled and delete; nothing else', () => {
  const entries = () => [{ id: 'e1', competitionId: 'c1', memberId: 'b', beerName: 'X', style: 'Y', channel: 'club_ship', registered: false, bottled: false, result: null, score: null }]
  test('editEntry', async () => {
    const { db } = fakeDb(all(), entries())
    expect(await editEntry('e1', { registered: true, bottled: true }, { memberId: 'a', isBoard: false }, { db })).toEqual({ ok: true })
    expect(await editEntry('e1', { beerName: 'Renamed' }, { memberId: 'a', isBoard: false }, { db })).toEqual({ ok: false, reason: 'forbidden' })
    expect(await editEntry('e1', { registered: true, beerName: 'Renamed' }, { memberId: 'a', isBoard: false }, { db })).toEqual({ ok: false, reason: 'forbidden' })
    expect(await editEntry('e1', { registered: true }, { memberId: 'c', isBoard: false }, { db })).toEqual({ ok: false, reason: 'forbidden' })
  })
  test('partner may also switch the shipping method; a non-partner may not', async () => {
    const { db } = fakeDb(all(), entries())
    expect(await editEntry('e1', { channel: 'self_ship' }, { memberId: 'a', isBoard: false }, { db })).toEqual({ ok: true })
    expect(await editEntry('e1', { channel: 'dropoff' }, { memberId: 'c', isBoard: false }, { db })).toEqual({ ok: false, reason: 'forbidden' })
  })
  test('deleteEntry', async () => {
    expect(await deleteEntry('e1', 'c', { db: fakeDb(all(), entries()).db })).toEqual({ ok: false, reason: 'forbidden' })
    expect(await deleteEntry('e1', 'a', { db: fakeDb(all(), entries()).db })).toEqual({ ok: true })
  })
})
