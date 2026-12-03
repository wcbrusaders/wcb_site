// Pure HTML → results-rows parser for competition results pages. No network, no DB.
//
// Works on ANY page that has a <table> whose header names a Place, a Brewer and a Club
// column (BCOE&M homepages + its HTML export both do). Nothing here is keyed to a
// platform: a page with no such table is "unreadable" and classifyUnreadable() says why
// in plain words (login / pdf / no_table), so the comp becomes a manual one.

export type ResultKind = 'gold' | 'silver' | 'bronze' | 'hm' | 'bos'

export type ResultRow = {
  place: string          // raw, as on the page ("1st", "HM")
  brewer: string
  beerName: string
  style: string
  club: string
  bos: boolean           // row came from a Best of Show table
}

export type UnreadableReason = 'login' | 'pdf' | 'no_table' | 'fetch_error'

export const REASON_TEXT: Record<UnreadableReason, string> = {
  login: 'results behind a login',
  pdf: 'results are a PDF',
  no_table: "couldn't find a results table",
  fetch_error: "couldn't reach the page",
}

// ── text helpers ────────────────────────────────────────────────────────────────

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  excl: '!', comma: ',', period: '.', colon: ':', semi: ';', lpar: '(', rpar: ')', num: '#',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', uuml: 'ü', ouml: 'ö', auml: 'ä',
  eacute: 'é', egrave: 'è', ntilde: 'ñ', szlig: 'ß', quest: '?', sol: '/', plus: '+', equals: '=',
}
function decodeOnce(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ent: string) => {
    if (ent[0] === '#') {
      const code = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
    }
    return NAMED[ent.toLowerCase()] ?? m
  })
}
/** Decode HTML entities. Twice: BCOE&M double-escapes some cells ("&amp;amp;"). */
export function decodeEntities(s: string): string { return decodeOnce(decodeOnce(s)) }

/** Visible text of an HTML fragment: drops badge spans (e.g. "MHP"), tags, entities, extra space. */
export function cellText(html: string): string {
  const noBadges = html.replace(/<span\b[^>]*\bclass\s*=\s*["'][^"']*\bbadge\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, ' ')
  return decodeEntities(noBadges.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/[\s ]+/g, ' ').trim()
}

function stripNoise(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
}

// ── header detection ────────────────────────────────────────────────────────────

type Cols = { place: number; brewer: number; beer: number; style: number; club: number }

function headerCols(cells: string[]): Cols | null {
  const h = cells.map((c) => c.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim())
  const find = (pred: (x: string) => boolean) => h.findIndex(pred)
  const place = find((x) => x === 'place' || x === 'placing' || x === 'rank' || x === 'medal' || x === 'award')
  const brewer = find((x) => x.startsWith('brewer') || x === 'entrant' || x === 'entrants' || x === 'participant')
  const club = find((x) => x === 'club' || x.startsWith('club') || x === 'homebrew club')
  if (place < 0 || brewer < 0 || club < 0) return null
  const beer = find((x) => x === 'entry name' || x === 'entry' || x === 'beer' || x === 'beer name' || x === 'name')
  const style = find((x) => x === 'style' || x.startsWith('style') || x === 'category' || x === 'subcategory')
  return { place, brewer, beer, style, club }
}

const HEADING_RE = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi
const BOS_RE = /best\s+of\s+show|\bBOS\b/i

function lastHeading(html: string): string | null {
  let m: RegExpExecArray | null, last: string | null = null
  HEADING_RE.lastIndex = 0
  while ((m = HEADING_RE.exec(html))) last = cellText(m[1])
  return last
}

// ── parse ───────────────────────────────────────────────────────────────────────

export type ParseResult = {
  /** Number of tables that had a Place + Brewer + Club header (0 → unreadable). */
  resultTables: number
  rows: ResultRow[]
}

/**
 * Extract every row of every results table on the page.
 * `opts.bos` marks all rows as Best of Show (the BCOE&M BOS export, whose sub-headings are
 * just "Beer" / "Mead/Cider"); otherwise a table is BOS when the nearest heading before it
 * says "Best of Show"/"BOS".
 */
export function parseResultsHtml(html: string, opts: { bos?: boolean } = {}): ParseResult {
  const doc = stripNoise(html)
  const rows: ResultRow[] = []
  let resultTables = 0
  const tableRe = /<table\b[^>]*>([\s\S]*?)<\/table>/gi
  let m: RegExpExecArray | null
  let prevEnd = 0
  while ((m = tableRe.exec(doc))) {
    const gap = doc.slice(prevEnd, m.index)
    prevEnd = m.index + m[0].length
    const heading = lastHeading(gap)
    const isBos = !!opts.bos || (heading != null && BOS_RE.test(heading))

    const trs = [...m[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((t) =>
      [...t[1].matchAll(/<t([dh])\b[^>]*>([\s\S]*?)<\/t\1>/gi)].map((c) => cellText(c[2])))
    let cols: Cols | null = null
    for (const cells of trs) {
      if (!cols) { cols = headerCols(cells); continue }
      if (cells.length <= Math.max(cols.place, cols.brewer, cols.club)) continue
      const brewer = cells[cols.brewer] ?? ''
      if (!brewer) continue
      rows.push({
        place: cells[cols.place] ?? '',
        brewer,
        beerName: cols.beer >= 0 ? cells[cols.beer] ?? '' : '',
        style: cols.style >= 0 ? cells[cols.style] ?? '' : '',
        club: cells[cols.club] ?? '',
        bos: isBos,
      })
    }
    if (cols) resultTables++
  }
  return { resultTables, rows }
}

// ── club + place ────────────────────────────────────────────────────────────────

/** Is this the club? Case-insensitive "brusader" anywhere, or the exact token "WCB". */
export function isClubText(club: string): boolean {
  if (!club) return false
  if (/brusader/i.test(club)) return true
  return /(^|[^a-z0-9])wcb([^a-z0-9]|$)/i.test(club)
}

/**
 * Raw place → result kind. Category tables: 1st/2nd/3rd/HM. Best of Show tables: only the
 * winner (1st) maps to 'bos'; BOS runners-up return null (their category medal is already
 * its own row, and RESULTS has no "BOS 2nd" kind). Anything else (4th, "Advanced") → null.
 */
export function placeToResult(place: string, bos = false): ResultKind | null {
  const p = place.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  const first = /^(1|1st|first|gold)\b/.test(p) || p === '1 st'
  if (bos) return first || /^(bos|best of show)$/.test(p) ? 'bos' : null
  if (/^(bos|best of show)$/.test(p)) return 'bos'
  if (first) return 'gold'
  if (/^(2|2nd|second|silver)\b/.test(p)) return 'silver'
  if (/^(3|3rd|third|bronze)\b/.test(p)) return 'bronze'
  if (/^(hm|h m|hon mention|honorable mention|honourable mention)\b/.test(p)) return 'hm'
  return null
}

export type ClubFinding = ResultRow & { result: ResultKind }

/** The club's medal rows only (club matches + place maps to a result), de-duplicated. */
export function clubFindings(rows: ResultRow[]): ClubFinding[] {
  const out: ClubFinding[] = []
  const seen = new Set<string>()
  for (const r of rows) {
    if (!isClubText(r.club)) continue
    const result = placeToResult(r.place, r.bos)
    if (!result) continue
    const key = [r.brewer, r.beerName, r.style, r.bos ? `BOS ${r.place}` : r.place].join('\u0001').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...r, result })
  }
  return out
}

/** Place string stored on a finding: BOS rows are prefixed so they never collide with a category "1st". */
export function storedPlace(r: { place: string; bos: boolean }): string {
  return r.bos ? `BOS ${r.place}`.trim() : r.place
}

// ── why a page couldn't be read ─────────────────────────────────────────────────

/**
 * Classify an unreadable page (no results table with a Club column). Generic signals only:
 *  - pdf:   PDF content-type / magic bytes, a .pdf URL, or a results/winners link to a .pdf
 *  - login: HTTP 401/403, or a password field on the page
 *  - no_table: anything else
 */
export function classifyUnreadable(page: { status?: number; contentType?: string | null; url?: string; body?: string }): UnreadableReason {
  const ct = (page.contentType ?? '').toLowerCase()
  const body = page.body ?? ''
  if (ct.includes('application/pdf') || body.startsWith('%PDF') || /\.pdf($|[?#])/i.test(page.url ?? '')) return 'pdf'
  if (page.status === 401 || page.status === 403) return 'login'
  if (/<input\b[^>]*type\s*=\s*["']?password/i.test(body)) return 'login'
  const pdfLinks = [...body.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+\.pdf(?:[?#][^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi)]
  if (pdfLinks.some((l) => /result|winner|award|medal/i.test(l[1] + ' ' + cellText(l[2])))) return 'pdf'
  return 'no_table'
}
