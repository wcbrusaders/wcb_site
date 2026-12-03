'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { MemberCompView } from '@/lib/competitions'
import { mapsUrl } from '@/lib/competitions'
import { nextAction, compSteps, humanDate, dayDate, daysUntil, compTitle } from '@/lib/comp-format'
import { deleteCompetitionAction, setCompDatesAction, editCompetitionAction } from '@/app/members/_actions/competition-actions'
import { Button, Field, Input, Stepper, relLabel } from '@/components/ui'
import { PANEL, CtaBar, actionDays, nextUrgency } from './shared'
import { useRun } from './useRun'

const STEP_ICON = { register: '📝', arrives: '📦', awards: '🏆' } as const
const CHIP = 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap'

// Detail-page hero (client island: the ⋯ menu + edit panels need state). Name ↗, a big
// "Next up" banner (same nextAction as the tiles), the milestone Stepper, then chips.
// `nowMs` is server-supplied so the countdown matches between server render and hydration.
export function CompHero({ comp, viewerIsBoard, viewerId, nowMs }: { comp: MemberCompView; viewerIsBoard: boolean; viewerId: string; nowMs: number }) {
  const router = useRouter()
  const { pending, err, run } = useRun()
  const now = new Date(nowMs)
  const [menuOpen, setMenuOpen] = useState(false)

  // Dates may arrive as ISO strings across the RSC boundary — normalize via new Date()
  const ymd = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '')
  const currentDates = { reg: ymd(comp.registrationDeadline), ship: ymd(comp.shippingDeadline), awards: ymd(comp.resultsDate) }
  const [editingDates, setEditingDates] = useState(false)
  const [datesDraft, setDatesDraft] = useState(currentDates)
  function saveDates() {
    // send only what changed; registration/delivery can't be blank, awards blank = clear
    const patch: { registrationDeadline?: string; shippingDeadline?: string; resultsDate?: string | null } = {}
    if (datesDraft.reg !== currentDates.reg) patch.registrationDeadline = datesDraft.reg
    if (datesDraft.ship !== currentDates.ship) patch.shippingDeadline = datesDraft.ship
    if (datesDraft.awards !== currentDates.awards) patch.resultsDate = datesDraft.awards || null
    setEditingDates(false)
    if (Object.keys(patch).length) run(() => setCompDatesAction(comp.id, patch))
  }
  const currentDetails = { name: comp.name, homepageUrl: comp.homepageUrl, bottlesRequired: String(comp.bottlesRequired), shippingAddress: comp.shippingAddress, dropoffAddress: comp.dropoffAddress ?? '' }
  const [editingDetails, setEditingDetails] = useState(false)
  const [detailsDraft, setDetailsDraft] = useState(currentDetails)
  function saveDetails() {
    const patch: Record<string, string | number | null> = {}
    for (const k of Object.keys(currentDetails) as (keyof typeof currentDetails)[]) {
      if (detailsDraft[k] !== currentDetails[k]) patch[k] = k === 'bottlesRequired' ? Number(detailsDraft[k]) : (k === 'dropoffAddress' ? (detailsDraft[k] || null) : detailsDraft[k])
    }
    setEditingDetails(false)
    if (Object.keys(patch).length) run(() => editCompetitionAction(comp.id, patch))
  }
  function deleteComp() {
    if (!confirm(`Delete "${compTitle(comp.name, comp.shippingDeadline)}" and all its entries and recorded contributions?`)) return
    run(async () => { const r = await deleteCompetitionAction(comp.id); if (r.ok) router.push('/members/competitions'); return r })
  }

  const canEditComp = viewerIsBoard || comp.addedById === viewerId
  const action = nextAction(comp, comp.myEntries, now)
  const days = actionDays(action, nowMs)
  const u = nextUrgency(days)
  const steps = compSteps(comp, now)
  const menuItem = 'block w-full text-left px-3 py-2 text-sm text-foreground/80 hover:bg-white/[0.06]'

  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-accent font-semibold tracking-widest uppercase text-[11px]">🏆 Competition{comp.isPast ? ' · 🏁 Archived' : ''}</p>
          <a href={comp.homepageUrl} target="_blank" rel="noreferrer" className="mt-1 block text-2xl md:text-3xl font-bold leading-tight hover:text-accent break-words">
            {compTitle(comp.name, comp.shippingDeadline)}{' '}<span className="text-foreground/30 font-normal text-lg">↗</span>
          </a>
        </div>
        {canEditComp && (
          <div className="relative shrink-0">
            <button aria-label="Competition actions" aria-expanded={menuOpen} disabled={pending} onClick={() => setMenuOpen((o) => !o)}
              className="text-foreground/50 hover:text-foreground px-3 py-1.5 rounded-lg border border-border/50 text-sm leading-none">⋯</button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 z-10 rounded-lg border border-border bg-card-bg shadow-lg py-1 min-w-[10rem]">
                <button disabled={pending} onClick={() => { setMenuOpen(false); setDatesDraft(currentDates); setEditingDates(true) }} className={menuItem}>📅 Edit dates</button>
                <button disabled={pending} onClick={() => { setMenuOpen(false); setDetailsDraft(currentDetails); setEditingDetails(true) }} className={menuItem}>✎ Edit details</button>
                {viewerIsBoard && (
                  <button disabled={pending} onClick={() => { setMenuOpen(false); deleteComp() }}
                    className="block w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-red-500/10">🗑 Delete</button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* --- Next up banner --- */}
      <div className="mt-5 rounded-2xl border border-accent/40 bg-accent/[0.08] p-4">
        <div className="flex items-center gap-4">
          {days != null ? (
            <div className="text-center shrink-0 w-16">
              <div className={`text-5xl font-bold tabular-nums leading-none ${u.text}`}>{days}</div>
              <div className="text-[10px] uppercase tracking-wide text-foreground/50 mt-1">{days === 0 ? 'today' : days === 1 ? 'day' : 'days'}</div>
            </div>
          ) : (
            <div aria-hidden className="text-4xl shrink-0 w-16 text-center">{action.kind === 'add-result' ? '🏅' : action.kind === 'awards-tbd' ? '🏆' : '✅'}</div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-accent"><span aria-hidden>{u.icon}</span> Next up</p>
            <p className="text-lg font-semibold leading-snug mt-0.5">
              {action.verb}{action.date != null && <> <span className="font-bold">{dayDate(action.date)}</span></>}
            </p>
          </div>
        </div>
        {action.cta && <div className="mt-4"><CtaBar cta={action.cta} /></div>}
      </div>

      {/* --- Milestone track: Register → Beer arrives by → Awards --- */}
      <div className="mt-6">
        <Stepper steps={steps.map((s) => ({
          key: s.key, label: s.label, state: s.state, icon: STEP_ICON[s.key],
          detail: s.date == null ? <span className="text-foreground/50">TBD</span> : (
            <>
              <span className={`block ${s.state === 'current' ? 'text-accent' : ''}`}>{humanDate(s.date)}</span>
              {s.state === 'current' && <span className="block text-[10px] font-normal text-foreground/45">{relLabel(daysUntil(s.date, now))}</span>}
            </>
          ),
        }))} />
      </div>

      {/* --- Chips: bottles per entry, where to send --- */}
      <div className="flex items-center gap-1.5 flex-wrap mt-5">
        <span className={`${CHIP} border-border/60 font-semibold text-foreground/75`} title={`${comp.bottlesRequired} bottles per entry`} aria-label={`${comp.bottlesRequired} bottles per entry`}>
          <span aria-hidden>🍾</span>×{comp.bottlesRequired} / entry
        </span>
        <a href={mapsUrl(comp.shippingAddress)} target="_blank" rel="noreferrer" className={`${CHIP} border-accent/30 text-accent hover:bg-accent/10`}>📍 Ship-to</a>
        {comp.dropoffAddress && <a href={mapsUrl(comp.dropoffAddress)} target="_blank" rel="noreferrer" className={`${CHIP} border-accent/30 text-accent hover:bg-accent/10`}>📍 Drop-off</a>}
      </div>

      {editingDates && (
        <div className={`${PANEL} mt-4`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([
              ['reg', 'Register by', true],
              ['ship', 'Beer arrives by', true],
              ['awards', 'Awards (blank = TBD)', false],
            ] as const).map(([k, label, required]) => (
              <Field key={k} label={label}>
                <Input type="date" required={required} value={datesDraft[k]} className="text-sm"
                  onChange={(e) => setDatesDraft({ ...datesDraft, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-3">
            <Button size="sm" disabled={pending || !datesDraft.reg || !datesDraft.ship} onClick={saveDates}>Save dates</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditingDates(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {editingDetails && (
        <div className={`${PANEL} mt-4`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ['name', 'Competition name', 'text'],
              ['homepageUrl', 'Website (https://…)', 'url'],
              ['bottlesRequired', 'Bottles per entry', 'number'],
              ['shippingAddress', 'Ship-to address', 'text'],
              ['dropoffAddress', 'Drop-off address (optional)', 'text'],
            ] as const).map(([k, label, type]) => (
              <Field key={k} label={label}>
                <Input type={type} min={type === 'number' ? 1 : undefined} value={detailsDraft[k]} className="text-sm"
                  onChange={(e) => setDetailsDraft({ ...detailsDraft, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-3">
            <Button size="sm" disabled={pending || !detailsDraft.name.trim() || !detailsDraft.shippingAddress.trim() || !/^https?:\/\//i.test(detailsDraft.homepageUrl.trim()) || Number(detailsDraft.bottlesRequired) < 1}
              onClick={saveDetails}>Save details</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditingDetails(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-red-400">{err}</p>}
    </section>
  )
}
