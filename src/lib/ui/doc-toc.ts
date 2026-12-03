// Table-of-contents helpers for the long governance documents (bylaws, articles).
// Pure: no db/react. Used both for the hand-written fallback bodies (Section ids)
// and for DB-stored bodyHtml (h2s get ids injected server-side).

export type TocEntry = {
  id: string
  /** Full heading text, e.g. "Article Five — Board of Officers & Coordinators". */
  title: string
  /** The "Article Five" part when the heading has one, else null. */
  kicker: string | null
  /** The descriptive part, e.g. "Board of Officers & Coordinators". */
  label: string
}

/** Stable DOM id for a document heading. */
export function docAnchor(title: string): string {
  const slug = title
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `sec-${slug || 'section'}`
}

/** Split "Article Five — Board…" into kicker + label (em/en dash or spaced hyphen). */
export function tocEntry(title: string, id: string = docAnchor(title)): TocEntry {
  const m = title.match(/^(.+?)\s+[—–-]\s+(.+)$/)
  return m ? { id, title, kicker: m[1].trim(), label: m[2].trim() } : { id, title, kicker: null, label: title }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ', mdash: '—', ndash: '–' }
function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => (n === '39' ? "'" : String.fromCodePoint(Number(n))))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
}

/**
 * Give every <h2> in trusted, server-stored HTML an id (keeping any it already has) and
 * return the matching contents list. Only adds attributes — the body text is untouched.
 */
export function anchorHeadings(html: string): { html: string; toc: TocEntry[] } {
  const toc: TocEntry[] = []
  const used = new Map<string, number>()
  const out = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/gi, (whole, attrs: string | undefined, inner: string) => {
    const title = decode(inner.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
    if (!title) return whole
    const existing = attrs?.match(/\sid\s*=\s*["']([^"']+)["']/i)?.[1]
    let id = existing ?? docAnchor(title)
    if (!existing) {
      const n = used.get(id) ?? 0
      used.set(id, n + 1)
      if (n > 0) id = `${id}-${n + 1}`
    }
    toc.push(tocEntry(title, id))
    return existing ? whole : `<h2${attrs ?? ''} id="${id}">${inner}</h2>`
  })
  return { html: out, toc }
}
