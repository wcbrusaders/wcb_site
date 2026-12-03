import { describe, test, expect } from 'vitest'
import { mergeEntriesWithFound, showableFound, rowMedal, awaitingLabel, type FoundMedalView } from './found-medals'

const entry = (id: string, memberId: string, over: Record<string, unknown> = {}) => ({
  id, memberId, memberName: `Member ${memberId}`, beerName: `Beer ${id}`, style: 'Style', result: null as string | null, score: null as number | null, ...over,
})
const found = (id: string, over: Partial<FoundMedalView> = {}): FoundMedalView => ({
  id, status: 'suggested', memberId: 'm1', memberName: 'Alex Sample', result: 'gold', beerName: 'Found Beer', style: '21A IPA', entryId: null, ...over,
})

describe('showableFound', () => {
  test('only suggested + matched + known result', () => {
    const xs = [
      found('ok'),
      found('unres', { status: 'unresolved' }),
      found('dis', { status: 'dismissed' }),
      found('conf', { status: 'confirmed' }),
      found('nomember', { memberId: null }),
      found('weird', { result: 'platinum' }),
    ]
    expect(showableFound(xs).map((f) => f.id)).toEqual(['ok'])
  })
})

describe('mergeEntriesWithFound', () => {
  test('a finding on an existing unreported entry attaches to that row', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm1')], [found('f1', { entryId: 'e1' })])
    expect(rows).toHaveLength(1)
    expect(rows[0].entry?.id).toBe('e1')
    expect(rows[0].found).toEqual({ id: 'f1', result: 'gold' })
    expect(rowMedal(rows[0])).toEqual({ result: 'gold', found: true })
  })

  test('entry already has a result → the entry counts, finding ignored (no double count)', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm1', { result: 'silver' })], [found('f1', { entryId: 'e1', result: 'gold' })])
    expect(rows).toHaveLength(1)
    expect(rows[0].found).toBeNull()
    expect(rowMedal(rows[0])).toEqual({ result: 'silver', found: false })
  })

  test('no entry → its own row: brewer = matched member, beer/style from the finding', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm2')], [found('f1')])
    expect(rows).toHaveLength(2)
    expect(rows[1]).toMatchObject({ key: 'found:f1', memberId: 'm1', memberName: 'Alex Sample', beerName: 'Found Beer', style: '21A IPA', entry: null, result: null })
  })

  test('falls back to the same member’s entry with the same beer name (case/space-insensitive)', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm1', { beerName: '  found   BEER ' })], [found('f1')])
    expect(rows).toHaveLength(1)
    expect(rows[0].found?.id).toBe('f1')
  })

  test('matchedEntryId pointing at ANOTHER member’s entry does not attach there', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm2')], [found('f1', { entryId: 'e1' })])
    expect(rows[0].found).toBeNull()
    expect(rows[1].key).toBe('found:f1')
  })

  test('two findings on one entry → one row showing the best', () => {
    const rows = mergeEntriesWithFound([entry('e1', 'm1')], [found('f1', { entryId: 'e1', result: 'bronze' }), found('f2', { entryId: 'e1', result: 'gold' })])
    expect(rows).toHaveLength(1)
    expect(rows[0].found).toEqual({ id: 'f2', result: 'gold' })
  })

  test('unresolved / dismissed findings never show', () => {
    const rows = mergeEntriesWithFound([], [found('f1', { status: 'unresolved' }), found('f2', { status: 'dismissed' })])
    expect(rows).toEqual([])
  })

  test('blank beer name on a found-only row falls back to the style', () => {
    const rows = mergeEntriesWithFound([], [found('f1', { beerName: ' ' })])
    expect(rows[0].beerName).toBe('21A IPA')
  })
})

test('awaitingLabel', () => {
  expect(awaitingLabel(0)).toBe('')
  expect(awaitingLabel(4)).toBe('4 awaiting confirm')
})
