import { describe, it, expect } from 'vitest'
import { CLUB_ACCOLADES, accoladeCredit, accoladeDetail, type ClubAccolade } from './club-accolades'

describe('club accolades', () => {
  it('has unique ids and the required fields', () => {
    expect(new Set(CLUB_ACCOLADES.map((a) => a.id)).size).toBe(CLUB_ACCOLADES.length)
    for (const a of CLUB_ACCOLADES) {
      expect(a.title.trim()).not.toBe('')
      expect(a.event.trim()).not.toBe('')
    }
  })
  it('stores brewers as first name + last initial only (public page, in git)', () => {
    for (const a of CLUB_ACCOLADES) if (a.brewer) expect(a.brewer).toMatch(/^\S+ \p{Lu}\.$/u)
  })
  it('formats detail and credit lines, skipping blanks', () => {
    const base: ClubAccolade = { id: 'x', title: '2nd Place', event: 'Fake Cup 2026' }
    expect(accoladeDetail(base)).toBe('Fake Cup 2026')
    expect(accoladeDetail({ ...base, detail: 'chosen from 9 clubs' })).toBe('Fake Cup 2026 · chosen from 9 clubs')
    expect(accoladeCredit(base)).toBe('')
    expect(accoladeCredit({ ...base, beer: '  ', brewer: '' })).toBe('')
    expect(accoladeCredit({ ...base, beer: 'Fake Stout' })).toBe('Fake Stout')
    expect(accoladeCredit({ ...base, beer: 'Fake Stout', brewer: 'Dana F.' })).toBe('Fake Stout · Dana F.')
  })
})
