import { describe, it, expect } from 'vitest'
import { publicName } from './public-name'

describe('publicName', () => {
  it('shows first name + last initial', () => {
    expect(publicName('Dana Fakebrewer')).toBe('Dana F.')
    expect(publicName('Dana Q. Fakebrewer')).toBe('Dana F.')
    expect(publicName('  dana   fakebrewer ')).toBe('dana F.')
  })
  it('accepts first + last separately', () => {
    expect(publicName('Kim', 'Mockup')).toBe('Kim M.')
  })
  it('drops suffixes and quoted nicknames', () => {
    expect(publicName('Avery Testbrewer Jr.')).toBe('Avery T.')
    expect(publicName('Blake Mockwell III')).toBe('Blake M.')
    expect(publicName("Frankie 'Hops' Stubbs")).toBe('Frankie S.')
    expect(publicName("Frankie 'Hops'", 'Stubbs')).toBe('Frankie S.')
  })
  it('handles a single name, non-ASCII initials and hyphenated surnames', () => {
    expect(publicName('Cher')).toBe('Cher')
    expect(publicName('Zoë Ölmock')).toBe('Zoë Ö.')
    expect(publicName('Sam Fake-Sample')).toBe('Sam F.')
  })
  it('never leaks roster sentinels, emails or blanks', () => {
    expect(publicName(null)).toBe('A Brusader')
    expect(publicName('')).toBe('A Brusader')
    expect(publicName('[Partner of Dana Fakebrewer - UPDATE]')).toBe('A Brusader')
    expect(publicName('someone@example.com')).toBe('A Brusader')
  })
})
