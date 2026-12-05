'use client'
import type { CompEntryView, BrewerChoices } from '@/lib/competitions'
import type { PastBeerChip } from '@/lib/comp-format'
import { editEntryAction, deleteEntryAction } from '@/app/members/_actions/competition-actions'
import { EntryResultControl } from '@/components/members/EntryResultControl'
import { Badge } from '@/components/ui'
import { STYLE_COLOR } from './shared'
import { AddBeerFlow } from './AddBeerFlow'
import { ChannelPicker } from './ChannelPicker'
import { useRun } from './useRun'

type StepState = 'done' | 'next' | 'future'
const STEP_CLS: Record<StepState, string> = {
  done: 'border-[#4ade80]/40 bg-[#4ade80]/10 text-[#86efac]',
  next: 'border-dashed border-accent/70 text-accent',
  future: 'border-border/50 text-foreground/45',
}

// One big status button (or static cell when onClick is absent). Icon + word, never color alone.
function StepCell({ state, label, icon, onClick, disabled, title }: { state: StepState; label: string; icon: string; onClick?: () => void; disabled?: boolean; title?: string }) {
  const body = (
    <>
      <span aria-hidden className="text-lg leading-none">{state === 'done' ? '✓' : icon}</span>
      <span className="text-[11px] font-semibold mt-1">{label}</span>
      <span className="text-[10px] opacity-70">{state === 'done' ? 'done' : '○'}</span>
    </>
  )
  const cls = `flex flex-col items-center justify-center rounded-xl border px-1 py-2.5 min-h-[4.25rem] ${STEP_CLS[state]}`
  if (!onClick) return <div className={cls}>{body}</div>
  return <button type="button" onClick={onClick} disabled={disabled} aria-pressed={state === 'done'} title={title}
    className={`${cls} hover:border-accent transition-colors disabled:opacity-50`}>{body}</button>
}

// "Your beers" on the detail page: my entries with tap-to-toggle Registered / Bottled, the
// shipped step (derived from the club shipment / channel), delete, and the result control
// once results open; plus the visual "+ Add a beer" flow (active comps only).
// partnerEntries = my Dual partner's beers in this comp: I may tick Registered / Bottled and
// remove them (server re-checks the partner link); their result stays theirs to report.
export function MyBeers({ compId, homepageUrl, pastBeers, entries, partnerEntries = [], brewers = { partners: [], others: [] }, isPast, canReport, shipped, delivered, foundOn = {} }: {
  compId: string; homepageUrl: string | null; pastBeers: PastBeerChip[]
  entries: CompEntryView[]; partnerEntries?: CompEntryView[]; brewers?: BrewerChoices
  isPast: boolean; canReport: boolean; shipped: boolean; delivered: boolean
  /** entryId → results page URL where the medal was found (confirmed findings only). */
  foundOn?: Record<string, string>
}) {
  const { pending, err, run } = useRun()

  function steps(e: CompEntryView) {
    const third = e.channel === 'club_ship'
      ? { done: shipped, label: delivered ? 'Delivered' : 'Shipped', icon: '🚚' }
      : e.channel === 'self_ship' ? { done: false, label: 'I ship it', icon: '📮' } : { done: false, label: 'Drop-off', icon: '📍' }
    const done = [e.registered, e.bottled, third.done]
    const firstOpen = done.findIndex((d) => !d)
    const st = (i: number): StepState => (done[i] ? 'done' : i === firstOpen ? 'next' : 'future')
    return { st, third }
  }

  return (
    <div>
      {entries.length + partnerEntries.length > 0 && (
        <ul className="space-y-3">
          {[...entries.map((e) => ({ e, mine: true })), ...partnerEntries.map((e) => ({ e, mine: false }))].map(({ e, mine }) => {
            const { st, third } = steps(e)
            return (
              <li key={e.id} className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug break-words">{e.beerName}</p>
                    <div className="mt-1"><Badge color={STYLE_COLOR}>{e.style}</Badge></div>
                    {!mine && <p className="mt-1 text-xs text-foreground/50"><span aria-hidden>👥</span> Brewer: <b className="font-semibold text-foreground/70">{e.memberName ?? 'Partner'}</b></p>}
                  </div>
                  <button type="button" aria-label={`Remove ${e.beerName}`} title="Remove entry" disabled={pending}
                    onClick={() => { if (confirm(`Remove "${e.beerName}"?`)) run(() => deleteEntryAction(e.id)) }}
                    className="shrink-0 text-foreground/35 hover:text-red-400 text-sm px-1.5 py-1 disabled:opacity-50">🗑</button>
                </div>
                {!isPast && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <StepCell state={st(0)} icon="📝" label="Registered" disabled={pending}
                      title={e.registered ? 'Tap to mark not registered' : 'Tap to mark registered'}
                      onClick={() => run(() => editEntryAction(e.id, { registered: !e.registered }))} />
                    <StepCell state={st(1)} icon="🍾" label="Bottled" disabled={pending}
                      title={e.bottled ? 'Tap to mark not bottled' : 'Tap to mark bottled'}
                      onClick={() => run(() => editEntryAction(e.id, { bottled: !e.bottled }))} />
                    <StepCell state={st(2)} icon={third.icon} label={third.label} />
                  </div>
                )}
                {!isPast && !(e.channel === 'club_ship' && shipped) && <ChannelPicker entryId={e.id} channel={e.channel} />}
                {((mine && canReport) || e.result || e.score != null) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    <EntryResultControl entryId={e.id} result={e.result} score={e.score} canEdit={mine && canReport} />
                  </div>
                )}
                {e.result && foundOn[e.id] && (
                  <a href={foundOn[e.id]} target="_blank" rel="noreferrer" className="block mt-2 text-[11px] text-foreground/40 hover:text-accent">🔎 Found on results page ↗</a>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {entries.length === 0 && partnerEntries.length === 0 && isPast && <p className="text-sm text-foreground/45">You didn&apos;t enter this one.</p>}

      {!isPast && <AddBeerFlow compId={compId} homepageUrl={homepageUrl} pastBeers={pastBeers} brewers={brewers} pending={pending} run={run} />}
      {err && <p className="mt-2 text-sm text-red-400">{err}</p>}
    </div>
  )
}
