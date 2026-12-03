'use client'
import { useState, useTransition } from 'react'
import { addCompetitionAction } from '@/app/members/_actions/competition-actions'
import { Button, Field, Input } from '@/components/ui'

const EMPTY = { name: '', homepageUrl: '', registrationDeadline: '', shippingDeadline: '', resultsDate: '', bottlesRequired: '', shippingAddress: '', dropoffAddress: '' }
const GROUP = 'text-[11px] font-semibold uppercase tracking-widest text-foreground/40'

// "Add a competition" — collapsed behind a header button. The page header (a server-rendered
// node) is passed in as `children` so the trigger sits beside it and the form opens below it.
export function AddCompetitionForm({ children }: { children?: React.ReactNode }) {
  const [pending, start] = useTransition()
  const [f, setF] = useState({ ...EMPTY })
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">{children}</div>
        <Button size="sm" variant={open ? 'secondary' : 'primary'} className="shrink-0 mt-1" aria-expanded={open}
          onClick={() => { setOpen((o) => !o); setErr(null) }}>
          {open ? '✕ Close' : '+ Add comp'}
        </Button>
      </div>

      {open && (
        <form className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4 md:p-5 mb-8 -mt-2 space-y-3"
          onSubmit={(e) => {
            e.preventDefault(); setErr(null)
            if (!f.name || !f.homepageUrl || !f.registrationDeadline || !f.shippingDeadline || !f.shippingAddress || Number(f.bottlesRequired) < 1) {
              setErr('Name, homepage, both deadlines, bottles (≥1), and a shipping address are required.'); return
            }
            start(async () => {
              const r = await addCompetitionAction({
                name: f.name, homepageUrl: f.homepageUrl,
                registrationDeadline: new Date(f.registrationDeadline), shippingDeadline: new Date(f.shippingDeadline),
                resultsDate: f.resultsDate ? new Date(f.resultsDate) : null,
                bottlesRequired: Number(f.bottlesRequired), shippingAddress: f.shippingAddress,
                dropoffAddress: f.dropoffAddress || null,
              })
              if (!r.ok) setErr('Could not add — check the fields.')
              else { setF({ ...EMPTY }); setOpen(false) }
            })
          }}>
          <p className={GROUP}>🏆 The comp</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Name"><Input required placeholder="SHA Open 2026" value={f.name} onChange={set('name')} className="text-sm" /></Field>
            <Field label="Homepage URL"><Input required type="url" placeholder="https://…" value={f.homepageUrl} onChange={set('homepageUrl')} className="text-sm" /></Field>
          </div>
          <p className={`${GROUP} pt-1`}>📅 Dates & bottles</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Register by"><Input required type="date" value={f.registrationDeadline} onChange={set('registrationDeadline')} className="text-sm px-2!" /></Field>
            <Field label="Beer arrives by"><Input required type="date" value={f.shippingDeadline} onChange={set('shippingDeadline')} className="text-sm px-2!" /></Field>
            <Field label="Awards (optional)"><Input type="date" value={f.resultsDate} onChange={set('resultsDate')} className="text-sm px-2!" /></Field>
            <Field label="🍾 per entry"><Input required type="number" min={1} placeholder="2 or 3" value={f.bottlesRequired} onChange={set('bottlesRequired')} className="text-sm" /></Field>
          </div>
          <p className={`${GROUP} pt-1`}>📍 Where to send beer</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Shipping address"><Input required value={f.shippingAddress} onChange={set('shippingAddress')} className="text-sm" /></Field>
            <Field label="Drop-off address (optional)"><Input placeholder="e.g. Holly Springs" value={f.dropoffAddress} onChange={set('dropoffAddress')} className="text-sm" /></Field>
          </div>
          {err && <p className="text-sm text-red-400">{err}</p>}
          <div className="flex gap-2 pt-1">
            <Button disabled={pending} type="submit" size="sm">Add competition</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setOpen(false); setErr(null) }}>Cancel</Button>
          </div>
        </form>
      )}
    </>
  )
}
