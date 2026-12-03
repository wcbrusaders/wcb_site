import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  parseCsv, rankByPoints, clubStanding, individualStandings, getShaStandings, shaCsvUrl,
  SHA_TABS, SHA_REVALIDATE_S, SHA_HTMLVIEW_URL, rankLabel, shaTitle, shaClubLine, parseShaSeason, getShaSeason,
} from './sha-standings'

// Sanitized fixtures: same shape as the real SHA sheet tabs, all names fake.
const fx = (f: string) => readFileSync(join(__dirname, '__fixtures__', 'sha', f), 'utf8')
const CLUB = fx('club-score.csv')
const BEER = fx('beer-score.csv')
const MEAD = fx('mead-cider-score.csv')

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded commas/newlines, CRLF, BOM and blank lines', () => {
    const text = '﻿a,b,c\r\n"x, y","say ""hi""","multi\nline"\r\n\r\n1,,3\n'
    expect(parseCsv(text)).toEqual([['a', 'b', 'c'], ['x, y', 'say "hi"', 'multi\nline'], ['1', '', '3']])
  })
  it('keeps a final row without a trailing newline and a trailing empty cell', () => {
    expect(parseCsv('a,b\n1,')).toEqual([['a', 'b'], ['1', '']])
  })
  it('returns [] for empty input', () => {
    expect(parseCsv('')).toEqual([])
    expect(parseCsv('\n\n')).toEqual([])
  })
})

describe('rankByPoints', () => {
  it('uses competition ranking for ties (1,2,3,3)', () => {
    const r = rankByPoints([{ n: 'a', points: 5 }, { n: 'b', points: 9 }, { n: 'c', points: 5 }, { n: 'd', points: 7 }])
    expect(r.map((x) => [x.n, x.rank])).toEqual([['b', 1], ['d', 2], ['a', 3], ['c', 3]])
  })
  it('skips the next rank after a tie', () => {
    const r = rankByPoints([{ points: 9 }, { points: 9 }, { points: 4 }])
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3])
  })
})

describe('clubStanding', () => {
  it('finds the Brusaders, counts clubs and detects a tie', () => {
    expect(clubStanding(CLUB)).toEqual({ rank: 6, tied: true, points: 52, clubs: 10, leaderPoints: 289 })
  })
  it('ranks by points even when the sheet is unsorted', () => {
    const csv = 'Club Name,sum Points\nA(NC),5\nWake County Brusaders(NC),40\nB(VA),90\n'
    expect(clubStanding(csv)).toEqual({ rank: 2, tied: false, points: 40, clubs: 3, leaderPoints: 90 })
  })
  it('matches "brusader" case-insensitively', () => {
    expect(clubStanding('Club,Points\nholly springs BRUSADERS,3\n')?.rank).toBe(1)
  })
  it('returns null when our club is absent or the shape is wrong', () => {
    expect(clubStanding('Club Name,sum Points\nA(NC),5\n')).toBeNull()
    expect(clubStanding('Foo,Bar\nWake County Brusaders,5\n')).toBeNull()
    expect(clubStanding('')).toBeNull()
  })
})

describe('individualStandings', () => {
  it('beer: overall rank/points for our top members, ties shared, leader points', () => {
    const s = individualStandings(BEER)!
    expect(s.entrants).toBe(9)
    expect(s.leaderPoints).toBe(84)
    expect(s.members).toEqual([
      { firstName: 'Dana', lastName: 'Fakebrewer', rank: 4, tied: true, points: 10 },
      { firstName: "Frankie 'Hops'", lastName: 'Stubbs', rank: 4, tied: true, points: 10 },
      { firstName: 'Gale', lastName: 'Placeholder', rank: 7, tied: false, points: 5 },
    ])
  })
  it('mead/cider: "First Name"/"sum Points" header variant', () => {
    const s = individualStandings(MEAD)!
    expect(s).toMatchObject({ entrants: 4, leaderPoints: 21 })
    expect(s.members[0]).toEqual({ firstName: 'Kim', lastName: 'Mockup', rank: 2, tied: false, points: 17 })
    expect(s.members).toHaveLength(2)
  })
  it('respects the top-N limit and returns no members when none placed', () => {
    expect(individualStandings(BEER, 1)!.members).toHaveLength(1)
    expect(individualStandings('sum Points,First Name,Last Name,Club Name\n3,A,B,Other(NC)\n')!.members).toEqual([])
  })
  it('returns null on an unexpected shape', () => {
    expect(individualStandings('Club Name,sum Points\nX,1\n')).toBeNull()
  })
})

describe('getShaStandings', () => {
  const ok = (body: string) => new Response(body, { status: 200 })
  const byGid = (url: string) => Number(new URL(url).searchParams.get('gid'))
  const HTMLVIEW = '<!DOCTYPE html><html><head><title>SHA2026_Scores - Google Drive</title></head><body>…</body></html>'
  const sheet = (url: string) =>
    url === SHA_HTMLVIEW_URL ? HTMLVIEW
      : byGid(url) === SHA_TABS.clubScore ? CLUB : byGid(url) === SHA_TABS.beerScore ? BEER : MEAD

  it('fetches the three score tabs + the sheet title, all with a 6h revalidate + timeout', async () => {
    const fetch = vi.fn(async (url: string, init?: unknown) => { void init; return ok(sheet(url)) })
    const s = await getShaStandings({ fetch })
    expect(s?.club.rank).toBe(6)
    expect(s?.brewer?.members[0].points).toBe(10)
    expect(s?.meadCider?.members[0].rank).toBe(2)
    expect(s?.season).toBe(2026)
    expect(fetch).toHaveBeenCalledTimes(4)
    const urls = fetch.mock.calls.map((c) => c[0]).sort()
    expect(urls).toEqual([...[SHA_TABS.clubScore, SHA_TABS.beerScore, SHA_TABS.meadCiderScore].map(shaCsvUrl), SHA_HTMLVIEW_URL].sort())
    for (const call of fetch.mock.calls) {
      const init = call[1] as { next: { revalidate: number }; signal: AbortSignal }
      expect(init.next.revalidate).toBe(SHA_REVALIDATE_S)
      expect(init.signal).toBeInstanceOf(AbortSignal)
    }
  })
  it('still returns standings (season null) when the title fetch fails or is unparseable', async () => {
    const failTitle = async (url: string) => {
      if (url === SHA_HTMLVIEW_URL) throw new Error('down')
      return ok(sheet(url))
    }
    expect(await getShaStandings({ fetch: failTitle })).toMatchObject({ season: null, club: { rank: 6 } })
    const oddTitle = async (url: string) => ok(url === SHA_HTMLVIEW_URL ? '<title>Scores - Google Drive</title>' : sheet(url))
    expect((await getShaStandings({ fetch: oddTitle }))?.season).toBeNull()
  })
  it('is fail-soft: network error, HTTP error, HTML sign-in page, missing club -> null', async () => {
    expect(await getShaStandings({ fetch: async () => { throw new Error('down') } })).toBeNull()
    expect(await getShaStandings({ fetch: async () => new Response('nope', { status: 500 }) })).toBeNull()
    expect(await getShaStandings({ fetch: async () => ok('<!DOCTYPE html><html>Sign in</html>') })).toBeNull()
    expect(await getShaStandings({
      fetch: async (url: string) => ok(byGid(url) === SHA_TABS.clubScore ? 'Club Name,sum Points\nA,1\n' : BEER),
    })).toBeNull()
  })
})

describe('parseShaSeason / getShaSeason', () => {
  it('reads the year from the sheet title', () => {
    expect(parseShaSeason('<html><head><title>SHA2026_Scores - Google Drive</title></head></html>')).toBe(2026)
    expect(parseShaSeason('<TITLE lang="en">sha2027_scores - Google Drive</TITLE>')).toBe(2027)
  })
  it('only trusts the <title>, and rejects junk', () => {
    expect(parseShaSeason('<title>Google Drive</title><p>SHA2024_Scores</p>')).toBeNull()
    expect(parseShaSeason('<title>SHA1066_Scores</title>')).toBeNull()
    expect(parseShaSeason('')).toBeNull()
  })
  it('getShaSeason is fail-soft', async () => {
    expect(await getShaSeason({ fetch: async () => { throw new Error('down') } })).toBeNull()
    expect(await getShaSeason({ fetch: async () => new Response('x', { status: 404 }) })).toBeNull()
    expect(await getShaSeason({ fetch: async () => new Response('<title>SHA2026_Scores - Google Drive</title>') })).toBe(2026)
  })
})

describe('labels', () => {
  it('formats ranks and titles', () => {
    expect(rankLabel({ rank: 3, tied: false })).toBe('#3')
    expect(rankLabel({ rank: 6, tied: true })).toBe('T-6')
    expect(shaTitle(null)).toBe('SHA standings')
    expect(shaTitle(2026)).toBe('SHA 2026 standings')
    expect(shaClubLine({ rank: 3, tied: false, clubs: 22 })).toBe('SHA Club of the Year: #3 of 22')
  })
})
