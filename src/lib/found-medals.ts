// Pure helpers: show medals the results finder FOUND (ResultFinding status 'suggested') next to
// confirmed results, club-wide, without ever counting one medal twice.
//
// Rules (see found-medals.test.ts):
//  - Only 'suggested' findings with a matched member and a known result show. 'unresolved' /
//    'dismissed' / 'confirmed' findings never show as found — a confirmed finding has already
//    written CompEntry.result, so the ENTRY is what counts.
//  - A finding attaches to an entry row when it names that entry (matchedEntryId) or, failing
//    that, the same member's entry with the same beer name (case/space-insensitive).
//  - If that entry already has a result, the entry wins and the finding is ignored (no double
//    count). Two findings on one entry → the best one shows.
//  - Otherwise the finding is its own row: brewer = matched member, beer/style from the finding.
import { RESULTS } from '@/components/ui/Visual'

/** One suggested finding, as shipped to every member (primitives only). */
export type FoundMedalView = {
  id: string; status: string; memberId: string | null; memberName: string | null
  result: string; beerName: string; style: string; entryId: string | null
}

type EntryLike = { id: string; memberId: string; memberName: string | null; beerName: string; style: string; result: string | null; score: number | null }

export type MergedRow<E extends EntryLike = EntryLike> = {
  key: string
  memberId: string; memberName: string | null; beerName: string; style: string
  /** The real entry (null for a found-only row). */
  entry: E | null
  /** Confirmed / self-reported result on the entry. */
  result: string | null; score: number | null
  /** A found medal awaiting the owner's confirm (never set when `result` is). */
  found: { id: string; result: string } | null
}

// Best first: bos > gold > silver > bronze > advanced > hm.
const RANK = ['bos', 'gold', 'silver', 'bronze', 'advanced', 'hm']
const better = (a: string, b: string) => RANK.indexOf(a) < RANK.indexOf(b)
const norm = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/** The findings that may show: suggested, matched to a member, with a known result. */
export function showableFound(found: FoundMedalView[]): FoundMedalView[] {
  return found.filter((f) => f.status === 'suggested' && !!f.memberId && (RESULTS as readonly string[]).includes(f.result))
}

/** Entries + found medals for ONE comp → display rows (entries first, in input order). */
export function mergeEntriesWithFound<E extends EntryLike>(entries: E[], found: FoundMedalView[]): MergedRow<E>[] {
  const rows: MergedRow<E>[] = entries.map((e) => ({
    key: e.id, memberId: e.memberId, memberName: e.memberName, beerName: e.beerName, style: e.style,
    entry: e, result: e.result ?? null, score: e.score ?? null, found: null,
  }))
  const byId = new Map(rows.map((r) => [r.key, r]))
  const extra: MergedRow<E>[] = []
  for (const f of showableFound(found)) {
    let row = f.entryId ? byId.get(f.entryId) : undefined
    if (row && row.memberId !== f.memberId) row = undefined // entry belongs to someone else now
    if (!row && norm(f.beerName)) row = rows.find((r) => r.memberId === f.memberId && norm(r.beerName) === norm(f.beerName))
    if (row) {
      if (row.result) continue // already reported/confirmed → the entry counts, not the finding
      if (!row.found || better(f.result, row.found.result)) row.found = { id: f.id, result: f.result }
      continue
    }
    extra.push({
      key: `found:${f.id}`, memberId: f.memberId!, memberName: f.memberName,
      beerName: f.beerName.trim() || f.style.trim() || 'Entry', style: f.style.trim(),
      entry: null, result: null, score: null, found: { id: f.id, result: f.result },
    })
  }
  return [...rows, ...extra]
}

/** The result a row counts as (confirmed first, else found) + whether it's awaiting confirm. */
export function rowMedal(r: Pick<MergedRow, 'result' | 'found'>): { result: string | null; found: boolean } {
  if (r.result) return { result: r.result, found: false }
  if (r.found) return { result: r.found.result, found: true }
  return { result: null, found: false }
}

/** "23 medals · 4 awaiting confirm" style suffix; '' when nothing is awaiting. */
export function awaitingLabel(n: number): string {
  return n > 0 ? `${n} awaiting confirm` : ''
}
