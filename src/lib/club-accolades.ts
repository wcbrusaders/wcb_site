// Curated club honors shown in the homepage trophy case ("Club honors" row).
//
// EDIT ME: this is the one place to add/update club-level accolades. Order = display order
// (newest first reads best). Everything optional renders gracefully when left blank.
//
// PRIVACY: this ships on the PUBLIC homepage and lives in git. Brewers are stored as
// first name + last initial ONLY ("Dana F.") — never a full surname.

export type ClubAccolade = {
  /** Stable key (React list key). */
  id: string
  /** The award itself: "Best Overall Club", "2nd Place". */
  title: string
  /** Where + when: "NCHI 2025". */
  event: string
  /** Extra context line, e.g. "chosen from 18 clubs". */
  detail?: string
  /** Winning beer/mead/cider, when the honor is for one entry. Blank → not shown. */
  beer?: string
  /** Brewer as "Firstname L." (first name + last initial only). Blank → not shown. */
  brewer?: string
  /** Emoji medallion. Defaults to a trophy. */
  icon?: string
}

export const CLUB_ACCOLADES: readonly ClubAccolade[] = [
  {
    id: 'nchi-2026-2nd',
    title: '2nd Place',
    event: 'NCHI 2026',
    beer: 'Banana Pudding Smoothie Sour',
    brewer: 'Nate C.',
    icon: '🥈',
  },
  {
    id: 'nchi-2026-4th',
    title: '4th Place',
    event: 'NCHI 2026',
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

/** The secondary line under an accolade's title: "NCHI 2025 · chosen from 18 clubs". */
export function accoladeDetail(a: ClubAccolade): string {
  return [a.event, a.detail].map((s) => s?.trim()).filter(Boolean).join(' · ')
}

/** "Smoothie Sour · Nate C." / just one of them / '' when both blank. */
export function accoladeCredit(a: ClubAccolade): string {
  return [a.beer, a.brewer].map((s) => s?.trim()).filter(Boolean).join(' · ')
}
