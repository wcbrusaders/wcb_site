'use client'
import type { EntryChannel } from '@/lib/competitions'
import { editEntryAction } from '@/app/members/_actions/competition-actions'
import { CHANNELS } from './AddBeerFlow'
import { useRun } from './useRun'

// Switch how an entry's bottles get to the comp (club ships / I ship it / drop-off). Owner, their Dual
// partner, or the board — the server (editEntry) re-checks who may change it.
export function ChannelPicker({ entryId, channel, compact = false }: { entryId: string; channel: string; compact?: boolean }) {
  const { pending, err, run } = useRun()
  return (
    <div className={compact ? 'inline-flex items-center gap-1 flex-wrap' : 'mt-3'}>
      {!compact && <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45 mb-1.5">How it gets there</p>}
      <div role="radiogroup" aria-label="Shipping method" className="inline-flex flex-wrap gap-1.5">
        {CHANNELS.map((c) => {
          const on = channel === c.v
          return (
            <button key={c.v} type="button" role="radio" aria-checked={on} disabled={pending || on}
              onClick={() => run(() => editEntryAction(entryId, { channel: c.v as EntryChannel }))}
              className={`rounded-full border ${compact ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'} transition-colors disabled:cursor-default ${
                on ? 'border-accent bg-accent/15 text-foreground font-semibold' : 'border-border/60 text-foreground/55 hover:border-accent/60 hover:text-foreground disabled:opacity-50'}`}>
              <span aria-hidden>{c.icon}</span> {c.label}
            </button>
          )
        })}
      </div>
      {err && <p className="mt-1 text-xs text-red-400">{err}</p>}
    </div>
  )
}
