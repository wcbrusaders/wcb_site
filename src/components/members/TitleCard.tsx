'use client'
import { useRef, useState, useTransition } from 'react'
import type { TitleView, Condition } from '@/lib/lending'
import { coverUrl, EQUIPMENT_SUBCATEGORIES } from '@/lib/lending'
import {
  checkoutAction, returnAction, renewAction,
  addCopiesAction, editTitleAction, archiveCopyAction,
  setItemPhotoAction, removeItemPhotoAction,
} from '@/app/members/_actions/lending-actions'
import { upload } from '@vercel/blob/client'
import { downscaleImage } from '@/lib/image'
import { Button, CountdownChip, Input, Select } from '@/components/ui'
import { lendingVisual } from '@/lib/ui/category-visuals'
import { availability } from '@/lib/ui/lending-status'

const CONDITIONS = ['New', 'Good', 'Fair', 'Poor', 'Damaged'] as const
// Big tap target for member-facing actions (44px tall).
const TAP = 'min-h-11'

type EditFields = { title: string; author: string; isbn: string; description: string; notes: string; subcategory: string }

// Visual lending card (design "System B"): category-tinted stripe + cover/photo/icon,
// availability as icon + word + color, a due-date countdown on the viewer's own loan.
// Presentation only — every action calls the same server action with the same args as before.
// `nowMs` comes from the server so SSR + hydration agree on the countdown.
export function TitleCard({ item, isBoard, nowMs }: { item: TitleView; isBoard: boolean; nowMs?: number }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [cond, setCond] = useState<string>('Good')
  const [editing, setEditing] = useState(false)
  const [edit, setEdit] = useState<EditFields>({
    title: item.title, author: item.author ?? '', isbn: item.isbn ?? '',
    description: item.description ?? '', notes: item.notes ?? '', subcategory: item.subcategory ?? 'Other',
  })
  const isEquip = item.category === 'equipment'
  const cover = coverUrl(item.isbn)
  const [candidate, setCandidate] = useState<{ blob: Blob; preview: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)     // library / files (no capture)
  const cameraRef = useRef<HTMLInputElement>(null)   // camera (capture="environment")

  function run(fn: () => Promise<{ ok: boolean; reason?: string }>) {
    setErr(null)
    start(async () => { const r = await fn(); if (!r.ok) setErr(r.reason === 'unavailable' ? 'Just taken — refresh.' : (r.reason ?? 'Action failed.')) })
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // allow re-picking the same file
    if (!file) return
    setErr(null)
    if (file.size > 20 * 1024 * 1024) { setErr('That image is too large (max ~20MB).'); return }
    try {
      const blob = await downscaleImage(file)
      setCandidate({ blob, preview: URL.createObjectURL(blob) })
    } catch { setErr("Couldn't process that image. Try another.") }
  }

  async function confirmUpload() {
    if (!candidate) return
    setUploading(true); setErr(null)
    try {
      const res = await upload(`equipment/${item.id}.jpg`, candidate.blob, {
        access: 'public',
        handleUploadUrl: '/api/members/equipment/photo',
      })
      const r = await setItemPhotoAction(item.id, res.url)
      if (!r.ok) setErr(r.reason === 'forbidden' ? 'A photo already exists.' : 'Could not save the photo.')
      else { URL.revokeObjectURL(candidate.preview); setCandidate(null) }
    } catch (e) {
      // Surface the real reason on-screen so members don't need DevTools.
      const msg = e instanceof Error ? e.message : String(e)
      setErr(`Upload failed: ${msg}`)
    }
    finally { setUploading(false) }
  }

  // Retake reopens the library picker (safe default; both sources feed the same
  // candidate→preview→confirm flow, so the source of the retry doesn't matter).
  function retake() { if (candidate) URL.revokeObjectURL(candidate.preview); setCandidate(null); fileRef.current?.click() }

  function saveEdit() {
    setErr(null)
    start(async () => {
      await editTitleAction(item.id, {
        title: edit.title,
        description: edit.description || undefined,
        author: !isEquip ? (edit.author || undefined) : undefined,
        isbn: !isEquip ? (edit.isbn || undefined) : undefined,
        notes: isEquip ? (edit.notes || undefined) : undefined,
        ...(isEquip ? { subcategory: edit.subcategory } : {}),
      })
      setEditing(false)
    })
  }

  const v = lendingVisual(item)
  const avail = availability(item)
  const thumb = item.category === 'book' ? cover : isEquip ? item.photoUrl : null
  const thumbSize = isEquip ? 'w-20 h-20' : 'w-16 h-24'
  const canCheckout = item.availableCount > 0 && !item.myLoan
  const photoButtons = isEquip && !candidate && (!item.photoUrl || isBoard)

  return (
    <article id={`item-${item.id}`}
      className="scroll-mt-32 h-full min-w-0 rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)] flex flex-col gap-3"
      style={{ borderLeft: `3px solid ${v.color}` }}>
      <div className="flex items-start gap-3 min-w-0">
        {thumb
          // eslint-disable-next-line @next/next/no-img-element -- external Open Library cover / Blob photo; next/image not worth it here
          ? <img src={thumb} alt="" className={`${thumbSize} shrink-0 object-cover rounded-xl bg-card-bg`} />
          : (
            <span aria-hidden className={`${thumbSize} shrink-0 rounded-xl grid place-items-center text-3xl`}
              style={{ background: `color-mix(in srgb, ${v.color} 18%, transparent)` }}>{v.icon}</span>
          )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug break-words">{item.title}</p>
          {item.author && <p className="text-foreground/50 text-sm break-words">{item.author}</p>}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${avail.cls}`}
              title={`${item.availableCount} of ${item.totalCount} available`}>
              <span aria-hidden>{avail.icon}</span>{avail.word}
              <span className="font-medium text-foreground/60 tabular-nums">· {avail.detail}</span>
            </span>
            {item.myLoan && <CountdownChip label="Due" date={new Date(item.myLoan.dueAt)} now={nowMs} pastTone="overdue" />}
          </div>
        </div>
      </div>
      {item.description && <p className="text-foreground/55 text-sm line-clamp-2 break-words">{item.description}</p>}

      {(canCheckout || item.myLoan || photoButtons) && (
        <div className="mt-auto flex flex-wrap items-center gap-2">
          {isEquip && (item.availableCount > 0 || item.myLoan) && (
            <label className="inline-flex items-center gap-1.5 text-xs text-foreground/50">
              <span aria-hidden>🔎</span>Condition
              <Select value={cond} onChange={e => setCond(e.target.value)} className="w-auto! px-2! py-1.5! text-sm">
                {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            </label>
          )}
          {canCheckout && (
            <Button disabled={pending} className={TAP}
              onClick={() => run(() => checkoutAction(item.id, item.title, item.category, isEquip ? { conditionOut: cond as Condition } : undefined))}>
              <span aria-hidden>📥</span>Check out
            </Button>
          )}
          {item.myLoan && (
            <>
              <Button disabled={pending} className={TAP}
                onClick={() => run(() => returnAction(item.myLoan!.loanId, isEquip ? { conditionIn: cond as Condition } : undefined))}>
                <span aria-hidden>↩️</span>Return
              </Button>
              <Button variant="secondary" disabled={pending} className={TAP} onClick={() => run(() => renewAction(item.myLoan!.loanId))}>
                <span aria-hidden>🔁</span>Renew
              </Button>
            </>
          )}
          {isEquip && !candidate && !item.photoUrl && (
            <>
              <Button variant="secondary" disabled={uploading} className={TAP} onClick={() => cameraRef.current?.click()}><span aria-hidden>📷</span>Take photo</Button>
              <Button variant="secondary" disabled={uploading} className={TAP} onClick={() => fileRef.current?.click()}><span aria-hidden>🖼️</span>Upload photo</Button>
            </>
          )}
          {isEquip && isBoard && item.photoUrl && !candidate && (
            <>
              <Button variant="secondary" disabled={uploading} className={TAP} onClick={() => cameraRef.current?.click()}><span aria-hidden>📷</span>Take new photo</Button>
              <Button variant="secondary" disabled={uploading} className={TAP} onClick={() => fileRef.current?.click()}><span aria-hidden>🖼️</span>Upload replacement</Button>
              <Button variant="secondary" disabled={uploading} className={`${TAP} border-red-500/40! text-red-400!`}
                onClick={() => run(() => removeItemPhotoAction(item.id))}><span aria-hidden>🗑️</span>Remove photo</Button>
            </>
          )}
        </div>
      )}
      {/* Two inputs, not one: a single input can't reliably offer BOTH camera
          and library across browsers (Android Chromium opens the gallery; with
          `capture` it forces camera-only). So we give explicit buttons — the
          camera input carries capture="environment", the library input has none.
          On desktop both just open the file picker (capture is ignored), so the
          pair is harmless there. */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
      {candidate && (
        <div className="flex items-center gap-3 flex-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={candidate.preview} alt="" className="w-20 h-20 object-cover rounded-xl bg-card-bg" />
          <div className="flex gap-2 flex-wrap">
            <Button disabled={uploading} className={TAP} onClick={confirmUpload}>
              {uploading ? 'Uploading…' : <><span aria-hidden>✓</span>Use this photo</>}
            </Button>
            <Button variant="secondary" disabled={uploading} className={TAP} onClick={retake}><span aria-hidden>🔄</span>Retake</Button>
          </div>
        </div>
      )}

      {isBoard && (
        <div className="pt-3 border-t border-border/40 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-foreground/40"><span aria-hidden>⚙️</span> Board</span>
          <Button size="sm" variant="secondary" disabled={pending} className="min-h-9"
            onClick={() => run(() => addCopiesAction(item.id, 1, isEquip ? (cond as Condition) : undefined))}>
            <span aria-hidden>➕</span>Add copy
          </Button>
          <Button size="sm" variant="secondary" disabled={pending} className="min-h-9" aria-expanded={editing} onClick={() => setEditing(v => !v)}>
            <span aria-hidden>✏️</span>Edit
          </Button>
          <Button size="sm" variant="secondary" disabled={pending || !item.archivableCopyId} className="min-h-9"
            onClick={() => item.archivableCopyId && run(() => archiveCopyAction(item.archivableCopyId!))}>
            <span aria-hidden>🗄️</span>Archive a copy
          </Button>
        </div>
      )}

      {isBoard && editing && (
        <div className="space-y-2">
          <Input value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} placeholder="Title" className="text-sm" />
          {!isEquip && (
            <>
              <Input value={edit.author} onChange={e => setEdit({ ...edit, author: e.target.value })} placeholder="Author" className="text-sm" />
              <Input value={edit.isbn} onChange={e => setEdit({ ...edit, isbn: e.target.value })} placeholder="ISBN" className="text-sm" />
            </>
          )}
          <Input value={edit.description} onChange={e => setEdit({ ...edit, description: e.target.value })} placeholder="Description" className="text-sm" />
          {isEquip && (
            <Input value={edit.notes} onChange={e => setEdit({ ...edit, notes: e.target.value })} placeholder="Notes" className="text-sm" />
          )}
          {isEquip && (
            <Select value={edit.subcategory} onChange={e => setEdit({ ...edit, subcategory: e.target.value })} className="text-sm">
              {EQUIPMENT_SUBCATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </Select>
          )}
          <div className="flex gap-2">
            <Button disabled={pending} className={TAP} onClick={saveEdit}>Save</Button>
            <Button variant="secondary" disabled={pending} className={TAP} onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {err && <p className="text-sm text-red-400"><span aria-hidden>⚠️ </span>{err}</p>}
    </article>
  )
}
