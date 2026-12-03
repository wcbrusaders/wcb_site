/* eslint-disable @typescript-eslint/no-explicit-any -- loose test doubles */
import { describe, it, expect, vi } from 'vitest'
import {
  confirmFinding, rejectFinding, assignFinding, dismissFinding, setResultsUrl, listMyFindings,
  listManualNudges, provenanceFor, getResultsInbox,
} from './findings'
import { fakeDb } from './__fixtures__/fake-db'

vi.mock('@/lib/db', () => ({ prisma: {} }))

const NOW = new Date('2026-12-03T15:00:00Z')
const COMP = { id: 'c1', name: 'Fake Open', homepageUrl: 'https://x.example/', resultsUrl: null, resultsDate: new Date('2026-11-29T00:00:00Z'), shippingDeadline: new Date('2026-11-01T00:00:00Z'), resultsCheckStatus: 'found', resultsCheckReason: null, resultsCheckedAt: NOW }
const finding = (over: Record<string, unknown> = {}) => ({
  id: 'f1', competitionId: 'c1', place: '1st', result: 'gold', brewerName: 'Dana Fakebrewer', beerName: 'Fake Kanpai',
  style: '2A International Pale Lager', clubText: 'Wake County Brusaders', sourceUrl: 'https://x.example/',
  matchedMemberId: 'dana', matchedEntryId: 'e1', rejectedByMemberId: null, status: 'suggested', resolvedAt: null, resolvedBy: null, createdAt: NOW, ...over,
})
function seed(findings = [finding()], entries: any[] = [{ id: 'e1', competitionId: 'c1', memberId: 'dana', beerName: 'Fake Kanpai', style: '2A International Pale Lager', channel: 'club_ship', registered: true, result: null }]) {
  return fakeDb({
    competitions: [{ ...COMP }],
    members: [{ id: 'dana', name: 'Dana Fakebrewer' }, { id: 'kim', name: 'Kim Mockup' }, { id: 'board', name: 'Board Person' }],
    entries, findings,
  })
}

describe('confirmFinding (member)', () => {
  it('sets the matched entry result + confirms', async () => {
    const db = seed()
    expect(await confirmFinding('f1', 'dana', { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows[0].result).toBe('gold')
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'confirmed', resolvedBy: 'dana', resolvedAt: NOW, matchedEntryId: 'e1' })
  })
  it('creates the entry (registered) when not logged', async () => {
    const db = seed([finding({ matchedEntryId: null, beerName: 'Smoke Fake', style: '32A Smoked Beer' })], [])
    expect(await confirmFinding('f1', 'dana', { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows).toHaveLength(1)
    expect(db.compEntry.rows[0]).toMatchObject({ memberId: 'dana', competitionId: 'c1', beerName: 'Smoke Fake', style: '32A Smoked Beer', registered: true, channel: 'self_ship', result: 'gold' })
    expect(db.resultFinding.rows[0].matchedEntryId).toBe(db.compEntry.rows[0].id)
  })
  it('never downgrades an existing better result', async () => {
    const db = seed()
    db.compEntry.rows[0].result = 'bos'
    expect(await confirmFinding('f1', 'dana', { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows[0].result).toBe('bos')
  })
  it('refuses another member, non-suggested rows, and a second tap', async () => {
    const db = seed()
    expect(await confirmFinding('f1', 'kim', { db, now: NOW })).toMatchObject({ ok: false, reason: 'forbidden' })
    expect(db.compEntry.rows[0].result).toBeNull()
    await confirmFinding('f1', 'dana', { db, now: NOW })
    expect(await confirmFinding('f1', 'dana', { db, now: NOW })).toMatchObject({ ok: false })
    expect(await confirmFinding('missing', 'dana', { db, now: NOW })).toMatchObject({ ok: false, reason: 'not_found' })
    expect(await confirmFinding('' as any, 'dana', { db, now: NOW })).toMatchObject({ ok: false, reason: 'validation' })
  })
  it('ignores a stale matchedEntryId that belongs to someone else', async () => {
    const db = seed([finding({ matchedEntryId: 'kims' })], [{ id: 'kims', competitionId: 'c1', memberId: 'kim', beerName: 'Fake Kanpai', style: 'x', channel: 'club_ship', registered: true, result: null }])
    await confirmFinding('f1', 'dana', { db, now: NOW })
    expect(db.compEntry.rows.find((e: any) => e.id === 'kims').result).toBeNull()
    expect(db.compEntry.rows.find((e: any) => e.memberId === 'dana').result).toBe('gold')
  })
})

describe('rejectFinding (member "Not mine")', () => {
  it('unmatches + sends to the board, remembering who said no', async () => {
    const db = seed()
    expect(await rejectFinding('f1', 'dana', { db })).toEqual({ ok: true })
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'unresolved', matchedMemberId: null, matchedEntryId: null, rejectedByMemberId: 'dana' })
  })
  it('only the matched member can', async () => {
    const db = seed()
    expect(await rejectFinding('f1', 'kim', { db })).toMatchObject({ ok: false })
    expect(db.resultFinding.rows[0].status).toBe('suggested')
  })
})

describe('board inbox', () => {
  it('assign records it on the member (matching their entry) + confirms', async () => {
    const db = seed([finding({ status: 'unresolved', matchedMemberId: null, matchedEntryId: null })])
    expect(await assignFinding('f1', 'dana', { memberId: 'board' }, { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows[0].result).toBe('gold')
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'confirmed', matchedMemberId: 'dana', matchedEntryId: 'e1', resolvedBy: 'board' })
  })
  it('assign creates an entry for a member with none', async () => {
    const db = seed([finding({ status: 'unresolved', matchedMemberId: null, matchedEntryId: null })])
    await assignFinding('f1', 'kim', { memberId: 'board' }, { db, now: NOW })
    const kims = db.compEntry.rows.filter((e: any) => e.memberId === 'kim')
    expect(kims).toHaveLength(1)
    expect(kims[0]).toMatchObject({ result: 'gold', registered: true })
    expect(db.compEntry.rows.find((e: any) => e.id === 'e1').result).toBeNull()
  })
  it('assign refuses unknown member / already-confirmed finding', async () => {
    const db = seed([finding({ status: 'unresolved', matchedMemberId: null })])
    expect(await assignFinding('f1', 'ghost', { memberId: 'board' }, { db, now: NOW })).toMatchObject({ ok: false, reason: 'not_found' })
    const db2 = seed([finding({ status: 'confirmed' })])
    expect(await assignFinding('f1', 'dana', { memberId: 'board' }, { db: db2, now: NOW })).toMatchObject({ ok: false, reason: 'validation' })
  })
  it('dismiss', async () => {
    const db = seed([finding({ status: 'unresolved', matchedMemberId: null })])
    expect(await dismissFinding('f1', { memberId: 'board' }, { db, now: NOW })).toEqual({ ok: true })
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'dismissed', resolvedBy: 'board' })
  })
  it('board can confirm a SUGGESTED finding for its matched member (keeps the matched entry)', async () => {
    const db = seed()
    expect(await assignFinding('f1', 'dana', { memberId: 'board' }, { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows.find((e: any) => e.id === 'e1').result).toBe('gold')
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'confirmed', matchedMemberId: 'dana', matchedEntryId: 'e1', resolvedBy: 'board' })
  })
  it('board can REASSIGN a suggested finding to someone else (not the auto-matched entry)', async () => {
    const db = seed()
    expect(await assignFinding('f1', 'kim', { memberId: 'board' }, { db, now: NOW })).toEqual({ ok: true })
    expect(db.compEntry.rows.find((e: any) => e.id === 'e1').result).toBeNull()
    expect(db.compEntry.rows.filter((e: any) => e.memberId === 'kim')[0]).toMatchObject({ result: 'gold' })
    expect(db.resultFinding.rows[0]).toMatchObject({ status: 'confirmed', matchedMemberId: 'kim' })
  })
  it('board can dismiss a suggested finding; confirmed ones are final', async () => {
    const db = seed()
    expect(await dismissFinding('f1', { memberId: 'board' }, { db, now: NOW })).toEqual({ ok: true })
    const db2 = seed([finding({ status: 'confirmed' })])
    expect(await assignFinding('f1', 'kim', { memberId: 'board' }, { db: db2, now: NOW })).toMatchObject({ ok: false })
    expect(await dismissFinding('f1', { memberId: 'board' }, { db: db2, now: NOW })).toMatchObject({ ok: false })
  })
  it('inbox lists findings awaiting a member, preselecting the matched member', async () => {
    const db = seed([finding(), finding({ id: 'f2', place: '2nd', status: 'unresolved', matchedMemberId: null, brewerName: 'Kim M.' })])
    const inbox = await getResultsInbox({ db, now: NOW })
    expect(inbox.awaiting.map((f) => [f.id, f.bestGuessId])).toEqual([['f1', 'dana']])
    expect(inbox.unresolved.map((f) => f.id)).toEqual(['f2'])
  })
  it('inbox: best guess excludes whoever said "Not mine"; dates are strings', async () => {
    const db = seed([finding({ status: 'unresolved', matchedMemberId: null, rejectedByMemberId: 'dana' }), finding({ id: 'f2', place: '2nd', status: 'unresolved', matchedMemberId: null, brewerName: 'Kim M.' })])
    const inbox = await getResultsInbox({ db, now: NOW })
    expect(inbox.unresolved.find((f) => f.id === 'f1')?.bestGuessId).toBeNull()
    expect(inbox.unresolved.find((f) => f.id === 'f2')?.bestGuessId).toBe('kim')
    expect(inbox.checks[0]).toMatchObject({ compId: 'c1', state: 'found', compTitle: 'Fake Open 2026' })
    expect(typeof inbox.checks[0].awardsDate).toBe('string')
  })
})

describe('setResultsUrl', () => {
  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'ftp://x.example/', 'not a url'])('rejects %s', async (u) => {
    const scan = vi.fn()
    expect(await setResultsUrl('c1', u, { db: seed(), scan })).toMatchObject({ ok: false, reason: 'validation' })
    expect(scan).not.toHaveBeenCalled()
  })
  it('saves an https URL then re-checks immediately', async () => {
    const db = seed()
    const scan = vi.fn(async () => ({ compId: 'c1', status: 'found' as const, reason: null, medals: 4, created: 4 }))
    const r = await setResultsUrl('c1', ' https://club.example/results ', { db, scan })
    expect(r).toMatchObject({ ok: true, summary: { medals: 4 } })
    expect(db.competition.rows[0].resultsUrl).toBe('https://club.example/results')
    expect(scan).toHaveBeenCalledWith('c1', expect.anything())
  })
  it('blank clears the override', async () => {
    const db = seed()
    db.competition.rows[0].resultsUrl = 'https://old.example/'
    await setResultsUrl('c1', '', { db, scan: vi.fn(async () => ({ compId: 'c1', status: 'none' as const, reason: null, medals: 0, created: 0 })) })
    expect(db.competition.rows[0].resultsUrl).toBeNull()
  })
})

describe('reads', () => {
  it('listMyFindings: only my suggested ones, with compTitle', async () => {
    const db = seed([finding(), finding({ id: 'f2', matchedMemberId: 'kim' }), finding({ id: 'f3', status: 'confirmed' })])
    const mine = await listMyFindings('dana', { db })
    expect(mine).toEqual([{ id: 'f1', result: 'gold', beerName: 'Fake Kanpai', style: '2A International Pale Lager', compId: 'c1', compTitle: 'Fake Open 2026', matchesEntry: true }])
  })
  it('listManualNudges: manual comps in window', async () => {
    const db = seed()
    db.competition.rows[0].resultsCheckStatus = 'manual'
    expect(await listManualNudges('dana', { db, now: NOW })).toEqual([{ compId: 'c1', compTitle: 'Fake Open 2026' }])
    expect(await listManualNudges('dana', { db, now: new Date('2027-06-01') })).toEqual([])
  })
  it('provenanceFor: confirmed findings only', async () => {
    const db = seed([finding({ status: 'confirmed' }), finding({ id: 'f2', matchedEntryId: 'e9' })])
    expect(await provenanceFor(['e1', 'e9'], { db })).toEqual({ e1: 'https://x.example/' })
  })
})
