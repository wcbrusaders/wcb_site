import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { docAnchor, tocEntry, anchorHeadings } from './doc-toc'
import { BylawsBody, BYLAWS_SECTIONS } from '@/components/governance/BylawsBody'
import { ArticlesBody, ARTICLES_SECTIONS } from '@/components/governance/ArticlesBody'

test('docAnchor is a stable, url-safe slug', () => {
  expect(docAnchor('Article Five — Board of Officers & Coordinators')).toBe('sec-article-five-board-of-officers-coordinators')
  expect(docAnchor('Brüsaders')).toBe('sec-brusaders')
  expect(docAnchor('—')).toBe('sec-section')
})

test('tocEntry splits kicker from label', () => {
  expect(tocEntry('Article IX — Amendments')).toMatchObject({ kicker: 'Article IX', label: 'Amendments' })
  expect(tocEntry('Revision Log')).toMatchObject({ kicker: null, label: 'Revision Log' })
})

test('anchorHeadings adds ids to h2s, keeps existing ids, dedupes, leaves text alone', () => {
  const html = '<p>Intro</p><h2>Article One &mdash; Name</h2><p>x</p><h2 class="a">Notes</h2><h2 id="keep">Kept</h2><h2>Notes</h2>'
  const r = anchorHeadings(html)
  expect(r.toc.map((t) => t.id)).toEqual(['sec-article-one-name', 'sec-notes', 'keep', 'sec-notes-2'])
  expect(r.toc[0]).toMatchObject({ kicker: 'Article One', label: 'Name' })
  expect(r.html).toContain('<h2 id="sec-article-one-name">Article One &mdash; Name</h2>')
  expect(r.html).toContain('<h2 class="a" id="sec-notes">Notes</h2>')
  expect(r.html).toContain('<h2 id="keep">Kept</h2>')
  expect(r.html.replace(/ id="[^"]*"/g, '')).toBe(html.replace(/ id="[^"]*"/g, ''))
})

// The fallback bodies' contents lists must match the headings they actually render.
for (const [name, Body, sections] of [['Bylaws', BylawsBody, BYLAWS_SECTIONS], ['Articles', ArticlesBody, ARTICLES_SECTIONS]] as const) {
  test(`${name} contents list matches its rendered <h2 id>s`, () => {
    const html = renderToStaticMarkup(createElement(Body))
    const ids = [...html.matchAll(/<h2[^>]*\sid="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toEqual(sections.map((s) => docAnchor(s)))
  })
}
