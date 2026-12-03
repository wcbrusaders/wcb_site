import type { ResultRow } from './parse'

// Reggie (reggiebeer.com). Entry/registration needs a login, but every comp also has a PUBLIC
// results page — ReggieWeb.php?Web=<n> — whose medals are embedded as a self-documented JS
// array `aaReggieMedals`. The <n> is the numeric tail of the comp's CompetitionID
// (e.g. CompetitionID=BVBWFN1000989 → Web=1000989), so the entry link we already store is enough.

const REGGIE_HOST = /(^|\.)reggiebeer\.com$/i
const RESULTS_BASE = 'https://reggiebeer.com/ReggieWeb.php?Web='

/** Any Reggie link carrying a comp id → its public results page URL; otherwise null. */
export function reggieResultsUrl(url: string): string | null {
  let u: URL
  try { u = new URL(url.trim()) } catch { return null }
  if (!REGGIE_HOST.test(u.hostname)) return null
  const web = u.searchParams.get('Web')
  if (web && /^\d+$/.test(web)) return RESULTS_BASE + web
  const id = u.searchParams.get('CompetitionID') ?? u.searchParams.get('CompetitionId') ?? ''
  const m = id.match(/(\d{5,})$/)
  return m ? RESULTS_BASE + m[1] : null
}

/** First Reggie comp link on a page (a comp's own website often links its Reggie entry page). */
export function findReggieLink(html: string): string | null {
  for (const m of html.matchAll(/href\s*=\s*["']([^"']*reggiebeer\.com[^"']*)["']/gi)) {
    const r = reggieResultsUrl(m[1].replace(/&amp;/g, '&'))
    if (r) return r
  }
  return null
}

/** Extract the `aaReggieMedals = [ ... ]` literal as JSON text (comments stripped), or null. */
function medalArrayJson(html: string): string | null {
  const start = html.search(/aaReggieMedals\s*=\s*\[/)
  if (start < 0) return null
  let i = html.indexOf('[', start)
  let depth = 0, inStr = false, out = ''
  for (; i < html.length; i++) {
    const ch = html[i]
    if (inStr) {
      if (ch === '\\') {
        const next = html[i + 1]
        out += next === "'" ? "'" : ch + next // \' isn't valid JSON
        i++; continue
      }
      out += ch
      if (ch === '"') inStr = false
      continue
    }
    if (ch === '/' && html[i + 1] === '/') { while (i < html.length && html[i] !== '\n') i++; continue }
    if (ch === '/' && html[i + 1] === '*') { const e = html.indexOf('*/', i + 2); i = e < 0 ? html.length : e + 1; continue }
    if (ch === '"') inStr = true
    else if (ch === '[') depth++
    else if (ch === ']') { depth--; if (depth === 0) return out + ch }
    out += ch
  }
  return null
}

const C = { place: 0, type: 1, show: 2, name: 3, group: 4, style: 5, beer: 6, club: 7 } as const

/**
 * Medal rows from a Reggie results page, or null if the page has no medal data at all.
 * Keeps MedalType 0 (category medals) and 1 (Best of Show, flagged bos). Skips Heavy Medal
 * points awards (types 2/3), Pro/Am and Special Award rows. An empty list (results not yet
 * posted) → [].
 */
export function parseReggieMedals(html: string): ResultRow[] | null {
  const json = medalArrayJson(html)
  if (json == null) return null
  let arr: unknown
  try { arr = JSON.parse(json) } catch { return null }
  if (!Array.isArray(arr)) return null
  const rows: ResultRow[] = []
  for (const r of arr) {
    if (!Array.isArray(r) || r.length <= C.club) continue
    const s = (k: number) => (typeof r[k] === 'string' ? (r[k] as string) : String(r[k] ?? '')).trim()
    const type = s(C.type)
    if (type !== '0' && type !== '1') continue
    if (/^heavy medal/i.test(s(C.group)) || /^(pro\/am|special award)/i.test(s(C.show))) continue
    if (!s(C.name)) continue
    rows.push({ place: s(C.place), brewer: s(C.name), beerName: s(C.beer), style: s(C.style), club: s(C.club), bos: type === '1' })
  }
  return rows
}
