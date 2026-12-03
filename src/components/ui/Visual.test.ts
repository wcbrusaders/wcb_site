import { test, expect } from 'vitest'
import { daysUntil, urgencyFor, relLabel, initials, medalInfo } from './Visual'

const NOW = Date.parse('2026-12-02T15:00:00Z')
test('daysUntil counts whole days, accepts ISO strings (RSC boundary)', () => {
  expect(daysUntil('2026-12-06T00:00:00.000Z', NOW)).toBe(4)
  expect(daysUntil(new Date('2026-12-02T20:00:00Z'), NOW)).toBe(1)
  expect(daysUntil('2026-11-30T00:00:00Z', NOW)).toBe(-2)
})
test('urgency scale', () => {
  expect(urgencyFor(-1)).toBe('past'); expect(urgencyFor(2)).toBe('urgent')
  expect(urgencyFor(10)).toBe('soon'); expect(urgencyFor(30)).toBe('later')
})
test('relLabel', () => {
  expect(relLabel(0)).toBe('today'); expect(relLabel(1)).toBe('tomorrow'); expect(relLabel(5)).toBe('in 5d'); expect(relLabel(-3)).toBe('3d ago')
})
test('initials + medal lookup', () => {
  expect(initials('Jordan La Fontaine')).toBe('JF'); expect(initials(null)).toBe('?')
  expect(medalInfo('gold')?.label).toBe('Gold'); expect(medalInfo('nope')).toBeNull()
})

import { uniquePeople } from './Visual'
test('uniquePeople: one badge per person, first-seen order, with entry counts', () => {
  expect(uniquePeople(['Jordan L', 'Peter', 'Jordan L', 'Jordan L', null, 'Peter'])).toEqual([
    { name: 'Jordan L', count: 3 }, { name: 'Peter', count: 2 }, { name: null, count: 1 },
  ])
})

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CountdownChip } from './Visual'
test('CountdownChip pastTone="overdue": a missed loan due date reads ⚠️ Overdue (icon + word), not ✓ done', () => {
  const past = '2026-11-30T00:00:00Z'
  expect(renderToStaticMarkup(createElement(CountdownChip, { label: 'Due', date: past, now: NOW, pastTone: 'overdue' }))).toMatch(/⚠️.*Overdue · 2d ago/)
  expect(renderToStaticMarkup(createElement(CountdownChip, { label: 'Due', date: past, now: NOW }))).toMatch(/✓.*Due · 2d ago/)
  expect(renderToStaticMarkup(createElement(CountdownChip, { label: 'Due', date: '2026-12-06T00:00:00Z', now: NOW, pastTone: 'overdue' }))).toMatch(/Due · in 4d/)
})
