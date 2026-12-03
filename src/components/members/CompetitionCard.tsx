'use client'
import { useState, useTransition } from 'react'
import type { MemberCompView, EntryChannel, ShipmentView, CompEntryView } from '@/lib/competitions'
import { mapsUrl, resultsOpen } from '@/lib/competitions'
import { isUrgent, deliverBannerState, humanDate, relDays, compSteps } from '@/lib/comp-format'
import { addEntryAction, editEntryAction, deleteEntryAction, deleteCompetitionAction, setCompDatesAction, editCompetitionAction, addShipmentAction, editShipmentAction, deleteShipmentAction } from '@/app/members/_actions/competition-actions'
import { ChipInButton } from '@/components/members/ChipInButton'
import { EntryResultControl } from '@/components/members/EntryResultControl'
import { Card, Button, Field, Input, Stepper, CountdownChip, Avatar, AvatarStack, MedalBadge, relLabel, daysUntil } from '@/components/ui'

const SEG_CHANNELS: { v: EntryChannel; label: string; icon: string }[] = [
  { v: 'club_ship', label: 'Club ships', icon: '🚚' }, { v: 'self_ship', label: 'I ship it', icon: '📮' }, { v: 'dropoff', label: 'I drop off', icon: '📍' },
]
const STEP_ICON = { register: '📝', arrives: '📦', awards: '🏆' } as const
const PANEL = 'mt-4 rounded-xl border border-border/60 bg-background/40 p-3.5'
const EYEBROW = 'text-[11px] font-semibold uppercase tracking-wide text-foreground/45'

// One step of an entry's mini status trail: icon + word, green when done (never color alone).
function TrailChip({ done, icon, label, onClick, disabled, title }: {
  done: boolean; icon?: string; label: string; onClick?: () => void; disabled?: boolean; title?: string
}) {
  const cls = `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
    done ? 'border-[#4ade80]/40 bg-[#4ade80]/10 text-[#86efac]' : 'border-border/60 text-foreground/50'}`
  const body = <><span aria-hidden>{done ? '✓' : (icon ?? '○')}</span>{label}</>
  if (!onClick) return <span className={cls}>{body}</span>
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={done} title={title}
      className={`${cls} hover:border-accent/60 disabled:opacity-50 transition-colors`}>{body}</button>
  )
}
const Sep = () => <span aria-hidden className="text-foreground/25 text-xs">›</span>

export function CompetitionCard({ comp, viewerIsBoard, viewerId, donateUrl }: { comp: MemberCompView; viewerIsBoard: boolean; viewerId: string; donateUrl: string }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [addingShip, setAddingShip] = useState(false)
  const [shipDraft, setShipDraft] = useState({ carrier: '', tracking: '' })
  const [editingShipId, setEditingShipId] = useState<string | null>(null)
  const [editShipDraft, setEditShipDraft] = useState({ carrier: '', tracking: '' })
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
  const [draft, setDraft] = useState({ beerName: '', style: '', channel: 'club_ship' as EntryChannel, registered: false })
  const canEditComp = viewerIsBoard || comp.addedById === viewerId
  const hasClubShip = comp.myEntries.some((e) => e.channel === 'club_ship')
  const myCount = comp.myEntries.length
  const steps = compSteps(comp)
  const current = steps.find((s) => s.state === 'current')
  // Results (medals) can be reported once the beer-arrives deadline has passed (server re-checks).
  const canReport = resultsOpen(comp.shippingDeadline)

  function run(fn: () => Promise<{ ok: boolean }>) { setErr(null); start(async () => { const r = await fn(); if (!r.ok) setErr('Action failed — refresh.') }) }

  // Third trail step: where the bottles are in the journey for this entry's channel.
  function deliveryChip(e: CompEntryView) {
    if (e.channel === 'club_ship') {
      if (comp.deliveryStatus === 'delivered') return <TrailChip done label="Delivered" />
      if (comp.shippedAt) return <TrailChip done label="Shipped" />
      return <TrailChip done={false} icon="🚚" label="Club ships" />
    }
    return e.channel === 'self_ship' ? <TrailChip done={false} icon="📮" label="I ship it" /> : <TrailChip done={false} icon="📍" label="Drop-off" />
  }

  return (
    <Card>
      {/* --- Header: name, my status, actions --- */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <a href={comp.homepageUrl} target="_blank" rel="noreferrer" className="text-lg font-bold leading-snug hover:text-accent break-words">{comp.name} <span className="text-foreground/30 font-normal text-sm">↗</span></a>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {myCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#4ade80] bg-[#4ade80]/[0.13] whitespace-nowrap" title={`You have ${myCount} entr${myCount === 1 ? 'y' : 'ies'}`}>
              ✓ In · {myCount}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium text-foreground/50 border border-border/60 whitespace-nowrap">Not entered</span>
          )}
          {canEditComp && (
            <div className="relative">
              <button aria-label="Competition actions" aria-expanded={menuOpen} disabled={pending} onClick={() => setMenuOpen((o) => !o)}
                className="text-foreground/40 hover:text-foreground px-2 py-1 rounded-lg border border-border/50 text-sm leading-none">⋯</button>
              {menuOpen && (
                <div className="absolute right-0 mt-1 z-10 rounded-lg border border-border bg-card-bg shadow-lg py-1 min-w-[9rem]">
                  <button disabled={pending} onClick={() => { setMenuOpen(false); setDatesDraft(currentDates); setEditingDates(true) }}
                    className="block w-full text-left px-3 py-1.5 text-xs text-foreground/80 hover:bg-white/[0.06]">📅 Edit dates</button>
                  <button disabled={pending} onClick={() => { setMenuOpen(false); setDetailsDraft(currentDetails); setEditingDetails(true) }}
                    className="block w-full text-left px-3 py-1.5 text-xs text-foreground/80 hover:bg-white/[0.06]">✎ Edit details</button>
                  {viewerIsBoard && (
                    <button disabled={pending} onClick={() => { setMenuOpen(false); if (confirm(`Delete "${comp.name}" and all its entries and recorded contributions?`)) run(() => deleteCompetitionAction(comp.id)) }}
                      className="block w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10">🗑 Delete competition</button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* --- At-a-glance chips: next deadline, bottles per entry, where to send --- */}
      <div className="flex items-center gap-1.5 flex-wrap mt-2">
        {current?.date && <CountdownChip label={current.key === 'awards' ? 'Awards' : current.key === 'register' ? 'Register' : 'Arrives'} date={current.date} />}
        <span className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2.5 py-1 text-xs font-semibold text-foreground/75 whitespace-nowrap"
          title={`${comp.bottlesRequired} bottles per entry`} aria-label={`${comp.bottlesRequired} bottles per entry`}>
          <span aria-hidden>🍾</span>×{comp.bottlesRequired}
        </span>
        <a href={mapsUrl(comp.shippingAddress)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-accent/30 text-accent hover:bg-accent/10 px-2.5 py-1 text-xs whitespace-nowrap">📍 Ship-to</a>
        {comp.dropoffAddress && <a href={mapsUrl(comp.dropoffAddress)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-accent/30 text-accent hover:bg-accent/10 px-2.5 py-1 text-xs whitespace-nowrap">📍 Drop-off</a>}
      </div>

      {/* --- Milestone track: Register → Beer arrives by → Awards --- */}
      <div className="mt-5">
        <Stepper steps={steps.map((s) => ({
          key: s.key, label: s.label, state: s.state, icon: STEP_ICON[s.key],
          detail: s.date == null ? <span className="text-foreground/50">TBD</span> : (
            <>
              <span className={`block ${s.state === 'current' ? 'text-accent' : ''}`}>{humanDate(s.date)}</span>
              {s.state === 'current' && <span className="block text-[10px] font-normal text-foreground/45">{relLabel(daysUntil(s.date))}</span>}
            </>
          ),
        }))} />
      </div>

      {editingDates && (
        <div className={PANEL}>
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
        <div className={PANEL}>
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

      {/* --- Deliver-by nudge (club-ship entrants, until the club shipment ships) --- */}
      {hasClubShip && (() => {
        const state = deliverBannerState(comp.deliverByDate, comp.shippedAt)
        if (state === 'hidden') return null
        const clubCount = comp.myEntries.filter((e) => e.channel === 'club_ship').length
        const subtext = `🚚 ×${clubCount} club-ship · club covers shipping`
        if (state === 'passed') {
          return (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3.5">
              <span aria-hidden className="text-xl">📦</span>
              <div>
                <div className="font-semibold text-sm text-foreground/70">Deliver-by was {humanDate(comp.deliverByDate)}</div>
                <div className="text-xs text-foreground/55">{subtext}</div>
              </div>
            </div>
          )
        }
        const urgent = isUrgent(comp.deliverByDate)
        return (
          <div className={`mt-4 flex items-center gap-3 rounded-xl border p-3.5 ${urgent ? 'border-red-400/55 bg-red-400/[0.08]' : 'border-accent/45 bg-accent/[0.08]'}`}>
            <span aria-hidden className="text-xl">{urgent ? '⏰' : '📦'}</span>
            <div>
              <div className="font-bold text-sm">Bottles to the shipper by{' '}
                <span className={urgent ? 'text-red-400' : 'text-accent'}>{humanDate(comp.deliverByDate)} · {relDays(comp.deliverByDate)}</span>
              </div>
              <div className="text-xs text-foreground/55">{subtext}</div>
            </div>
          </div>
        )
      })()}

      {/* --- Club shipment: comp-level status + per-package list --- */}
      {(() => {
        const hasShipments = comp.shipments.length > 0
        if (!hasShipments && !viewerIsBoard) return null
        const status = comp.deliveryStatus === 'delivered' && comp.deliveredAt
          ? { icon: '✅', text: `Delivered ${humanDate(comp.deliveredAt)}`, cls: 'text-[#4ade80] font-semibold' }
          : comp.shippedAt
            ? { icon: '🚚', text: `Shipped ${humanDate(comp.shippedAt)}${comp.deliveryStatus === 'in_transit' ? ' · In transit' : ''}`, cls: 'text-foreground/70' }
            : { icon: '📦', text: 'Not shipped yet', cls: 'text-foreground/55' }
        return (
          <div className={PANEL}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className={EYEBROW}>Club shipment</p>
                <p className={`text-sm mt-0.5 ${status.cls}`}><span aria-hidden>{status.icon}</span> {status.text}
                  {comp.deliveryStatus === 'exception' && <span className="text-amber-400/80"> · ⚠️ Exception — check tracking</span>}
                </p>
              </div>
              {viewerIsBoard && !addingShip && (
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => { setShipDraft({ carrier: '', tracking: '' }); setAddingShip(true) }}>+ Add package</Button>
              )}
            </div>

            {hasShipments && (
              <ul className="mt-3 space-y-2">
                {comp.shipments.map((s: ShipmentView) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 flex-wrap rounded-lg border border-border/40 bg-background/30 px-3 py-2">
                    {editingShipId === s.id ? (
                      <div className="w-full">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <Field label="Carrier"><Input placeholder="UPS, FedEx" value={editShipDraft.carrier} className="text-sm" onChange={(e) => setEditShipDraft({ ...editShipDraft, carrier: e.target.value })} /></Field>
                          <Field label="Tracking number"><Input value={editShipDraft.tracking} className="text-sm" onChange={(e) => setEditShipDraft({ ...editShipDraft, tracking: e.target.value })} /></Field>
                        </div>
                        <div className="flex gap-2 mt-2">
                          <Button size="sm" disabled={pending} onClick={() => run(async () => { const r = await editShipmentAction(s.id, editShipDraft.carrier, editShipDraft.tracking); if (r.ok) setEditingShipId(null); return r })}>Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingShipId(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="text-sm min-w-0 break-words">
                          <span className="font-semibold">{s.carrier || 'Carrier'}</span>
                          {s.tracking && (s.trackingUrl
                            ? <> · <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="text-accent hover:text-accent-hover underline underline-offset-2 break-all">{s.tracking}</a></>
                            : <> · <span className="font-mono break-all">{s.tracking}</span></>
                          )}
                          {s.deliveryStatus === 'delivered' && s.deliveredAt ? (
                            <span className="text-[#4ade80]"> · ✅ Delivered {humanDate(s.deliveredAt)}</span>
                          ) : s.deliveryStatus === 'in_transit' ? (
                            <span className="text-foreground/55"> · 🚚 In transit</span>
                          ) : s.deliveryStatus === 'exception' ? (
                            <span className="text-amber-400/80"> · ⚠️ Exception</span>
                          ) : (
                            <span className="text-foreground/55"> · Shipped {humanDate(s.shippedAt)}</span>
                          )}
                        </div>
                        {viewerIsBoard && (
                          <span className="flex gap-1.5 shrink-0">
                            <Button size="sm" variant="secondary" disabled={pending} onClick={() => { setEditShipDraft({ carrier: s.carrier, tracking: s.tracking }); setEditingShipId(s.id) }}>Edit</Button>
                            <Button size="sm" variant="secondary" className="text-red-400! border-red-500/40!" disabled={pending} onClick={() => { if (confirm('Remove this package?')) run(() => deleteShipmentAction(s.id)) }}>Remove</Button>
                          </span>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {viewerIsBoard && addingShip && (
              <div className="mt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field label="Carrier"><Input placeholder="UPS, FedEx" value={shipDraft.carrier} className="text-sm" onChange={(e) => setShipDraft({ ...shipDraft, carrier: e.target.value })} /></Field>
                  <Field label="Tracking number"><Input value={shipDraft.tracking} className="text-sm" onChange={(e) => setShipDraft({ ...shipDraft, tracking: e.target.value })} /></Field>
                </div>
                <div className="flex gap-2 mt-2">
                  <Button size="sm" disabled={pending || !shipDraft.tracking} onClick={() => run(async () => { const r = await addShipmentAction(comp.id, shipDraft.carrier, shipDraft.tracking); if (r.ok) { setShipDraft({ carrier: '', tracking: '' }); setAddingShip(false) } return r })}>Save package</Button>
                  <Button size="sm" variant="ghost" onClick={() => setAddingShip(false)}>Cancel</Button>
                </div>
                <p className="text-[11px] text-foreground/45 mt-1.5">Any member can see this.</p>
              </div>
            )}
          </div>
        )
      })()}

      {/* --- Chip in: public total + PayPal button; contributor list is board-only (stripped server-side) --- */}
      <div className={PANEL}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className={EYEBROW}>Chip in for shipping</p>
            <p className="mt-0.5 flex items-baseline gap-2">
              <span className="text-xl font-bold tabular-nums">${comp.contributionTotal.toFixed(2)}</span>
              <span className="text-xs text-foreground/50">raised · $15 suggested</span>
            </p>
          </div>
          <ChipInButton donateUrl={donateUrl} />
        </div>
        {viewerIsBoard && comp.contributions.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {comp.contributions.map((c, i) => (
              <li key={i} className="text-sm flex items-center gap-2 text-foreground/60">
                <Avatar name={c.payerName ?? 'Anonymous'} size={22} />
                <span className="flex-1 min-w-0 truncate text-foreground/75">{c.payerName ?? 'Anonymous'}</span>
                <span className="font-semibold text-foreground tabular-nums">${c.amount.toFixed(2)}</span>
                <span className="text-xs w-12 text-right">{humanDate(c.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* --- Your entries: per-entry status trail (Registered › Bottled › Shipped) --- */}
      <div className="mt-4">
        {myCount > 0 && (() => {
          const bottledCount = comp.myEntries.filter((e) => e.bottled).length
          const allDone = bottledCount === myCount
          return (
            <details className="group" open>
              <summary className="flex items-center gap-2 mb-2 flex-wrap cursor-pointer list-none">
                <span aria-hidden className="text-foreground/40 text-xs transition-transform group-open:rotate-90">▶</span>
                <span className={EYEBROW}>Your entries · {myCount}</span>
                <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${allDone ? 'text-[#4ade80] bg-[#4ade80]/10' : 'text-foreground/60 border border-border/60'}`}>
                  🍾 {bottledCount}/{myCount} bottled
                </span>
              </summary>
              <ul className="space-y-2">
                {comp.myEntries.map((e) => (
                  <li key={e.id} className="rounded-xl border border-border/60 bg-background/40 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold break-words">{e.beerName}</span>{' '}
                        <span className="text-foreground/50 text-sm">· {e.style}</span>
                      </div>
                      <button type="button" aria-label={`Remove ${e.beerName}`} title="Remove entry" disabled={pending}
                        onClick={() => { if (confirm(`Remove "${e.beerName}"?`)) run(() => deleteEntryAction(e.id)) }}
                        className="shrink-0 text-foreground/35 hover:text-red-400 text-sm px-1 disabled:opacity-50">🗑</button>
                    </div>
                    <div className="flex items-center gap-1 mt-2 flex-wrap">
                      <TrailChip done={e.registered} icon="📝" label="Registered" disabled={pending}
                        title={e.registered ? 'Tap to mark not registered' : 'Tap to mark registered'}
                        onClick={() => run(() => editEntryAction(e.id, { registered: !e.registered }))} />
                      <Sep />
                      <TrailChip done={e.bottled} icon="🍾" label="Bottled" disabled={pending}
                        title={e.bottled ? 'Tap to mark not bottled' : 'Tap to mark bottled'}
                        onClick={() => run(() => editEntryAction(e.id, { bottled: !e.bottled }))} />
                      <Sep />
                      {deliveryChip(e)}
                      {(canReport || e.result || e.score != null) && <EntryResultControl className="ml-auto" entryId={e.id} result={e.result} score={e.score} canEdit={canReport} />}
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )
        })()}

        {comp.allEntries.length > 0 && (
          <details className="mt-3 group/who">
            <summary className="cursor-pointer list-none flex items-center gap-2.5 flex-wrap">
              <AvatarStack names={comp.allEntries.map((e) => e.memberName ?? 'Member')} size={26} />
              <span className="text-sm text-foreground/60 hover:text-foreground">Who entered · {(() => { const p = new Set(comp.allEntries.map((e) => e.memberName ?? 'Member')).size; const b = comp.allEntries.length; return `${p} brewer${p === 1 ? '' : 's'} · ${b} beer${b === 1 ? '' : 's'}` })()}</span>
              <span aria-hidden className="text-foreground/40 text-xs transition-transform group-open/who:rotate-90">▶</span>
            </summary>
            <ul className="mt-2.5 space-y-1.5">
              {comp.allEntries.map((e) => (
                <li key={e.id} className="text-sm flex items-center gap-2 flex-wrap">
                  <Avatar name={e.memberName ?? 'Member'} size={22} />
                  <span className="text-foreground/55">{e.memberName ?? 'Member'}</span>
                  <span className="font-medium">{e.beerName}</span>
                  <span className="text-foreground/45 text-xs">{e.style}</span>
                  {viewerIsBoard && canReport && e.memberId !== viewerId
                    ? <EntryResultControl entryId={e.id} result={e.result} score={e.score} canEdit />
                    : <MedalBadge result={e.result} score={e.score} />}
                </li>
              ))}
            </ul>
          </details>
        )}

        {adding ? (
          <div className={PANEL}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Beer name"><Input value={draft.beerName} className="text-sm" onChange={(e) => setDraft({ ...draft, beerName: e.target.value })} /></Field>
              <Field label="Style"><Input placeholder="e.g. Belgian Quad" value={draft.style} className="text-sm" onChange={(e) => setDraft({ ...draft, style: e.target.value })} /></Field>
            </div>
            <fieldset className="mt-3">
              <legend className="block text-xs font-medium uppercase tracking-wide text-foreground/50 mb-1.5">How it gets there</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {SEG_CHANNELS.map((c) => (
                  <button key={c.v} type="button" aria-pressed={draft.channel === c.v} onClick={() => setDraft({ ...draft, channel: c.v })}
                    className={`rounded-lg border px-1.5 py-2 text-xs flex flex-col items-center gap-0.5 ${draft.channel === c.v ? 'border-accent text-accent bg-accent/10' : 'border-border text-foreground/60 bg-background/60'}`}>
                    <span aria-hidden className="text-base">{c.icon}</span>{c.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={draft.registered} onChange={(e) => setDraft({ ...draft, registered: e.target.checked })} /> Already registered on the comp site</label>
            <div className="flex gap-2 mt-3">
              <Button size="sm" disabled={pending || !draft.beerName || !draft.style} onClick={() => run(async () => { const r = await addEntryAction(comp.id, draft); if (r.ok) { setDraft({ beerName: '', style: '', channel: 'club_ship', registered: false }); setAdding(false) } return r })}>Add entry</Button>
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="secondary" className="mt-3" disabled={pending} onClick={() => setAdding(true)}>+ Add entry</Button>
        )}
      </div>
      {err && <p className="mt-2 text-sm text-red-400">{err}</p>}
    </Card>
  )
}
