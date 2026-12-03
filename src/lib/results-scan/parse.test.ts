import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseResultsHtml, clubFindings, isClubText, placeToResult, classifyUnreadable, cellText, decodeEntities, storedPlace,
} from './parse'

// Fixtures are real BCOE&M page STRUCTURE with every brewer + beer name replaced by fakes.
const dir = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__')
const fx = (n: string) => readFileSync(join(dir, n), 'utf8')

describe('parseResultsHtml — BCOE&M export', () => {
  const { resultTables, rows } = parseResultsHtml(fx('bcoem-export.html'))
  it('reads every winners table and row', () => {
    expect(resultTables).toBe(4)
    expect(rows).toHaveLength(13)
    expect(rows.every((r) => !r.bos)).toBe(true)
  })
  it('maps columns Place | Brewer | Entry Name | Style | Club', () => {
    expect(rows[0]).toEqual({ place: '1st', brewer: 'Dana Fakebrewer', beerName: 'Fake Kanpai', style: 'International Pale Lager', club: 'Wake County Brusaders', bos: false })
  })
  it('keeps HM rows and decodes entities', () => {
    expect(rows.find((r) => r.place === 'HM')?.club).toContain('Three Rivers')
  })
  it('filters to club rows with spelling variants', () => {
    const club = clubFindings(rows)
    expect(club.map((c) => [c.brewer, c.result])).toEqual([
      ['Dana Fakebrewer', 'gold'], ['Mike T.', 'bronze'], ['Pat Q.', 'silver'],
    ])
  })
})

describe('parseResultsHtml — BCOE&M BOS export', () => {
  const { rows } = parseResultsHtml(fx('bcoem-export-bos.html'), { bos: true })
  it('marks rows BOS; only the BOS winner maps to bos', () => {
    expect(rows).toHaveLength(6)
    expect(rows.every((r) => r.bos)).toBe(true)
    const club = clubFindings(rows)
    expect(club).toHaveLength(1)
    expect(club[0]).toMatchObject({ brewer: 'Dana Fakebrewer', result: 'bos' })
    expect(storedPlace(club[0])).toBe('BOS 1st')
  })
})

describe('parseResultsHtml — BCOE&M homepage', () => {
  const { resultTables, rows } = parseResultsHtml(fx('bcoem-homepage.html'))
  it('reads BOS + category tables, detecting BOS from the heading', () => {
    expect(resultTables).toBe(5)
    expect(rows).toHaveLength(16)
    expect(rows.filter((r) => r.bos)).toHaveLength(6)
  })
  it('strips trophy icons from place and MHP badges from brewer', () => {
    expect(rows[0].place).toBe('1st')
    expect(rows.some((r) => r.brewer.includes('MHP'))).toBe(false)
    expect(rows.find((r) => r.brewer === 'Morgan Testcase')).toBeTruthy()
  })
  it('decodes double-escaped entities', () => {
    expect(rows.find((r) => r.brewer === 'Morgan Testcase')?.club).toBe('Madison Homebrewers & Tasters')
  })
  it('finds the club rows: BOS winner + WCB token + singular spelling', () => {
    const club = clubFindings(rows)
    expect(club.map((c) => [c.brewer, c.result, c.style])).toEqual([
      ['Dana Fakebrewer', 'bos', '2A: International Pale Lager'],
      ['Mike T.', 'silver', '2A: International Pale Lager'],
      ['Sam Example', 'silver', '3B: Czech Premium Pale Lager'],
    ])
  })
})

describe('parseResultsHtml — other shapes', () => {
  it('ignores tables without a Club column (resultTables = 0)', () => {
    const html = '<table><tr><th>Place</th><th>Brewer</th><th>Beer</th></tr><tr><td>1st</td><td>A B</td><td>X</td></tr></table>'
    expect(parseResultsHtml(html)).toEqual({ resultTables: 0, rows: [] })
  })
  it('reads a non-BCOE&M table with a different column order and <td> headers', () => {
    const html = `<h2>Winners</h2><table><tr><td>Club</td><td>Brewer(s)</td><td>Style</td><td>Place</td></tr>
      <tr><td>WCB</td><td>Lee Fake &amp; Kim Fake</td><td>Saison</td><td>2nd</td></tr></table>`
    const { resultTables, rows } = parseResultsHtml(html)
    expect(resultTables).toBe(1)
    expect(rows[0]).toMatchObject({ place: '2nd', brewer: 'Lee Fake & Kim Fake', club: 'WCB', style: 'Saison', beerName: '' })
  })
  it('skips layout tables + scripts and empty brewer rows', () => {
    const html = '<script>var t="<table><tr><th>Place</th><th>Brewer</th><th>Club</th></tr></table>"</script><table><tr><td>nav</td></tr></table>' +
      '<table><tr><th>Place</th><th>Brewer</th><th>Club</th></tr><tr><td>1st</td><td></td><td>WCB</td></tr></table>'
    expect(parseResultsHtml(html)).toEqual({ resultTables: 1, rows: [] })
  })
  it('de-duplicates identical club rows', () => {
    const r = { place: '1st', brewer: 'A B', beerName: 'X', style: 'Y', club: 'WCB', bos: false }
    expect(clubFindings([r, { ...r }])).toHaveLength(1)
  })
})

describe('isClubText', () => {
  it.each([
    ['Wake County Brusaders', true], ['Wake County Brusader', true], ['Wake Co. Brusaders', true],
    ['wake county brusaders', true], ['WCB', true], ['wcb', true], ['WCB / Bull City', true], ['Brusaders', true],
    ['WCBrew Club', false], ['Wake County Homebrewers', false], ['', false], ['Crusaders', false],
  ])('%s → %s', (club, want) => expect(isClubText(club)).toBe(want))
})

describe('placeToResult', () => {
  it.each([
    ['1st', 'gold'], ['1', 'gold'], ['First', 'gold'], ['Gold', 'gold'], ['2nd', 'silver'], ['3rd', 'bronze'],
    ['HM', 'hm'], ['Hon. Mention', 'hm'], ['Honorable Mention', 'hm'], ['BOS', 'bos'], ['Best of Show', 'bos'],
    ['4th', null], ['Advanced', null], ['', null],
  ])('%s → %s', (p, want) => expect(placeToResult(p)).toBe(want))
  it('BOS tables: winner → bos, runners-up → null', () => {
    expect(placeToResult('1st', true)).toBe('bos')
    expect(placeToResult('2nd', true)).toBeNull()
    expect(placeToResult('3rd', true)).toBeNull()
  })
})

describe('classifyUnreadable', () => {
  it('pdf: content type, magic bytes, .pdf url, results pdf link', () => {
    expect(classifyUnreadable({ contentType: 'application/pdf' })).toBe('pdf')
    expect(classifyUnreadable({ body: '%PDF-1.7 ...' })).toBe('pdf')
    expect(classifyUnreadable({ url: 'https://x.org/2026-results.pdf' })).toBe('pdf')
    expect(classifyUnreadable({ body: '<p>See the <a href="/files/Winners2026.pdf">winners list</a></p>' })).toBe('pdf')
  })
  it('login: 401/403 or a password field', () => {
    expect(classifyUnreadable({ status: 403 })).toBe('login')
    expect(classifyUnreadable({ body: '<form><input name="u"><input type="password" name="p"></form>' })).toBe('login')
  })
  it('no_table otherwise (incl. an unrelated pdf link)', () => {
    expect(classifyUnreadable({ body: '<h1>Coming soon</h1><a href="/rules.pdf">Rules</a>' })).toBe('no_table')
  })
})

describe('text helpers', () => {
  it('cellText drops tags, badges and collapses space', () => {
    expect(cellText('<span class="fa"></span> 1st')).toBe('1st')
    expect(cellText('A B <span class="badge" title="x">MHP</span>')).toBe('A B')
  })
  it('decodeEntities handles numeric + named + double escapes', () => {
    expect(decodeEntities('It&#8217;s &amp;amp; &excl;&#x21;')).toBe('It’s & !!')
  })
})
