// Pure matching: a results-page brewer → a roster member, and a medal → that member's
// existing CompEntry. Conservative by design: anything ambiguous returns null (it goes to a
// person) plus a best-guess candidate list for the board's picker.

export type RosterMember = { id: string; name: string | null }
export type MemberMatch = { memberId: string | null; candidates: string[] }

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md'])

/** lowercase, strip accents + punctuation, collapse spaces. "José O'Neil Jr." → "jose oneil jr" */
export function normalizeText(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Name tokens without suffixes. Keeps single-letter initials ("T." → "t"). */
export function nameTokens(name: string | null | undefined): string[] {
  return normalizeText(name).split(' ').filter((t) => t && !SUFFIXES.has(t))
}

// Common English nickname groups. A page name may use either form ("Mike T." for Michael).
const NICK_GROUPS: string[][] = [
  ['michael', 'mike', 'mikey', 'mick', 'mickey'], ['william', 'will', 'bill', 'billy', 'liam', 'willy'],
  ['robert', 'rob', 'bob', 'bobby', 'robbie', 'bert'], ['richard', 'rich', 'rick', 'ricky', 'dick'],
  ['james', 'jim', 'jimmy', 'jamie'], ['john', 'johnny', 'jack', 'jon'], ['jonathan', 'jon', 'jonny'],
  ['joseph', 'joe', 'joey'], ['thomas', 'tom', 'tommy'], ['christopher', 'chris', 'topher'],
  ['matthew', 'matt'], ['daniel', 'dan', 'danny'], ['david', 'dave', 'davey'],
  ['steven', 'stephen', 'steve', 'stevie'], ['andrew', 'andy', 'drew'], ['anthony', 'tony'],
  ['edward', 'ed', 'eddie', 'ted', 'ned'], ['benjamin', 'ben', 'benny'], ['nicholas', 'nick', 'nicky'],
  ['timothy', 'tim', 'timmy'], ['patrick', 'pat', 'paddy'], ['patricia', 'pat', 'patty', 'trish'],
  ['katherine', 'catherine', 'kathryn', 'kate', 'katie', 'kathy', 'cathy', 'kat', 'cat'],
  ['elizabeth', 'liz', 'beth', 'betsy', 'lizzie', 'eliza'], ['jennifer', 'jen', 'jenny'],
  ['rebecca', 'becca', 'becky'], ['samuel', 'sam', 'sammy'], ['samantha', 'sam', 'sammy'],
  ['alexander', 'alex', 'xander'], ['alexandra', 'alex', 'lexi'], ['gregory', 'greg'],
  ['jeffrey', 'geoffrey', 'jeff', 'geoff'], ['kenneth', 'ken', 'kenny'], ['ronald', 'ron', 'ronnie'],
  ['donald', 'don', 'donnie'], ['gerald', 'jerry', 'gerry'], ['lawrence', 'laurence', 'larry'],
  ['charles', 'charlie', 'chuck', 'chas'], ['zachary', 'zach', 'zack'], ['nathan', 'nathaniel', 'nate'],
  ['jacob', 'jake'], ['joshua', 'josh'], ['douglas', 'doug'], ['raymond', 'ray'],
  ['frederick', 'fred', 'freddie'], ['peter', 'pete'], ['phillip', 'philip', 'phil'],
  ['bradley', 'brad'], ['leonard', 'leo', 'len', 'lenny'], ['margaret', 'maggie', 'meg', 'peggy'],
  ['susan', 'sue', 'suzy'], ['deborah', 'debra', 'deb', 'debbie'], ['victoria', 'vicky', 'tori'],
  ['abigail', 'abby'], ['jessica', 'jess', 'jessie'], ['stephanie', 'steph'], ['kimberly', 'kim'],
  ['cynthia', 'cindy'], ['christine', 'christina', 'chris', 'tina'], ['theodore', 'theo', 'ted', 'teddy'],
  ['vincent', 'vince'], ['eugene', 'gene'], ['harold', 'harry', 'hal'], ['henry', 'hank', 'harry'],
  ['walter', 'walt'], ['albert', 'al', 'bert'], ['alan', 'allen', 'al'], ['russell', 'russ'],
  ['terrence', 'terence', 'terry'], ['dennis', 'denny'], ['randall', 'randy'], ['gabriel', 'gabe'],
  ['jeremy', 'jeremiah', 'jerry'], ['tobias', 'toby'], ['mitchell', 'mitch'], ['maxwell', 'max'],
]
const NICKS = new Map<string, Set<string>>()
for (const g of NICK_GROUPS) for (const n of g) {
  const s = NICKS.get(n) ?? new Set<string>([n])
  for (const x of g) s.add(x)
  NICKS.set(n, s)
}
/** Same first name, allowing the nickname level (Mike ≈ Michael). */
export function firstNameEquivalent(a: string, b: string): boolean {
  return a === b || !!NICKS.get(a)?.has(b)
}

type Parsed = { first: string; last: string; firstInitial: boolean; lastInitial: boolean; full: string }
function parseName(name: string): Parsed | null {
  const t = nameTokens(name)
  if (t.length === 0) return null
  const first = t[0], last = t.length > 1 ? t[t.length - 1] : ''
  return { first, last, firstInitial: first.length === 1, lastInitial: last.length === 1, full: t.join(' ') }
}

/** Split a co-brewer cell ("A Smith & B Jones", "A Smith, B Jones", "A Smith and B Jones"). */
export function splitBrewers(brewer: string): string[] {
  return brewer.split(/\s*(?:&|\+|\/|,|;|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean)
}

/**
 * Match ONE page name against the roster. Rules, in order; the first rule with any hits
 * decides — exactly one hit = match, several = ambiguous (null + those as candidates):
 *  1. full name equal (normalized; middle names ignored via first+last)
 *  2. "First L." — same first name (nickname-tolerant) + last name starting with L
 *     "F. Last"  — same last name + first name starting with F
 *  3. nickname: equivalent first name (Mike/Michael) + same last name
 * No hit → null with best guesses (same last name, else same first name).
 */
function matchOne(pageName: string, roster: { id: string; p: Parsed }[]): { id: string | null; candidates: string[] } {
  const pn = parseName(pageName)
  if (!pn) return { id: null, candidates: [] }
  const decide = (hits: { id: string }[]) => {
    const ids = [...new Set(hits.map((h) => h.id))]
    return ids.length === 1 ? { id: ids[0], candidates: ids } : { id: null, candidates: ids }
  }
  // 1. exact
  if (pn.last && !pn.firstInitial && !pn.lastInitial) {
    const hits = roster.filter((m) => m.p.full === pn.full || (m.p.first === pn.first && m.p.last === pn.last))
    if (hits.length) return decide(hits)
  }
  // 2. initials
  if (pn.last && pn.lastInitial && !pn.firstInitial) {
    const hits = roster.filter((m) => m.p.last.startsWith(pn.last) && firstNameEquivalent(pn.first, m.p.first))
    if (hits.length) return decide(hits)
  }
  if (pn.last && pn.firstInitial && !pn.lastInitial) {
    const hits = roster.filter((m) => m.p.last === pn.last && m.p.first.startsWith(pn.first))
    if (hits.length) return decide(hits)
  }
  // 3. nickname level
  if (pn.last && !pn.firstInitial && !pn.lastInitial) {
    const hits = roster.filter((m) => m.p.last === pn.last && firstNameEquivalent(pn.first, m.p.first))
    if (hits.length) return decide(hits)
  }
  // No match — best guesses for the picker (never auto-assigned).
  const lastHits = pn.last && !pn.lastInitial ? roster.filter((m) => m.p.last === pn.last) : []
  const guesses = lastHits.length ? lastHits : roster.filter((m) => firstNameEquivalent(pn.first, m.p.first) && (!pn.lastInitial || m.p.last.startsWith(pn.last)))
  return { id: null, candidates: [...new Set(guesses.map((g) => g.id))].slice(0, 5) }
}

/** Match a page's brewer cell (possibly co-brewers) to one roster member. */
export function matchMember(brewer: string, roster: RosterMember[]): MemberMatch {
  const parsed = roster.flatMap((m) => { const p = m.name ? parseName(m.name) : null; return p && p.last ? [{ id: m.id, p }] : [] })
  const parts = splitBrewers(brewer)
  const names = parts.length ? parts : [brewer]
  const results = names.map((n) => matchOne(n, parsed))
  const matched = [...new Set(results.map((r) => r.id).filter((x): x is string => !!x))]
  const candidates = [...new Set(results.flatMap((r) => r.candidates))]
  // Exactly one member among (co-)brewers → them. Two club members co-brewed → a person decides.
  if (matched.length === 1) return { memberId: matched[0], candidates: [matched[0]] }
  return { memberId: null, candidates }
}

// ── entry matching ──────────────────────────────────────────────────────────────

export type EntryLite = { id: string; beerName: string; style: string }

/** Style without a BJCP code prefix: "2A: International Pale Lager" → "international pale lager". */
function styleName(s: string): string {
  return normalizeText(s.replace(/^\s*[a-z]?\d{1,2}[a-z]?\s*[:.\-–]?\s*/i, ''))
}
/** BJCP code if present ("2A", "M2E", "C1B", "19A"); lowercase. */
function styleCode(s: string): string | null {
  const m = /^\s*([a-z]?\d{1,2}[a-z]?)\b/i.exec(s)
  return m ? m[1].toLowerCase() : null
}

/**
 * The member's CompEntry (in that comp) this medal belongs to:
 *  1. same normalized beer name; else one name containing the other (≥4 chars)
 *  2. else same style (BJCP code, or style name equal / contained)
 * Exactly one hit at a step → it; several → null (ambiguous); none → next step / null.
 */
export function matchEntry(finding: { beerName: string; style: string }, entries: EntryLite[]): string | null {
  if (entries.length === 0) return null
  const one = (hits: EntryLite[]) => (hits.length === 1 ? hits[0].id : hits.length > 1 ? null : undefined)
  const fb = normalizeText(finding.beerName)
  if (fb) {
    const r = one(entries.filter((e) => normalizeText(e.beerName) === fb))
    if (r !== undefined) return r
    if (fb.length >= 4) {
      const r2 = one(entries.filter((e) => {
        const eb = normalizeText(e.beerName)
        return eb.length >= 4 && (eb.includes(fb) || fb.includes(eb))
      }))
      if (r2 !== undefined) return r2
    }
  }
  const fs = styleName(finding.style), fc = styleCode(finding.style)
  if (fs || fc) {
    const r = one(entries.filter((e) => {
      const es = styleName(e.style), ec = styleCode(e.style)
      if (fc && ec) return fc === ec
      return !!fs && !!es && (es === fs || (es.length >= 4 && fs.length >= 4 && (es.includes(fs) || fs.includes(es))))
    }))
    if (r !== undefined) return r
  }
  return null
}

// Result precedence: confirming a medal never downgrades an already-better result
// (a BOS winner also has its category gold row).
const RANK = ['bos', 'gold', 'silver', 'bronze', 'hm', 'advanced']
export function betterResult(current: string | null | undefined, next: string): boolean {
  if (!current) return true
  const a = RANK.indexOf(current), b = RANK.indexOf(next)
  return a < 0 || (b >= 0 && b < a)
}
