'use client'
import { useState } from 'react'
import type { MemberCompView, ShipmentView } from '@/lib/competitions'
import { isUrgent, deliverBannerState, humanDate, relDays } from '@/lib/comp-format'
import { addShipmentAction, editShipmentAction, deleteShipmentAction } from '@/app/members/_actions/competition-actions'
import { Button, Field, Input } from '@/components/ui'
import { PANEL, EYEBROW } from './shared'
import { useRun } from './useRun'
import { WhalepodLine } from './WhalepodLine'

// "Getting it there": my deliver-by nudge (club-ship entrants, until the club box ships), the
// club-shipment status + bottled progress, and the package list (board can add/edit/remove).
export function ShippingPanel({ comp, viewerIsBoard }: { comp: MemberCompView; viewerIsBoard: boolean }) {
  const { pending, err, run } = useRun()
  const [addingShip, setAddingShip] = useState(false)
  const [shipDraft, setShipDraft] = useState({ carrier: '', tracking: '' })
  const [editingShipId, setEditingShipId] = useState<string | null>(null)
  const [editShipDraft, setEditShipDraft] = useState({ carrier: '', tracking: '' })

  const myClub = comp.myEntries.filter((e) => e.channel === 'club_ship').length
  const clubAll = comp.allEntries.filter((e) => e.channel === 'club_ship')
  const clubBottled = clubAll.filter((e) => e.bottled).length
  const hasShipments = comp.shipments.length > 0

  const nudge = (() => {
    if (myClub === 0) return null
    const state = deliverBannerState(comp.deliverByDate, comp.shippedAt)
    if (state === 'hidden') return null
    const sub = `🚚 ×${myClub} club-ship · club covers shipping`
    if (state === 'passed') {
      return (
        <div className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3.5">
          <span aria-hidden className="text-xl">📦</span>
          <div>
            <div className="font-semibold text-sm text-foreground/70">Deliver-by was {humanDate(comp.deliverByDate)}</div>
            <div className="text-xs text-foreground/55">{sub}</div>
          </div>
        </div>
      )
    }
    const urgent = isUrgent(comp.deliverByDate)
    return (
      <div className={`flex items-center gap-3 rounded-xl border p-3.5 ${urgent ? 'border-red-400/55 bg-red-400/[0.08]' : 'border-accent/45 bg-accent/[0.08]'}`}>
        <span aria-hidden className="text-xl">{urgent ? '⏰' : '📦'}</span>
        <div>
          <div className="font-bold text-sm">Bottles to the shipper by{' '}
            <span className={urgent ? 'text-red-400' : 'text-accent'}>{humanDate(comp.deliverByDate)} · {relDays(comp.deliverByDate)}</span>
          </div>
          <div className="text-xs text-foreground/55">{sub}</div>
        </div>
      </div>
    )
  })()

  const status = comp.deliveryStatus === 'delivered' && comp.deliveredAt
    ? { icon: '✅', text: `Delivered ${humanDate(comp.deliveredAt)}`, cls: 'text-[#4ade80] font-semibold' }
    : comp.shippedAt
      ? { icon: '🚚', text: `Shipped ${humanDate(comp.shippedAt)}${comp.deliveryStatus === 'in_transit' ? ' · In transit' : ''}`, cls: 'text-foreground/80' }
      : { icon: '📦', text: 'Not shipped yet', cls: 'text-foreground/60' }

  return (
    <div className="space-y-3">
      {nudge}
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

        {/* Bottled progress across every club-ship entry (members mark "Bottled" on their beers). */}
        {clubAll.length > 0 && !comp.shippedAt && (
          <div className="mt-3">
            <div className="h-2 w-full rounded-full bg-[#2c2c2c] overflow-hidden" role="img" aria-label={`${clubBottled} of ${clubAll.length} club-ship beers bottled`}>
              <div className="h-full rounded-full bg-[#4ade80]" style={{ width: `${(clubBottled / clubAll.length) * 100}%` }} />
            </div>
            <p className="text-xs text-foreground/55 mt-1.5 tabular-nums">🍾 {clubBottled} of {clubAll.length} club-ship beers bottled</p>
          </div>
        )}

        {/* Officers: which WhalePod cases this shipment needs (club-ship entries × bottles each). */}
        {viewerIsBoard && clubAll.length > 0 && !comp.shippedAt && (
          <WhalepodLine bottles={clubAll.length * comp.bottlesRequired} className="mt-3" />
        )}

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
      {err && <p className="text-sm text-red-400">{err}</p>}
    </div>
  )
}
