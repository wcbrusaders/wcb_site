import { describe, it, expect } from 'vitest'
import { CLUB_ACCOLADES, accoladeCredit, accoladeDetail, accoladeTitle, type ClubAccolade } from './club-accolades'

describe('club accolades', () => {
  it('has unique ids, a title and an event for every honor', () => {
    expect(new Set(CLUB_ACCOLADES.map((a) => a.id)).size).toBe(CLUB_ACCOLADES.length)
    for (const a of CLUB_ACCOLADES) {
      expect(accoladeTitle(a)).not.toBe('')
      expect(a.event.trim()).not.toBe('')
    }
  })
  it('stores brewers as first name + last initial only (in git)', () => {
    for (const a of CLUB_ACCOLADES) if (a.brewer) expect(a.brewer).toMatch(/^\S+ \p{Lu}\.$/u)
  })
  it('never puts a brewer name on the public page (default rule)', () => {
    for (const a of CLUB_ACCOLADES) {
      if (a.brewer) expect(accoladeCredit(a)).not.toContain(a.brewer)
    }
  })
  it('renders the NCHI 2026 People’s Choice placings', () => {
    const second = CLUB_ACCOLADES.find((a) => a.id === 'nchi-2026-2nd')!
    expect(accoladeTitle(second)).toBe('#2 of ~165 beers')
    expect(accoladeDetail(second)).toBe('NCHI 2026 People’s Choice')
    expect(accoladeCredit(second)).toBe('Banana Pudding Smoothie Sour')
    expect(accoladeTitle(CLUB_ACCOLADES.find((a) => a.id === 'nchi-2026-4th')!)).toBe('#4 of ~165 beers')
  })
  it('formats title/detail/credit lines, skipping blanks', () => {
    const base: ClubAccolade = { id: 'x', title: 'Best Club', event: 'Fake Cup 2026' }
    expect(accoladeTitle(base)).toBe('Best Club')
    expect(accoladeTitle({ id: 'p', place: 3, event: 'E' })).toBe('#3')
    expect(accoladeTitle({ id: 'p', place: 3, fieldSize: ' 40 meads ', event: 'E' })).toBe('#3 of 40 meads')
    expect(accoladeTitle({ id: 'p', event: 'E' })).toBe('')
    expect(accoladeDetail(base)).toBe('Fake Cup 2026')
    expect(accoladeDetail({ ...base, detail: 'chosen from 9 clubs' })).toBe('Fake Cup 2026 · chosen from 9 clubs')
    expect(accoladeCredit(base)).toBe('')
    expect(accoladeCredit({ ...base, beer: '  ', brewer: '' })).toBe('')
    expect(accoladeCredit({ ...base, beer: 'Fake Stout' })).toBe('Fake Stout')
    expect(accoladeCredit({ ...base, beer: 'Fake Stout', brewer: 'Dana F.' })).toBe('Fake Stout')
    expect(accoladeCredit({ ...base, beer: 'Fake Stout', brewer: 'Dana F.' }, { showBrewer: true })).toBe('Fake Stout · Dana F.')
    expect(accoladeCredit({ ...base, brewer: 'Dana F.' })).toBe('')
  })
})
