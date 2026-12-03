// Curated club honors shown in the homepage trophy case ("Club honors" row).
//
// EDIT ME: this is the one place to add/update club-level accolades. Order = display order
// (newest first reads best). Everything optional renders gracefully when left blank.
//
// Two shapes:
//   • a named award:  { title: 'Best Overall Club', event: 'NCHI 2025', detail: 'chosen from 18 clubs' }
//   • a placing:      { place: 2, fieldSize: '~165 beers', event: 'NCHI 2026 People’s Choice' }
//                     → "#2 of ~165 beers" / "NCHI 2026 People’s Choice"
//
// PRIVACY: this lives in git and feeds the PUBLIC homepage. `brewer` is stored as first name
// + last initial ONLY ("Dana F."), and is NOT rendered publicly while
// PUBLIC_SHOW_BREWER_NAMES (src/lib/public-name.ts) is off.
import { PUBLIC_SHOW_BREWER_NAMES } from '@/lib/public-name'

export type ClubAccolade = {
  /** Stable key (React list key). */
  id: string
  /** The award itself: "Best Overall Club". Optional when `place` is set. */
  title?: string
  /** Finishing place (2 → "#2"). Used for the title when `title` is blank. */
  place?: number
  /** Size of the field the place is out of, with its noun: "~165 beers". */
  fieldSize?: string
  /** Where + when: "NCHI 2025", "NCHI 2026 People’s Choice". */
  event: string
  /** Extra context line, e.g. "chosen from 18 clubs". */
  detail?: string
  /** Winning beer/mead/cider, when the honor is for one entry. Blank → not shown. */
  beer?: string
  /** Brewer as "Firstname L." only. Kept for the record; hidden on public pages (see above). */
  brewer?: string
  /** Emoji medallion. Defaults to a trophy. */
  icon?: string
}

export const CLUB_ACCOLADES: readonly ClubAccolade[] = [
  {
    id: 'nchi-2026-2nd',
    place: 2,
    fieldSize: '~165 beers',
    event: 'NCHI 2026 People’s Choice',
    beer: 'Banana Pudding Smoothie Sour',
    brewer: 'Nate C.',
    icon: '🥈',
  },
  {
    id: 'nchi-2026-4th',
    place: 4,
    fieldSize: '~165 beers',
    event: 'NCHI 2026 People’s Choice',
    beer: 'Apfelwein aged on amburana wood with a touch of pumpkin spice',
    brewer: 'Marcella L.',
    icon: '🎖️',
  },
  {
    id: 'nchi-2025-best-club',
    title: 'Best Overall Club',
    event: 'NCHI 2025',
    detail: 'chosen from 18 clubs',
    icon: '🏆',
  },
  {
    id: 'nchi-2024-brewers-cup',
    title: 'Brewer’s Cup Winners',
    event: 'NCHI 2024',
    icon: '🏆',
  },
]

const clean = (s: string | undefined) => s?.trim() || ''

/** Headline: the explicit title, else "#2 of ~165 beers" / "#2". */
export function accoladeTitle(a: ClubAccolade): string {
  const title = clean(a.title)
  if (title) return title
  if (a.place == null) return ''
  const field = clean(a.fieldSize)
  return field ? `#${a.place} of ${field}` : `#${a.place}`
}

/** The secondary line: "NCHI 2025 · chosen from 18 clubs". */
export function accoladeDetail(a: ClubAccolade): string {
  return [a.event, a.detail].map(clean).filter(Boolean).join(' · ')
}

/**
 * The credit line: the beer, plus " · Nate C." only when brewer names may be shown.
 * Defaults to the public rule (PUBLIC_SHOW_BREWER_NAMES). '' when nothing to show.
 */
export function accoladeCredit(a: ClubAccolade, opts: { showBrewer?: boolean } = {}): string {
  const showBrewer = opts.showBrewer ?? PUBLIC_SHOW_BREWER_NAMES
  return [a.beer, showBrewer ? a.brewer : undefined].map(clean).filter(Boolean).join(' · ')
}
