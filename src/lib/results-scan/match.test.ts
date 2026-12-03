import { describe, it, expect } from 'vitest'
import { matchMember, matchEntry, normalizeText, splitBrewers, firstNameEquivalent, betterResult } from './match'

// Fake roster (no real members).
const ROSTER = [
  { id: 'dana', name: 'Dana Fakebrewer' },
  { id: 'mtorr', name: 'Michael Torrance' },
  { id: 'mtan', name: 'Mike Tanaka' },
  { id: 'sam', name: 'Samuel Example' },
  { id: 'jose', name: 'José O’Placeholder Jr.' },
  { id: 'lee1', name: 'Lee Twin' },
  { id: 'lee2', name: 'Lee Twin' },
  { id: 'kim', name: 'Kim Mockup' },
  { id: 'chris', name: 'Christopher Q Stub' },
  { id: 'noname', name: null },
  { id: 'mono', name: 'Cher' },
]

describe('matchMember', () => {
  it('exact full name (case/punctuation-insensitive)', () => {
    expect(matchMember('dana fakebrewer', ROSTER)).toEqual({ memberId: 'dana', candidates: ['dana'] })
    expect(matchMember('Jose OPlaceholder', ROSTER).memberId).toBe('jose')
  })
  it('ignores middle names / initials', () => {
    expect(matchMember('Christopher Stub', ROSTER).memberId).toBe('chris')
  })
  it('"First L." with nickname tolerance', () => {
    expect(matchMember('Dana F.', ROSTER).memberId).toBe('dana')
    expect(matchMember('Sam E.', ROSTER).memberId).toBe('sam')
  })
  it('"Mike T." is ambiguous (Michael Torrance vs Mike Tanaka) → null + both candidates', () => {
    const m = matchMember('Mike T.', ROSTER)
    expect(m.memberId).toBeNull()
    expect(m.candidates.sort()).toEqual(['mtan', 'mtorr'])
  })
  it('"F. Last"', () => {
    expect(matchMember('K. Mockup', ROSTER).memberId).toBe('kim')
  })
  it('nickname level only when unambiguous', () => {
    expect(matchMember('Sam Example', ROSTER).memberId).toBe('sam')
    expect(matchMember('Chris Stub', ROSTER).memberId).toBe('chris')
    expect(matchMember('Mike Torrance', ROSTER).memberId).toBe('mtorr')
  })
  it('duplicate roster names → ambiguous', () => {
    expect(matchMember('Lee Twin', ROSTER)).toEqual({ memberId: null, candidates: ['lee1', 'lee2'] })
  })
  it('not on roster → null with last-name guesses', () => {
    expect(matchMember('Pat Q.', ROSTER)).toEqual({ memberId: null, candidates: [] })
    expect(matchMember('Robin Tanaka', ROSTER)).toEqual({ memberId: null, candidates: ['mtan'] })
  })
  it('different first name, same last name is NOT a match', () => {
    expect(matchMember('Robin Fakebrewer', ROSTER).memberId).toBeNull()
  })
  it('co-brewers: one club member → them; two → a person decides', () => {
    expect(matchMember('Dana Fakebrewer & Outside Person', ROSTER).memberId).toBe('dana')
    const two = matchMember('Dana Fakebrewer and Kim Mockup', ROSTER)
    expect(two.memberId).toBeNull()
    expect(two.candidates.sort()).toEqual(['dana', 'kim'])
  })
  it('skips roster rows without a usable name', () => {
    expect(matchMember('Cher', ROSTER).memberId).toBeNull()
  })
})

describe('matchEntry', () => {
  const entries = [
    { id: 'e1', beerName: 'Old Rusty Barleywine', style: '19A American Barleywine' },
    { id: 'e2', beerName: 'Pils Pils Pils', style: '5D German Pils' },
    { id: 'e3', beerName: 'House Saison', style: 'Saison' },
    { id: 'e4', beerName: 'Farmhouse Two', style: 'Saison' },
  ]
  it('by normalized beer name', () => {
    expect(matchEntry({ beerName: 'old rusty barleywine!', style: '' }, entries)).toBe('e1')
  })
  it('by contained beer name', () => {
    expect(matchEntry({ beerName: 'Old Rusty', style: '' }, entries)).toBe('e1')
  })
  it('falls back to style (BJCP code)', () => {
    expect(matchEntry({ beerName: 'Renamed Lager', style: '5D: German Pils' }, entries)).toBe('e2')
  })
  it('falls back to style (name)', () => {
    expect(matchEntry({ beerName: 'Other', style: 'American Barleywine' }, entries)).toBe('e1')
  })
  it('ambiguous style → null', () => {
    expect(matchEntry({ beerName: 'Mystery', style: 'Saison' }, entries)).toBeNull()
  })
  it('ambiguous beer name → null (does not fall through to style)', () => {
    const dup = [...entries, { id: 'e5', beerName: 'Pils Pils Pils', style: '5D German Pils' }]
    expect(matchEntry({ beerName: 'Pils Pils Pils', style: '5D German Pils' }, dup)).toBeNull()
  })
  it('no entries / no hit → null', () => {
    expect(matchEntry({ beerName: 'X', style: 'Y' }, [])).toBeNull()
    expect(matchEntry({ beerName: 'Gose Fake', style: 'Gose' }, entries)).toBeNull()
  })
})

describe('helpers', () => {
  it('normalizeText', () => expect(normalizeText('  Brü-Club’s  "Best" ')).toBe('bru clubs best'))
  it('splitBrewers', () => expect(splitBrewers('A B & C D, E F and G H')).toEqual(['A B', 'C D', 'E F', 'G H']))
  it('firstNameEquivalent', () => {
    expect(firstNameEquivalent('mike', 'michael')).toBe(true)
    expect(firstNameEquivalent('bill', 'william')).toBe(true)
    expect(firstNameEquivalent('mike', 'mark')).toBe(false)
  })
  it('betterResult never downgrades', () => {
    expect(betterResult(null, 'hm')).toBe(true)
    expect(betterResult('gold', 'bos')).toBe(true)
    expect(betterResult('bos', 'gold')).toBe(false)
    expect(betterResult('gold', 'gold')).toBe(false)
    expect(betterResult('advanced', 'bronze')).toBe(true)
  })
})
