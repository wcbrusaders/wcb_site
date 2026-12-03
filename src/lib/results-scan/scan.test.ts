/* eslint-disable @typescript-eslint/no-explicit-any -- loose test doubles */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readResults, scanCompetition, runResultsScan, awardsDateOf, inScanWindow, stripQuery, siteBase, bcoemExportUrls } from './scan'
import type { FetchedPage } from './fetch'
import { fakeDb } from './__fixtures__/fake-db'

vi.mock('@/lib/db', () => ({ prisma: {} }))

const dir = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__')
const fx = (n: string) => readFileSync(join(dir, n), 'utf8')
const NOW = new Date('2026-12-03T15:00:00Z')
const BASE = 'https://brewingcompetitions.com/fakeopen/'
const EXP = bcoemExportUrls(BASE)

const ok = (body: string, url = ''): FetchedPage => ({ ok: true, status: 200, contentType: 'text/html', url, body })
const fail = (error: string, status?: number): FetchedPage => ({ ok: false, url: '', error, status })
function pages(map: Record<string, FetchedPage>) {
  return vi.fn(async (u: string) => map[u] ?? fail('http_404', 404))
}

describe('url helpers', () => {
  it('strips the query (PayPal PayerID) and finds the site base', () => {
    expect(stripQuery('https://x.org/comp/?PayerID=ABC123#top')).toBe('https://x.org/comp/')
    expect(siteBase('https://x.org/comp/index.php?section=winners')).toBe('https://x.org/comp/')
    expect(siteBase('https://x.org/comp')).toBe('https://x.org/comp/')
    expect(EXP.winners).toBe(`${BASE}includes/output.inc.php?section=export-results&go=judging_scores&action=default&filter=default&view=html`)
  })
})

describe('awards window', () => {
  it('uses resultsDate, else shipping deadline + 14 days', () => {
    expect(awardsDateOf({ resultsDate: '2026-11-01T00:00:00Z', shippingDeadline: '2026-10-01T00:00:00Z' }).toISOString()).toBe('2026-11-01T00:00:00.000Z')
    expect(awardsDateOf({ resultsDate: null, shippingDeadline: new Date('2026-10-01T00:00:00Z') }).toISOString()).toBe('2026-10-15T00:00:00.000Z')
  })
  it('eligible after the awards day, until ~60 days', () => {
    expect(inScanWindow({ resultsDate: new Date('2026-12-03T00:00:00Z'), shippingDeadline: new Date('2026-11-01') }, NOW)).toBe(false) // awards today
    expect(inScanWindow({ resultsDate: new Date('2026-12-01T00:00:00Z'), shippingDeadline: new Date('2026-11-01') }, NOW)).toBe(true)
    expect(inScanWindow({ resultsDate: new Date('2026-09-01T00:00:00Z'), shippingDeadline: new Date('2026-08-01') }, NOW)).toBe(false) // too old
    expect(inScanWindow({ resultsDate: new Date('2026-12-20T00:00:00Z'), shippingDeadline: new Date('2026-11-01') }, NOW)).toBe(false) // future
  })
})

describe('readResults', () => {
  it('prefers the BCOE&M export (+ BOS export)', async () => {
    const f = pages({ [EXP.winners]: ok(fx('bcoem-export.html')), [EXP.bos]: ok(fx('bcoem-export-bos.html')) })
    const r = await readResults({ homepageUrl: `${BASE}?PayerID=XYZ`, resultsUrl: null }, { fetchPage: f })
    expect(r.readable).toBe(true)
    if (r.readable) { expect(r.rows).toHaveLength(19); expect(r.url).toBe(BASE) }
    expect(f).not.toHaveBeenCalledWith(`${BASE}?PayerID=XYZ`)
  })
  it('falls back to the homepage tables when the export has none', async () => {
    const f = pages({ [EXP.winners]: ok('<html>nothing</html>'), [BASE]: ok(fx('bcoem-homepage.html')) })
    const r = await readResults({ homepageUrl: BASE, resultsUrl: null }, { fetchPage: f })
    expect(r.readable && r.rows.length).toBe(16)
  })
  it('uses the board override URL as-is', async () => {
    const custom = 'https://club.example/results?year=2026'
    const f = pages({ [custom]: ok('<table><tr><th>Place</th><th>Brewer</th><th>Club</th></tr><tr><td>1st</td><td>A B</td><td>WCB</td></tr></table>') })
    const r = await readResults({ homepageUrl: BASE, resultsUrl: custom }, { fetchPage: f })
    expect(r).toMatchObject({ readable: true, url: custom })
  })
  it.each([
    ['login page', ok('<form><input type="password"></form>'), 'login'],
    ['403', fail('http_403', 403), 'login'],
    ['pdf', fail('pdf'), 'pdf'],
    ['no table', ok('<h1>Results coming soon</h1>'), 'no_table'],
    ['network error', fail('timeout'), 'fetch_error'],
    ['blocked host', fail('blocked_host'), 'fetch_error'],
  ])('unreadable: %s → %s', async (_n, page, reason) => {
    const r = await readResults({ homepageUrl: BASE, resultsUrl: null }, { fetchPage: pages({ [BASE]: page }) })
    expect(r).toMatchObject({ readable: false, reason })
  })
})

function seed() {
  return fakeDb({
    competitions: [{ id: 'c1', name: 'Fake Open', homepageUrl: BASE, resultsUrl: null, resultsDate: new Date('2026-11-29T00:00:00Z'), shippingDeadline: new Date('2026-11-01T00:00:00Z') }],
    members: [
      { id: 'dana', name: 'Dana Fakebrewer' }, { id: 'mtorr', name: 'Michael Torrance' }, { id: 'mtan', name: 'Mike Tanaka' },
    ],
    entries: [
      { id: 'e1', competitionId: 'c1', memberId: 'dana', beerName: 'Fake Kanpai', style: '2A International Pale Lager', result: null },
    ],
  })
}

const REG = 'https://reggiebeer.com/ReggieWeb.php?Web=1000989'
const REG_PAGE = `<script>var aaReggieMedals=[ // Regular Medals
 ["2","0","1","Alex Fakename","IPA","21A: American IPA","Hop Bomb","Wake County Brusaders (Raleigh, NC)","","1","","9","38"]
];</script>`
describe('readResults · Reggie', () => {
  it('a stored Reggie entry link reads the public results page (query kept, no BCOE&M probing)', async () => {
    const f = pages({ [REG]: ok(REG_PAGE) })
    const r = await readResults({ homepageUrl: 'https://reggiebeer.com/ReggieEntry.php?CompetitionID=BVBWFN1000989', resultsUrl: null }, { fetchPage: f })
    expect(r).toMatchObject({ readable: true, url: REG })
    expect(r.readable && r.rows.map((x) => [x.place, x.club])).toEqual([['2', 'Wake County Brusaders (Raleigh, NC)']])
    expect(f.mock.calls.map(([u]) => u)).toEqual([REG])
  })
  it('a comp website that links to Reggie is followed to the Reggie results page', async () => {
    const site = 'https://club.example.org/cup/'
    const f = pages({ [site]: ok('<a href="https://reggiebeer.com/ReggieEntry.php?CompetitionID=XVFVZT1000989">Enter</a>'), [REG]: ok(REG_PAGE) })
    const r = await readResults({ homepageUrl: site, resultsUrl: null }, { fetchPage: f })
    expect(r).toMatchObject({ readable: true, url: REG })
  })
  it('a Reggie page with no medal data is unreadable', async () => {
    const r = await readResults({ homepageUrl: REG, resultsUrl: null }, { fetchPage: pages({ [REG]: ok('<html>please log in</html>') }) })
    expect(r).toMatchObject({ readable: false })
  })
})

describe('scanCompetition', () => {
  const fetchPage = pages({ [EXP.winners]: ok(fx('bcoem-export.html')), [EXP.bos]: ok(fx('bcoem-export-bos.html')) })

  it('stores club findings, auto-matches, and NEVER writes CompEntry.result', async () => {
    const db = seed()
    const r = await scanCompetition('c1', { db, now: NOW, fetchPage })
    expect(r).toMatchObject({ status: 'found', medals: 4, created: 4 })
    const fs = db.resultFinding.rows
    const dana = fs.filter((f: any) => f.brewerName === 'Dana Fakebrewer')
    expect(dana.map((f: any) => [f.place, f.result, f.status, f.matchedMemberId, f.matchedEntryId]).sort()).toEqual([
      ['1st', 'gold', 'suggested', 'dana', 'e1'],
      ['BOS 1st', 'bos', 'suggested', 'dana', 'e1'],
    ])
    expect(fs.find((f: any) => f.brewerName === 'Mike T.')).toMatchObject({ status: 'unresolved', matchedMemberId: null })
    expect(fs.find((f: any) => f.brewerName === 'Pat Q.')).toMatchObject({ status: 'unresolved', clubText: 'wake county brusaders' })
    expect(db.compEntry.rows[0].result).toBeNull()
    expect(db.competition.rows[0]).toMatchObject({ resultsCheckStatus: 'found', resultsCheckReason: null, resultsCheckedAt: NOW })
  })

  it('is idempotent on re-scan and keeps resolved statuses', async () => {
    const db = seed()
    await scanCompetition('c1', { db, now: NOW, fetchPage })
    db.resultFinding.rows[0].status = 'dismissed'
    const r = await scanCompetition('c1', { db, now: NOW, fetchPage })
    expect(r?.created).toBe(0)
    expect(db.resultFinding.rows).toHaveLength(4)
    expect(db.resultFinding.rows[0].status).toBe('dismissed')
  })

  it('auto-confirms when the entry already has that (or a better) result', async () => {
    const db = seed()
    db.compEntry.rows[0].result = 'bos'
    await scanCompetition('c1', { db, now: NOW, fetchPage })
    const dana = db.resultFinding.rows.filter((f: any) => f.matchedMemberId === 'dana')
    expect(dana.every((f: any) => f.status === 'confirmed')).toBe(true)
  })

  it('marks an unreadable comp manual with a reason', async () => {
    const db = seed()
    const r = await scanCompetition('c1', { db, now: NOW, fetchPage: pages({ [BASE]: ok('<input type=password>') }) })
    expect(r).toMatchObject({ status: 'manual', reason: 'login' })
    expect(db.competition.rows[0]).toMatchObject({ resultsCheckStatus: 'manual', resultsCheckReason: 'login' })
    expect(db.resultFinding.rows).toHaveLength(0)
  })

  it('readable page with no club rows → none', async () => {
    const db = seed()
    const html = fx('bcoem-export.html').replace(/[Ww]ake (County|Co\.) Brusaders?|wake county brusaders/g, 'Other Club')
    const r = await scanCompetition('c1', { db, now: NOW, fetchPage: pages({ [EXP.winners]: ok(html) }) })
    expect(r).toMatchObject({ status: 'none', medals: 0 })
  })

  it('unknown comp → null', async () => {
    expect(await scanCompetition('nope', { db: seed(), now: NOW, fetchPage })).toBeNull()
  })
})

describe('runResultsScan', () => {
  it('scans only comps inside the awards window', async () => {
    const db = seed()
    db.competition.rows.push(
      { id: 'future', name: 'F', homepageUrl: 'https://f.example/', resultsUrl: null, resultsDate: new Date('2026-12-20T00:00:00Z'), shippingDeadline: new Date('2026-12-01') },
      { id: 'old', name: 'O', homepageUrl: 'https://o.example/', resultsUrl: null, resultsDate: new Date('2026-08-01T00:00:00Z'), shippingDeadline: new Date('2026-07-01') },
    )
    const fetchPage = pages({ [EXP.winners]: ok(fx('bcoem-export.html')) })
    const r = await runResultsScan({ db, now: NOW, fetchPage })
    expect(r).toMatchObject({ eligible: 1, checked: 1, found: 1, manual: 0, errors: 0 })
    expect(fetchPage.mock.calls.every(([u]) => u.startsWith(BASE))).toBe(true)
  })
})
