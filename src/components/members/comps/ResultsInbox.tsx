'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import type { ResultsInbox as Inbox, CheckRow, InboxFinding } from '@/lib/results-scan/findings'
import {
  checkCompNowAction, setResultsUrlAction, assignFindingAction, dismissFindingAction, type CheckOutcome,
} from '@/app/members/_actions/results-actions'
import { SectionLabel, medalInfo } from '@/components/ui'
import { humanDate } from '@/lib/comp-format'
import { compHref } from './shared'

const REASON: Record<string, string> = { login: 'login', pdf: 'PDF', no_table: 'no results table', fetch_error: "page didn't load" }
const PILL = 'text-xs rounded-full border px-2.5 py-1 whitespace-nowrap disabled:opacity-50'

function outcomeText(o: CheckOutcome): string {
  if (!o.ok) return '⚠️ Check failed — refresh'
  if (o.status === 'found') return `✅ Found ${o.medals} medal${o.medals === 1 ? '' : 's'}`
  if (o.status === 'none') return '🔍 Read it — no Brusader medals listed'
  return `✋ Still can't read this page${o.reason ? ` (${REASON[o.reason] ?? o.reason})` : ''}`
}

const ICON: Record<CheckRow['state'], string> = { found: '✅', none: '🔍', manual: '✋', pending: '⏳', waiting: '⏳' }

// Dates arrive as ISO strings (RSC boundary) — humanDate() normalizes via new Date().
function checkLine(c: CheckRow): string {
  const checked = c.checkedAt ? ` · checked ${humanDate(c.checkedAt)}` : ''
  switch (c.state) {
    case 'found': return `${c.medals} medal${c.medals === 1 ? '' : 's'} found · ${c.confirmed} confirmed${checked}`
    case 'none': return `No Brusader medals listed${checked}`
    case 'manual': return `Manual · ${c.reasonText ?? 'unreadable'}`
    case 'waiting': return `Awards ${humanDate(c.awardsDate)} · checking nightly after`
    default: return 'Awards passed · checking tonight'
  }
}

function CheckItem({ c }: { c: CheckRow }) {
  const [pending, start] = useTransition()
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState(c.resultsUrl ?? '')
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null)
  const urlOk = /^https?:\/\/\S+$/i.test(url.trim())
  const showLink = c.state === 'manual' || !!c.resultsUrl

  return (
    <li className="p-3">
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden>{ICON[c.state]}</span>
        <div className="flex-1 min-w-0">
          <Link href={compHref(c.compId)} className="block text-sm font-medium hover:text-accent break-words">{c.compTitle}</Link>
          <p className="text-[11px] text-foreground/45">{checkLine(c)}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
          {c.state === 'found' && <a href={c.pageUrl} target="_blank" rel="noreferrer" className="text-xs text-accent">page ↗</a>}
          {showLink && (
            <button type="button" disabled={pending} onClick={() => setEditing((e) => !e)} aria-expanded={editing}
              className={`${PILL} border-accent/60 text-accent`}>📎 {c.resultsUrl ? 'Change' : 'Add'} results page</button>
          )}
          <button type="button" disabled={pending} onClick={() => start(async () => setOutcome(await checkCompNowAction(c.compId)))}
            className={`${PILL} border-[#3a3a3a]`}>{pending ? '…' : 'Check now'}</button>
        </div>
      </div>
      {editing && (
        <form className="mt-2.5 flex gap-2" onSubmit={(e) => {
          e.preventDefault()
          if (!urlOk) return
          start(async () => { const o = await setResultsUrlAction(c.compId, url.trim()); setOutcome(o); if (o.ok) setEditing(false) })
        }}>
          <input type="url" inputMode="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste the results page link"
            className="flex-1 min-w-0 rounded-xl bg-[#111] border border-[#3a3a3a] px-3 py-2 text-sm outline-none focus:border-accent/60" />
          <button type="submit" disabled={pending || !urlOk} className="rounded-xl bg-accent text-black font-semibold px-3 text-sm disabled:opacity-50">
            {pending ? '…' : 'Check it'}
          </button>
        </form>
      )}
      {outcome && <p role="status" className="mt-2 text-xs font-semibold">{outcomeText(outcome)}</p>}
    </li>
  )
}

function FindingItem({ f, roster, awaiting = false }: { f: InboxFinding; roster: Inbox['roster']; awaiting?: boolean }) {
  const [pending, start] = useTransition()
  const [who, setWho] = useState(f.bestGuessId ?? '')
  const [done, setDone] = useState<'assigned' | 'dismissed' | 'error' | null>(null)
  const m = medalInfo(f.result)
  const byId = new Map(roster.map((r) => [r.id, r.name]))
  const best = f.bestGuessId ? byId.get(f.bestGuessId) : null
  const guesses = f.candidateIds.filter((id) => byId.has(id))
  const others = roster.filter((r) => !guesses.includes(r.id))

  if (done === 'assigned' || done === 'dismissed') {
    return <li className="rounded-2xl border border-[#2c2c2c] p-3.5 text-center text-sm">
      {done === 'assigned' ? <span className="text-[#86efac] font-semibold">✓ {awaiting && who === f.bestGuessId ? 'Confirmed' : 'Assigned'}</span> : <span className="text-foreground/45">✕ Dismissed</span>}
    </li>
  }
  return (
    <li className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-3.5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="text-3xl leading-none">{m?.icon ?? '🏅'}</span>
        <div className="flex-1 min-w-0">
          <p className="font-semibold leading-tight break-words">{m?.label ?? f.result} · {f.beerName || f.style}</p>
          <p className="text-xs text-foreground/50 break-words">{f.compTitle}{f.style ? ` · ${f.style}` : ''}</p>
          <p className="text-xs mt-1 break-words">Page says: <span className="font-mono text-foreground/80">&ldquo;{f.brewerName}&rdquo; · {f.clubText}</span>
            {!awaiting && guesses.length === 0 && <> · <span className="text-red-300">⚠ not on roster</span></>}
            {' '}<a href={f.sourceUrl} target="_blank" rel="noreferrer" className="text-accent">↗</a></p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <select aria-label="Who is this?" value={who} onChange={(e) => setWho(e.target.value)} disabled={pending}
          className="flex-1 min-w-0 rounded-xl bg-[#111] border border-[#3a3a3a] px-3 py-2 text-sm">
          <option value="">{best ? `Who is this? — best guess: ${best}` : 'Who is this?'}</option>
          {guesses.length > 0 && <optgroup label="Best guesses">{guesses.map((id) => <option key={id} value={id}>{byId.get(id)}</option>)}</optgroup>}
          <optgroup label="Everyone">{others.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
        </select>
        <button type="button" disabled={pending || !who}
          onClick={() => start(async () => { const r = await assignFindingAction(f.id, who); setDone(r.ok ? 'assigned' : 'error') })}
          className="rounded-xl bg-accent text-black font-semibold px-3 text-sm disabled:opacity-50">{awaiting && who === f.bestGuessId ? '✓ Confirm' : 'Assign'}</button>
        <button type="button" disabled={pending} title="Not a Brusader / ignore" aria-label="Dismiss — not a Brusader"
          onClick={() => start(async () => { const r = await dismissFindingAction(f.id); setDone(r.ok ? 'dismissed' : 'error') })}
          className="rounded-xl border border-[#3a3a3a] text-foreground/60 px-3 text-sm disabled:opacity-50">✕</button>
      </div>
      {done === 'error' && <p className="mt-2 text-xs text-red-400">Couldn’t save — refresh and try again.</p>}
    </li>
  )
}

// Officer tab → Results inbox: per-comp check status, found medals still waiting on their member (board can confirm or reassign), and findings no one could be tied to.
export function ResultsInbox({ inbox }: { inbox: Inbox }) {
  return (
    <section className="mb-10">
      <SectionLabel icon="🔎">Results checks</SectionLabel>
      {inbox.checks.length === 0 ? (
        <p className="text-sm text-foreground/45">No comps with awards in the last 60 days.</p>
      ) : (
        <ul className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] divide-y divide-[#2c2c2c]">
          {inbox.checks.map((c) => <CheckItem key={c.compId} c={c} />)}
        </ul>
      )}
      {inbox.awaiting.length > 0 && (
        <div className="mt-7">
          <SectionLabel icon="🏅">Found · waiting on member · {inbox.awaiting.length}</SectionLabel>
          <ul className="space-y-2.5">
            {inbox.awaiting.map((f) => <FindingItem key={f.id} f={f} roster={inbox.roster} awaiting />)}
          </ul>
        </div>
      )}
      <div className="mt-7">
        <SectionLabel icon="📥">Needs a person · {inbox.unresolved.length}</SectionLabel>
        {inbox.unresolved.length === 0 ? (
          <p className="text-sm text-foreground/45">✓ Nothing to sort.</p>
        ) : (
          <ul className="space-y-2.5">
            {inbox.unresolved.map((f) => <FindingItem key={f.id} f={f} roster={inbox.roster} />)}
          </ul>
        )}
      </div>
    </section>
  )
}
