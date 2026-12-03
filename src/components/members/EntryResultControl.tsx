'use client'
import { useState, useTransition } from 'react'
import { editEntryAction } from '@/app/members/_actions/competition-actions'
import { Button, Field, Input, MedalBadge, RESULTS, Select, medalInfo } from '@/components/ui'

// An entry's competition result (medal + judges' score). Shows the MedalBadge; when
// `canEdit` (the entry's owner or board, and the comp is past its shipping deadline —
// the server re-checks all of that) a small inline editor sets / clears it.
export function EntryResultControl({ entryId, result, score, canEdit, className = '' }: {
  entryId: string; result: string | null; score: number | null; canEdit: boolean; className?: string
}) {
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [draft, setDraft] = useState({ result: result ?? '', score: score == null ? '' : String(score) })
  const has = result != null || score != null

  if (!open) {
    return (
      <span className={`inline-flex items-center gap-1.5 ${className}`}>
        <MedalBadge result={result} score={score} />
        {canEdit && (
          <button type="button" onClick={() => { setDraft({ result: result ?? '', score: score == null ? '' : String(score) }); setErr(null); setOpen(true) }}
            aria-label={has ? 'Edit result' : 'Add result'}
            className={has ? 'text-foreground/40 hover:text-accent text-xs px-1' : 'rounded-full border border-dashed border-border/70 text-foreground/55 hover:text-accent hover:border-accent/50 px-2 py-0.5 text-[11px]'}>
            {has ? '✎' : '🏅 Add result'}
          </button>
        )}
      </span>
    )
  }

  const scoreNum = draft.score.trim() === '' ? null : Number(draft.score)
  const scoreBad = scoreNum != null && (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 50)

  function save() {
    if (scoreBad) { setErr('Score must be 0–50.'); return }
    setErr(null)
    start(async () => {
      const r = await editEntryAction(entryId, { result: draft.result || null, score: scoreNum })
      if (r.ok) setOpen(false)
      else setErr(r.reason === 'forbidden' ? 'Not allowed.' : 'Could not save — results open after the beer-arrives deadline.')
    })
  }

  return (
    <div className="w-full basis-full mt-2 rounded-xl border border-border/60 bg-background/40 p-3">
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <Field label="Result">
          <Select value={draft.result} onChange={(e) => setDraft({ ...draft, result: e.target.value })} className="text-sm">
            <option value="">— None —</option>
            {RESULTS.map((k) => { const m = medalInfo(k)!; return <option key={k} value={k}>{m.icon} {m.label}</option> })}
          </Select>
        </Field>
        <Field label="Score">
          <Input type="number" inputMode="decimal" min={0} max={50} step={0.5} placeholder="0–50" value={draft.score}
            onChange={(e) => setDraft({ ...draft, score: e.target.value })} className="text-sm" aria-invalid={scoreBad} />
        </Field>
      </div>
      {err && <p className="mt-2 text-xs text-red-400">{err}</p>}
      <div className="flex gap-2 mt-2.5">
        <Button size="sm" disabled={pending || scoreBad} onClick={save}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  )
}
