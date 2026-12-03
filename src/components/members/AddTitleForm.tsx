'use client'
import { useState, useTransition, type ChangeEvent } from 'react'
import { addTitleAction } from '@/app/members/_actions/lending-actions'
import { EQUIPMENT_SUBCATEGORIES, type Condition } from '@/lib/lending'
import { Button, Field, Input, Select } from '@/components/ui'

type FormState = {
  title: string
  author: string
  isbn: string
  description: string
  notes: string
  copies: number
  initialCondition: Condition
  subcategory: string
}

const INITIAL: FormState = { title: '', author: '', isbn: '', description: '', notes: '', copies: 1, initialCondition: 'New', subcategory: 'Other' }

// "Add a book / add gear" — open contribution (any member). Collapsed behind a header button
// (same pattern as AddCompetitionForm): the server-rendered page header is passed in as
// `children` so the trigger sits beside it and the form opens below it. The submit path is
// unchanged; the form stays open after an add so several items can be entered in a row.
export function AddTitleForm({ category, children }: { category: 'book' | 'equipment'; children?: React.ReactNode }) {
  const [pending, start] = useTransition()
  const [f, setF] = useState<FormState>(INITIAL)
  const [open, setOpen] = useState(false)
  const set = (k: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const noun = category === 'book' ? 'book' : 'gear'
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">{children}</div>
        <Button size="sm" variant={open ? 'secondary' : 'primary'} className="shrink-0 mt-1 min-h-9" aria-expanded={open}
          onClick={() => setOpen((o) => !o)}>
          {open ? '✕ Close' : `+ Add ${noun}`}
        </Button>
      </div>

      {open && (
        <form className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4 md:p-5 mb-8 -mt-2 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            start(async () => {
              await addTitleAction({
                category, title: f.title, description: f.description || undefined,
                author: category === 'book' ? (f.author || undefined) : undefined,
                isbn: category === 'book' ? (f.isbn || undefined) : undefined,
                notes: category === 'equipment' ? (f.notes || undefined) : undefined,
                copies: Number(f.copies) || 1,
                initialCondition: category === 'equipment' ? f.initialCondition : undefined,
                subcategory: category === 'equipment' ? f.subcategory : undefined,
              })
              setF({ ...f, title: '', author: '', isbn: '', description: '', notes: '' })
            })
          }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={category === 'book' ? '📖 Title' : '🧰 Name'}><Input required placeholder="Title" value={f.title} onChange={set('title')} /></Field>
            {category === 'book' && <Field label="✍️ Author"><Input placeholder="Author" value={f.author} onChange={set('author')} /></Field>}
            {category === 'book' && <Field label="🔢 ISBN"><Input placeholder="ISBN (for cover)" value={f.isbn} onChange={set('isbn')} /></Field>}
            <Field label="📝 Description"><Input placeholder="Description" value={f.description} onChange={set('description')} /></Field>
            {category === 'equipment' && <Field label="🗒️ Notes"><Input placeholder="Notes" value={f.notes} onChange={set('notes')} /></Field>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="# copies"><Input type="number" min={1} value={f.copies} onChange={set('copies')} /></Field>
            {category === 'equipment' && (
              <Field label="Condition">
                <Select value={f.initialCondition} onChange={set('initialCondition')} className="text-sm">
                  {(['New', 'Good', 'Fair', 'Poor', 'Damaged'] as const).map(c => <option key={c}>{c}</option>)}
                </Select>
              </Field>
            )}
            {category === 'equipment' && (
              <div className="col-span-2">
                <Field label="Category">
                  <Select value={f.subcategory} onChange={set('subcategory')} className="text-sm">
                    {EQUIPMENT_SUBCATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </Field>
              </div>
            )}
          </div>
          <div className="flex gap-2 pt-1">
            <Button disabled={pending} type="submit" className="min-h-11">Add</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </>
  )
}
