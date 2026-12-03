'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import type { MyFindingView, ManualNudge } from '@/lib/results-scan/findings'
import { confirmFindingAction, rejectFindingAction } from '@/app/members/_actions/results-actions'
import { medalInfo } from '@/components/ui'
import { compHref } from './shared'

// "🏅 We found N medals for you!" — medals the nightly results check matched to the viewer.
// Site-only (no DM/email). Nothing counts until they tap ✓ (the server re-checks ownership).
export function FoundMedals({ findings }: { findings: MyFindingView[] }) {
  const [done, setDone] = useState<Record<string, 'saved' | 'sent' | 'error'>>({})
  const [pending, start] = useTransition()
  if (findings.length === 0) return null
  const open = findings.filter((f) => done[f.id] !== 'saved' && done[f.id] !== 'sent').length

  function act(id: string, fn: (id: string) => Promise<{ ok: boolean }>, ok: 'saved' | 'sent') {
    start(async () => {
      const r = await fn(id)
      setDone((d) => ({ ...d, [id]: r.ok ? ok : 'error' }))
    })
  }

  return (
    <section aria-label="Medals found for you" className="rounded-2xl border-2 border-[#ffd34d]/50 p-4 bg-[linear-gradient(135deg,rgba(255,211,77,0.14),rgba(255,149,0,0.06))]">
      <div className="flex items-center gap-3">
        <span aria-hidden className="text-4xl">🏅</span>
        <div>
          <p className="font-bold text-lg leading-tight">
            {open > 0 ? `We found ${open} medal${open === 1 ? '' : 's'} for you!` : 'All sorted — nice work! 🎉'}
          </p>
          <p className="text-xs text-foreground/55">From the results pages · tap to confirm</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {findings.map((f) => {
          const m = medalInfo(f.result)
          const state = done[f.id]
          if (state === 'saved' || state === 'sent') {
            return (
              <li key={f.id} className="rounded-xl bg-[#161616] border border-[#2c2c2c] p-3.5">
                {state === 'saved'
                  ? <p className="text-center text-[#86efac] font-semibold py-1">✓ Saved — nice work! 🎉</p>
                  : <p className="text-center text-foreground/45 text-sm py-1">Sent to the board to sort out</p>}
              </li>
            )
          }
          return (
            <li key={f.id} className={`rounded-xl bg-[#161616] p-3.5 border ${f.matchesEntry ? 'border-[#2c2c2c]' : 'border-dashed border-accent/50'}`}>
              <div className="flex items-start gap-3">
                <span aria-hidden className="text-3xl leading-none">{m?.icon ?? '🏅'}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold leading-tight break-words">{m?.label ?? 'Medal'} · {f.beerName || f.style}</p>
                  <p className="text-xs text-foreground/50 mt-0.5 break-words">
                    <Link href={compHref(f.compId)} className="hover:text-accent">{f.compTitle}</Link>{f.style ? ` · ${f.style}` : ''}
                  </p>
                  {f.matchesEntry ? (
                    <span className="inline-flex mt-1.5 items-center gap-1 rounded-full bg-[#4ade80]/10 text-[#86efac] border border-[#4ade80]/40 px-2 py-0.5 text-[10px] font-semibold">🔗 Matches your logged beer</span>
                  ) : (
                    <span className="inline-flex mt-1.5 items-center gap-1 rounded-full bg-accent/10 text-accent border border-accent/40 px-2 py-0.5 text-[10px] font-semibold">＋ Not in your beers yet</span>
                  )}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                <button type="button" disabled={pending} onClick={() => act(f.id, confirmFindingAction, 'saved')}
                  className="rounded-xl bg-accent hover:bg-accent-hover text-black font-bold py-2.5 disabled:opacity-50">
                  {f.matchesEntry ? '✓ That’s mine' : '✓ Add it + the medal'}
                </button>
                <button type="button" disabled={pending} onClick={() => act(f.id, rejectFindingAction, 'sent')}
                  className="rounded-xl border border-[#3a3a3a] text-foreground/60 hover:text-foreground px-3 text-sm disabled:opacity-50">Not mine</button>
              </div>
              {state === 'error' && <p className="mt-2 text-xs text-red-400">Couldn’t save — refresh and try again.</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// "Results are out for X — 🏅 add yours" for comps the robot couldn't read.
export function ResultsNudges({ nudges }: { nudges: ManualNudge[] }) {
  if (nudges.length === 0) return null
  return (
    <ul className="space-y-2">
      {nudges.map((n) => (
        <li key={n.compId}>
          <Link href={`${compHref(n.compId)}#your-beers`}
            className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/[0.06] hover:bg-accent/[0.1] transition-colors px-4 py-3">
            <span aria-hidden className="text-xl">🏆</span>
            <span className="min-w-0 text-sm">Results are out for <b className="font-semibold">{n.compTitle}</b> — <span className="text-accent font-semibold">🏅 add yours</span></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
