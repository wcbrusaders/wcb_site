'use client'
import { useEffect, useState } from 'react'
import type { EntryChannel, BrewerChoices, BrewerOption } from '@/lib/competitions'
import type { PastBeerChip } from '@/lib/comp-format'
import { addEntryAction } from '@/app/members/_actions/competition-actions'
import { Badge, medalInfo } from '@/components/ui'
import { STYLE_COLOR } from './shared'

export const CHANNELS: { v: EntryChannel; label: string; sub: string; icon: string }[] = [
  { v: 'club_ship', label: 'Club ships', sub: 'Drop bottles with us', icon: '🚚' },
  { v: 'self_ship', label: 'I ship it', sub: 'Mail it myself', icon: '📮' },
  { v: 'dropoff', label: 'I drop off', sub: 'At the comp', icon: '📍' },
]
const EMPTY = { beerName: '', style: '', channel: 'club_ship' as EntryChannel, registered: false }
const BIG_INPUT = 'w-full rounded-xl border border-border bg-background/60 px-4 py-3 text-base outline-none focus:border-accent/60 transition-colors'

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      <p className="flex items-center gap-2.5 font-semibold">
        <span className="w-7 h-7 rounded-full bg-accent text-black grid place-items-center text-sm font-bold shrink-0">{n}</span>{title}
      </p>
      <div className="mt-3">{children}</div>
    </div>
  )
}

// Compact "Brewer" choice: Me (default) · partner chip(s) · board-only searchable roster picker.
// Options come from the server (brewerChoices); addEntryAction re-checks who may log for whom.
function BrewerPicker({ brewers, value, onChange }: { brewers: BrewerChoices; value: BrewerOption | null; onChange: (b: BrewerOption | null) => void }) {
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${on ? 'border-accent bg-accent/10 text-accent' : 'border-border/60 text-foreground/65 hover:border-accent/50'}`
  const isPartner = !!value && brewers.partners.some((p) => p.id === value.id)
  const needle = q.trim().toLowerCase()
  const matches = needle ? brewers.others.filter((m) => m.name.toLowerCase().includes(needle)).slice(0, 8) : []
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45 mb-1.5">Brewer</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!value} onClick={() => { onChange(null); setSearching(false) }} className={chip(!value)}>🙋 Me</button>
        {brewers.partners.map((p) => (
          <button key={p.id} type="button" aria-pressed={value?.id === p.id} onClick={() => { onChange(p); setSearching(false) }} className={chip(value?.id === p.id)}>👥 {p.name}</button>
        ))}
        {value && !isPartner && <span className={chip(true)} aria-live="polite">👤 {value.name}</span>}
        {brewers.others.length > 0 && !searching && (
          <button type="button" onClick={() => { setSearching(true); setQ('') }} className={chip(false)}>🔍 Someone else…</button>
        )}
      </div>
      {searching && (
        <div className="mt-2">
          <input autoFocus aria-label="Search members" placeholder="Search members…" value={q} onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-xl border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-accent/60" />
          {needle && (
            <ul className="mt-1.5 rounded-xl border border-border/60 divide-y divide-border/40 overflow-hidden">
              {matches.length === 0 && <li className="px-3 py-2 text-sm text-foreground/45">No match</li>}
              {matches.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => { onChange(m); setSearching(false); setQ('') }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-accent/10">{m.name}</button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setSearching(false)} className="mt-1 text-xs text-foreground/45 hover:text-foreground">Cancel</button>
        </div>
      )}
    </div>
  )
}

// Visual "Add a beer" flow (detail page → Your beers). Collapsed: a big dashed button.
// Open: live preview card → 1 which beer (re-enter chips + inputs) → 2 how it gets there →
// 3 registered? → Add beer. Same addEntryAction payload as before.
export function AddBeerFlow({ compId, homepageUrl, pastBeers, brewers = { partners: [], others: [] }, pending, run }: {
  compId: string; homepageUrl: string | null; pastBeers: PastBeerChip[]; brewers?: BrewerChoices
  pending: boolean; run: (fn: () => Promise<{ ok: boolean }>) => void
}) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState(EMPTY)
  // null = Me (the default). Only shown when the viewer may log for someone else.
  const [brewer, setBrewer] = useState<BrewerOption | null>(null)
  const canPickBrewer = brewers.partners.length > 0 || brewers.others.length > 0

  // "Add my beer →" CTAs link to #add-beer: open the flow on arrival (cross-page nav) and on
  // same-page clicks (Next <Link> uses pushState, which fires no hashchange).
  useEffect(() => {
    const reveal = () => {
      setOpen(true)
      requestAnimationFrame(() => document.getElementById('add-beer')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
    if (window.location.hash === '#add-beer') reveal()
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href$="#add-beer"]')
      if (a) reveal()
    }
    const onHash = () => { if (window.location.hash === '#add-beer') reveal() }
    window.addEventListener('hashchange', onHash)
    document.addEventListener('click', onClick)
    return () => { window.removeEventListener('hashchange', onHash); document.removeEventListener('click', onClick) }
  }, [])
  const ch = CHANNELS.find((c) => c.v === d.channel)!
  const ready = !!d.beerName.trim() && !!d.style.trim()

  if (!open) {
    return (
      <button id="add-beer" type="button" disabled={pending} onClick={() => setOpen(true)}
        className="scroll-mt-24 mt-3 w-full rounded-2xl border-2 border-dashed border-accent/60 py-4 text-accent font-semibold hover:bg-accent/[0.06] transition-colors disabled:opacity-50">
        🍺 + Add a beer
      </button>
    )
  }

  const close = () => { setOpen(false); setD(EMPTY); setBrewer(null) }
  return (
    <div id="add-beer" className="scroll-mt-24 mt-3 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4">
      {canPickBrewer && <div className="mb-4"><BrewerPicker brewers={brewers} value={brewer} onChange={setBrewer} /></div>}
      {/* Live preview */}
      <div className="rounded-2xl border-2 border-accent/60 bg-accent/[0.05] p-4" aria-live="polite">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-accent">Preview</p>
        <p className={`mt-1 font-semibold leading-snug break-words ${d.beerName.trim() ? '' : 'text-foreground/35'}`}>{d.beerName.trim() || 'Your beer name'}</p>
        {brewer && <p className="mt-0.5 text-xs text-foreground/60">Brewer: <b className="font-semibold text-foreground/85">{brewer.name}</b></p>}
        <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
          {d.style.trim() ? <Badge color={STYLE_COLOR}>{d.style.trim()}</Badge> : <Badge color="#6b7280">Style</Badge>}
          <span className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5 text-[11px] font-semibold text-foreground/70">
            <span aria-hidden>{ch.icon}</span>{ch.label}
          </span>
          {d.registered && <span className="inline-flex items-center gap-1 rounded-full border border-[#4ade80]/40 bg-[#4ade80]/10 px-2 py-0.5 text-[11px] font-semibold text-[#86efac]">✓ Registered</span>}
        </div>
      </div>

      <Step n={1} title="Which beer?">
        {pastBeers.length > 0 && (
          <>
            <p className="text-xs text-foreground/50 mb-2">Re-enter one of yours</p>
            <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
              {pastBeers.map((b) => {
                const m = medalInfo(b.medal)
                const on = d.beerName === b.beerName && d.style === b.style
                return (
                  <button key={`${b.beerName}|${b.style}`} type="button" onClick={() => setD({ ...d, beerName: b.beerName, style: b.style })} aria-pressed={on}
                    className={`snap-start shrink-0 max-w-[12rem] text-left rounded-xl border px-3 py-2 transition-colors ${on ? 'border-accent bg-accent/10' : 'border-border/60 hover:border-accent/50'}`}>
                    <span className="block text-sm font-bold truncate">{m && <span aria-label={m.label}>{m.icon} </span>}{b.beerName}</span>
                    <span className="block text-[11px] text-foreground/50 truncate">{b.style}</span>
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-foreground/50 mt-2 mb-2">…or a new one</p>
          </>
        )}
        <div className="space-y-2">
          <input aria-label="Beer name" placeholder="Beer name — e.g. Hazy Daze" value={d.beerName} onChange={(e) => setD({ ...d, beerName: e.target.value })} className={BIG_INPUT} />
          <input aria-label="Style" placeholder="Style — e.g. 21C Hazy IPA" value={d.style} onChange={(e) => setD({ ...d, style: e.target.value })} className={BIG_INPUT} />
        </div>
      </Step>

      <Step n={2} title="How does it get there?">
        <div className="grid grid-cols-3 gap-2">
          {CHANNELS.map((c) => {
            const on = d.channel === c.v
            return (
              <button key={c.v} type="button" aria-pressed={on} onClick={() => setD({ ...d, channel: c.v })}
                className={`rounded-2xl border-2 px-1.5 py-3 flex flex-col items-center text-center transition-colors ${on ? 'border-accent bg-accent/10' : 'border-border/60 hover:border-accent/40'}`}>
                <span aria-hidden className="text-3xl leading-none">{c.icon}</span>
                <span className={`mt-1.5 text-sm font-bold ${on ? 'text-accent' : ''}`}>{c.label}</span>
                <span className="text-[10px] text-foreground/50 leading-tight mt-0.5">{c.sub}</span>
              </button>
            )
          })}
        </div>
      </Step>

      <Step n={3} title="Registered on the comp site?">
        <div className="grid grid-cols-2 gap-2">
          {([[true, '✓ Yes, done'], [false, '○ Not yet']] as const).map(([v, label]) => {
            const on = d.registered === v
            return (
              <button key={String(v)} type="button" aria-pressed={on} onClick={() => setD({ ...d, registered: v })}
                className={`rounded-2xl border-2 py-3 font-semibold transition-colors ${on
                  ? (v ? 'border-[#4ade80]/70 bg-[#4ade80]/10 text-[#86efac]' : 'border-accent bg-accent/10 text-accent')
                  : 'border-border/60 text-foreground/60 hover:border-accent/40'}`}>{label}</button>
            )
          })}
        </div>
        {homepageUrl && <a href={homepageUrl} target="_blank" rel="noreferrer" className="inline-block mt-2.5 text-sm text-accent hover:underline">Open comp site to register ↗</a>}
      </Step>

      <button type="button" disabled={pending || !ready}
        onClick={() => run(async () => { const r = await addEntryAction(compId, d, brewer?.id ?? null); if (r.ok) close(); return r })}
        className="mt-6 w-full rounded-xl bg-accent hover:bg-accent-hover text-black font-bold py-3.5 disabled:opacity-40 transition-colors">
        Add beer
      </button>
      <button type="button" onClick={close} className="mt-2 w-full text-sm text-foreground/50 hover:text-foreground py-1.5">Cancel</button>
    </div>
  )
}
