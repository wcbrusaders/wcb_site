/* eslint-disable @typescript-eslint/no-explicit-any -- loose test doubles */
import { describe, it, expect, vi } from 'vitest'
import { PUBLIC_SHOW_BREWER_NAMES } from './public-name'
import { buildTrophyCase, clubYear, getTrophyCase, trophyHeadline, RECENT_WINS, type TrophyEntryRow } from './trophy-case'

vi.mock('@/lib/db', () => ({ prisma: {} }))

const NOW = new Date('2026-12-03T15:00:00Z')
const comp = (id: string, ship: string, results: string | null = null, name = `Fake Open ${id}`) =>
  ({ id, name, shippingDeadline: new Date(ship), resultsDate: results ? new Date(results) : null })
const row = (c: TrophyEntryRow['comp'], result: string | null, over: Partial<TrophyEntryRow> = {}): TrophyEntryRow =>
  ({ result, beerName: 'Fake Ale', updatedAt: new Date('2026-01-01'), memberName: 'Dana Fakebrewer', comp: c, ...over })

describe('clubYear', () => {
  it('uses Eastern time', () => {
    expect(clubYear(new Date('2027-01-01T03:00:00Z'))).toBe(2026) // 10pm Dec 31 ET
    expect(clubYear(new Date('2027-01-01T06:00:00Z'))).toBe(2027)
  })
})

describe('buildTrophyCase', () => {
  const a = comp('a', '2026-03-01', '2026-03-20')
  const b = comp('b', '2026-09-01', '2026-10-01')
  const c = comp('c', '2026-11-01') // no results date -> shipping deadline orders it
  const old = comp('old', '2025-05-01', '2025-06-01')

  it('counts this year’s podium medals, golds, BOS and comps entered (any entry)', () => {
    const t = buildTrophyCase([
      row(a, 'gold'), row(a, 'silver'), row(a, null), row(b, 'bos'), row(b, 'bronze'), row(b, 'hm'),
      row(b, 'advanced'), row(c, null), row(old, 'gold'),
    ], NOW)
    expect(t).toMatchObject({ year: 2026, medals: 4, golds: 1, bestOfShow: 1, compsEntered: 3 })
  })
  it('falls back to last year when this year has no medals yet', () => {
    const jan = new Date('2027-01-10T15:00:00Z')
    const next = comp('n', '2027-02-01')
    expect(buildTrophyCase([row(next, null), row(b, 'gold')], jan)).toMatchObject({ year: 2026, medals: 1, compsEntered: 1 })
    expect(buildTrophyCase([row(next, null)], jan)).toMatchObject({ year: 2027, medals: 0, compsEntered: 1 })
  })
  const rows = [
    row(old, 'gold', { memberName: 'Kim Mockup', beerName: ' Old Fake ' }),
    row(c, 'bronze', { memberName: 'Avery Testbrewer Jr.' }),
    row(b, 'bos', { memberName: null }),
    row(b, 'hm'),
    row(a, 'gold', { memberName: '[Partner of Someone - UPDATE]' }),
  ]
  it('recent wins (public default): medals only, newest awards first, capped, comp titles, NO names', () => {
    expect(PUBLIC_SHOW_BREWER_NAMES).toBe(false)
    const t = buildTrophyCase(rows, NOW)
    expect(t.recentWins).toEqual([
      { result: 'bronze', beerName: 'Fake Ale', compTitle: 'Fake Open c 2026' },
      { result: 'bos', beerName: 'Fake Ale', compTitle: 'Fake Open b 2026' },
      { result: 'gold', beerName: 'Fake Ale', compTitle: 'Fake Open a 2026' },
      { result: 'gold', beerName: 'Old Fake', compTitle: 'Fake Open old 2025' },
    ])
    expect(JSON.stringify(t)).not.toMatch(/Kim|Avery|Mockup|Testbrewer|Partner/)
    const many = Array.from({ length: 10 }, (_, i) => row(comp(`m${i}`, '2026-06-01'), 'silver'))
    expect(buildTrophyCase(many, NOW).recentWins).toHaveLength(RECENT_WINS)
  })
  it('recent wins with names enabled: "First L." and safe fallbacks', () => {
    expect(buildTrophyCase(rows, NOW, { showBrewerNames: true }).recentWins.map((w) => w.brewer))
      .toEqual(['Avery T.', 'A Brusader', 'A Brusader', 'Kim M.'])
  })
  it('handles no data', () => {
    expect(buildTrophyCase([], NOW)).toEqual({ year: 2026, medals: 0, golds: 0, bestOfShow: 0, compsEntered: 0, recentWins: [] })
  })
})

describe('getTrophyCase', () => {
  const entries = [
    { memberId: 'm1', result: 'gold', beerName: 'Fake Lager', updatedAt: NOW, competition: comp('a', '2026-03-01', '2026-03-20') },
    { memberId: 'm2', result: null, beerName: 'Fake IPA', updatedAt: NOW, competition: comp('a', '2026-03-01', '2026-03-20') },
  ]
  const mkDb = () => {
    const memberFind = vi.fn(async (args: any) => { void args; return [{ id: 'm1', name: 'Dana Fakebrewer' }] })
    const entryFind = vi.fn(async (args: any) => { void args; return entries })
    return { memberFind, entryFind, db: { compEntry: { findMany: entryFind }, member: { findMany: memberFind } } as any }
  }
  it('reads entries since last year and never reads member names by default', async () => {
    const { db, entryFind, memberFind } = mkDb()
    const t = await getTrophyCase({ db, now: NOW })
    expect(t).toMatchObject({ year: 2026, medals: 1, golds: 1, compsEntered: 1 })
    expect(t?.recentWins[0]).toEqual({ result: 'gold', beerName: 'Fake Lager', compTitle: 'Fake Open a 2026' })
    expect(entryFind.mock.calls[0][0].where.competition.shippingDeadline.gte).toEqual(new Date(Date.UTC(2025, 0, 1)))
    expect(memberFind).not.toHaveBeenCalled()
  })
  it('with names enabled, looks up only medal winners', async () => {
    const { db, memberFind } = mkDb()
    const t = await getTrophyCase({ db, now: NOW, showBrewerNames: true })
    expect(t?.recentWins[0].brewer).toBe('Dana F.')
    expect(memberFind.mock.calls[0][0].where.id.in).toEqual(['m1'])
  })
  it('returns null when the DB throws or hangs', async () => {
    const boom = { compEntry: { findMany: async () => { throw new Error('db down') } }, member: { findMany: async () => [] } } as any
    expect(await getTrophyCase({ db: boom, now: NOW })).toBeNull()
    const hang = { compEntry: { findMany: () => new Promise(() => {}) }, member: { findMany: async () => [] } } as any
    expect(await getTrophyCase({ db: hang, now: NOW, timeoutMs: 20 })).toBeNull()
  })
})

describe('trophyHeadline', () => {
  it('reads naturally, BOS only when present', () => {
    expect(trophyHeadline({ medals: 34, bestOfShow: 3, year: 2026 })).toBe('34 medals in 2026 · 3 Best of Show')
    expect(trophyHeadline({ medals: 1, bestOfShow: 0, year: 2026 })).toBe('1 medal in 2026')
  })
})
