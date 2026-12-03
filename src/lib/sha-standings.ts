// SHA (Southeastern Homebrewers Association) circuit standings for the Brusaders:
// Club of the Year, Brewer of the Year (beer) and Mead/Cider Maker of the Year.
//
// Source: the SHA's public scores Google Sheet, read tab-by-tab as CSV. Tabs used:
//   Club Score        "Club Name,sum Points"                                  (one row per club, totals)
//   Beer Score        "sum PointMax,FirstName,LastName,Club Name,<comp>…"      (one row per brewer)
//   Mead Cider Score  "sum Points,First Name,Last Name,Club Name,<comp>…"     (one row per maker)
// Header names drift between tabs, so columns are found by pattern, not position.
//
// SEASON: derived from the sheet's own title ("SHA2026_Scores"), read from the htmlview
// page's <title> and cached like the CSVs. The "SHA2024_Scores" caption on SHA's website is
// a stale embed label — don't trust it. If the title can't be parsed, the UI shows
// "SHA standings" with no year (the standings themselves still render).
//
// NEW SEASON / NEW SHEET: the sheet id lives in SHA_SHEET_ID below (tab gids in SHA_TABS).
// If SHA starts a fresh sheet for a new year, update both here.
//
// Fail-soft: getShaStandings() returns null on ANY error (network, timeout, unexpected
// shape). Server-only (fetch with Next's data cache).

export const SHA_SHEET_ID = '1UEjijJOF_tCgLmx6ptTC59Q5aEp3rk3_2ppuQtxpYpo'
export const SHA_TABS = {
  clubScore: 168175937,
  beerScore: 2043513217,
  meadCiderScore: 2076027173,
  clubTally: 0,
  beerTally: 1738897905,
  meadCiderTally: 456565356,
  entrants: 1049147432,
  clubLookup: 1504254913,
} as const
export const SHA_STANDINGS_URL = 'https://www.southeasternhomebrewersassociation.com/circuit-standings'
export const SHA_REVALIDATE_S = 21_600 // 6h
const FETCH_TIMEOUT_MS = 6_000
const OUR_CLUB = /brusader/i
const TOP_MEMBERS = 3

export const shaCsvUrl = (gid: number) =>
  `https://docs.google.com/spreadsheets/d/${SHA_SHEET_ID}/export?format=csv&gid=${gid}`
/** Public HTML view of the sheet; its <title> is "SHA2026_Scores - Google Drive". */
export const SHA_HTMLVIEW_URL = `https://docs.google.com/spreadsheets/d/${SHA_SHEET_ID}/htmlview`

// ── CSV ─────────────────────────────────────────────────────────────────────────

/** RFC 4180-ish CSV → rows of cells. Handles quotes, "" escapes, embedded commas/newlines, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  // Drop fully blank lines (trailing newline, spacer rows).
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** Index of the first header matching `re`, else -1. */
const col = (header: string[], re: RegExp) => header.findIndex((h) => re.test(h.trim()))
const num = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/[,\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

// ── ranking ─────────────────────────────────────────────────────────────────────

/** Standard competition ranking ("1224"): ties share a rank, the next rank skips. Highest points first. */
export function rankByPoints<T extends { points: number }>(items: T[]): (T & { rank: number })[] {
  const sorted = [...items].sort((a, b) => b.points - a.points)
  let rank = 0
  return sorted.map((it, i) => {
    if (i === 0 || it.points !== sorted[i - 1].points) rank = i + 1
    return { ...it, rank }
  })
}

// ── Club of the Year ────────────────────────────────────────────────────────────

export type ClubStanding = {
  rank: number
  /** True when another club has the same points (display "T-3"). */
  tied: boolean
  points: number
  clubs: number
  leaderPoints: number
}

/** From the Club Score tab. Null if the shape is unexpected or our club isn't listed. */
export function clubStanding(csv: string): ClubStanding | null {
  const [header, ...body] = parseCsv(csv)
  if (!header) return null
  const nameI = col(header, /^club/i)
  const ptsI = col(header, /point/i)
  if (nameI < 0 || ptsI < 0) return null
  const clubs = body
    .map((r) => ({ name: (r[nameI] ?? '').trim(), points: num(r[ptsI]) }))
    .filter((c) => c.name && Number.isFinite(c.points))
  if (clubs.length === 0) return null
  const ranked = rankByPoints(clubs)
  const us = ranked.find((c) => OUR_CLUB.test(c.name))
  if (!us) return null
  return {
    rank: us.rank,
    tied: ranked.filter((c) => c.rank === us.rank).length > 1,
    points: us.points,
    clubs: ranked.length,
    leaderPoints: ranked[0].points,
  }
}

// ── Brewer / Mead-Cider Maker of the Year ───────────────────────────────────────

export type PersonStanding = { firstName: string; lastName: string; rank: number; tied: boolean; points: number }
export type IndividualStandings = {
  /** Everyone on the board (all clubs). */
  entrants: number
  leaderPoints: number
  /** Our best members, best first (up to TOP_MEMBERS). Empty when none placed. */
  members: PersonStanding[]
}

/** From a Beer Score / Mead Cider Score tab. Null if the shape is unexpected. */
export function individualStandings(csv: string, top = TOP_MEMBERS): IndividualStandings | null {
  const [header, ...body] = parseCsv(csv)
  if (!header) return null
  const ptsI = col(header, /point/i)
  const firstI = col(header, /^first\s*name$/i)
  const lastI = col(header, /^last\s*name$/i)
  const clubI = col(header, /^club/i)
  if (ptsI < 0 || firstI < 0 || lastI < 0 || clubI < 0) return null
  const people = body
    .map((r) => ({
      firstName: (r[firstI] ?? '').trim(), lastName: (r[lastI] ?? '').trim(),
      club: (r[clubI] ?? '').trim(), points: num(r[ptsI]),
    }))
    .filter((p) => (p.firstName || p.lastName) && Number.isFinite(p.points))
  if (people.length === 0) return null
  const ranked = rankByPoints(people)
  const count = new Map<number, number>()
  for (const p of ranked) count.set(p.rank, (count.get(p.rank) ?? 0) + 1)
  return {
    entrants: ranked.length,
    leaderPoints: ranked[0].points,
    members: ranked
      .filter((p) => OUR_CLUB.test(p.club))
      .slice(0, top)
      .map((p) => ({ firstName: p.firstName, lastName: p.lastName, rank: p.rank, tied: (count.get(p.rank) ?? 0) > 1, points: p.points })),
  }
}

// ── fetch ───────────────────────────────────────────────────────────────────────

export type ShaStandings = {
  season: number | null
  club: ClubStanding
  brewer: IndividualStandings | null
  meadCider: IndividualStandings | null
}

type FetchFn = (url: string, init?: RequestInit & { next?: { revalidate?: number } }) => Promise<Response>

const fetchInit = (accept: string) => ({
  next: { revalidate: SHA_REVALIDATE_S },
  signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  headers: { accept },
})

async function fetchTab(gid: number, fetchFn: FetchFn): Promise<string> {
  const res = await fetchFn(shaCsvUrl(gid), fetchInit('text/csv'))
  if (!res.ok) throw new Error(`sha_http_${res.status}`)
  const text = await res.text()
  // A private/moved sheet answers 200 with an HTML sign-in page — never parse that.
  if (/^\s*</.test(text)) throw new Error('sha_not_csv')
  return text
}

/** Season from the sheet page's <title> ("SHA2026_Scores - Google Drive" → 2026), else null. */
export function parseShaSeason(html: string): number | null {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? ''
  const m = /SHA\s*(\d{4})_Scores/i.exec(title)
  if (!m) return null
  const year = Number(m[1])
  return year >= 2000 && year <= 2100 ? year : null
}

/** The sheet's season (cached 6h like the CSVs), or null on any failure. Never throws. */
export async function getShaSeason(deps: { fetch?: FetchFn } = {}): Promise<number | null> {
  const fetchFn = deps.fetch ?? (fetch as FetchFn)
  try {
    const res = await fetchFn(SHA_HTMLVIEW_URL, fetchInit('text/html'))
    return res.ok ? parseShaSeason(await res.text()) : null
  } catch {
    return null
  }
}

/** Club + individual standings, or null on any failure. Never throws. A missing season alone isn't a failure. */
export async function getShaStandings(deps: { fetch?: FetchFn } = {}): Promise<ShaStandings | null> {
  const fetchFn = deps.fetch ?? (fetch as FetchFn)
  try {
    const [clubCsv, beerCsv, meadCsv, season] = await Promise.all([
      fetchTab(SHA_TABS.clubScore, fetchFn),
      fetchTab(SHA_TABS.beerScore, fetchFn),
      fetchTab(SHA_TABS.meadCiderScore, fetchFn),
      getShaSeason({ fetch: fetchFn }),
    ])
    const club = clubStanding(clubCsv)
    if (!club) return null
    return { season, club, brewer: individualStandings(beerCsv), meadCider: individualStandings(meadCsv) }
  } catch {
    return null
  }
}

/** "#3" or "T-3" for a tie. */
export const rankLabel = (s: { rank: number; tied: boolean }) => (s.tied ? `T-${s.rank}` : `#${s.rank}`)
/** "SHA standings" / "SHA 2026 standings". */
export const shaTitle = (season: number | null) => (season ? `SHA ${season} standings` : 'SHA standings')
/** "SHA Club of the Year: #6 of 18" (T-6 on a tie). */
export const shaClubLine = (c: Pick<ClubStanding, 'rank' | 'tied' | 'clubs'>) => `SHA Club of the Year: ${rankLabel(c)} of ${c.clubs}`
