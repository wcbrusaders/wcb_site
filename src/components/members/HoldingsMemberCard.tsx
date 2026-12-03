'use client'

import { useState, useTransition } from 'react'
import type { MemberHoldings, HistoryLoan } from '@/lib/lending'
import { boardReturnLoanAction, listMemberHistoryAction } from '@/app/members/_actions/lending-actions'
import { Avatar, Button, CountdownChip, Select } from '@/components/ui'
import { lendingVisual } from '@/lib/ui/category-visuals'

const CONDITIONS = ['New', 'Good', 'Fair', 'Poor', 'Damaged'] as const
const iso = (d: Date) => new Date(d).toISOString().slice(0, 10)

// Board holdings card (design "System B"): avatar + name, item count, overdue flag (icon + word),
// one row per loan with a category icon and a due-date countdown. Presentation only — the
// return / history actions are unchanged. `nowMs` comes from the server so SSR + hydration agree.
export function HoldingsMemberCard({ member, nowMs }: { member: MemberHoldings; nowMs?: number }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  const [confirmingLoan, setConfirmingLoan] = useState<string | null>(null)
  const [cond, setCond] = useState<string>('Good')
  const [history, setHistory] = useState<HistoryLoan[] | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  function doReturn(loanId: string, isEquip: boolean) {
    setErr(null)
    start(async () => {
      const r = await boardReturnLoanAction(loanId, isEquip ? { conditionIn: cond as (typeof CONDITIONS)[number] } : undefined)
      if (!r.ok) setErr(r.reason === 'already_returned' ? 'Already returned — refresh.' : 'Could not return — refresh.')
      else setConfirmingLoan(null)
    })
  }

  function toggleHistory() {
    setErr(null)
    if (showHistory) { setShowHistory(false); return }
    if (history) { setShowHistory(true); return }
    start(async () => {
      try { setHistory(await listMemberHistoryAction(member.memberId)); setShowHistory(true) }
      catch { setErr('Could not load history.') }
    })
  }

  return (
    <div className="rounded-2xl border border-[#2c2c2c] p-4 md:p-5 bg-[linear-gradient(#1c1c1c,#161616)]"
      style={member.overdueCount > 0 ? { borderLeft: '3px solid #f87171' } : undefined}>
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={member.name ?? 'Unknown member'} size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{member.name ?? 'Unknown member'}</p>
          {member.email
            ? <a href={`mailto:${member.email}`} className="text-accent/80 hover:text-accent text-sm break-all">{member.email}</a>
            : <p className="text-foreground/40 text-sm">no email on file</p>}
        </div>
        <div className="text-right shrink-0">
          <p className="text-2xl font-bold tabular-nums leading-none">{member.loans.length}</p>
          <p className="text-[10px] uppercase tracking-wide text-foreground/45 mt-1">item{member.loans.length === 1 ? '' : 's'}</p>
        </div>
      </div>
      {member.overdueCount > 0 && (
        <p className="mt-3 inline-flex items-center gap-1 rounded-full border border-red-400/60 bg-red-400/10 text-red-300 px-2.5 py-1 text-xs font-semibold">
          <span aria-hidden>⚠️</span>{member.overdueCount} overdue
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {member.loans.map((l) => {
          const isEquip = l.category === 'equipment'
          const v = lendingVisual(l)
          return (
            <li key={l.loanId} className="rounded-xl border border-border/40 bg-background/40 p-3 text-sm">
              <div className="flex items-start gap-3">
                <span aria-hidden className="w-9 h-9 shrink-0 rounded-lg grid place-items-center text-lg"
                  style={{ background: `color-mix(in srgb, ${v.color} 18%, transparent)` }}>{v.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words">
                    <span className="font-medium">{l.itemTitle}</span>
                    {l.copyLabel && <span className="text-foreground/50"> ({l.copyLabel})</span>}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <CountdownChip label="Due" date={new Date(l.dueAt)} now={nowMs} pastTone="overdue" />
                    <span className="text-xs text-foreground/45">out {iso(l.checkedOutAt)} · due {iso(l.dueAt)}</span>
                  </div>
                </div>
              </div>
              {confirmingLoan === l.loanId ? (
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <span className="text-foreground/70">Return “{l.itemTitle}” for {member.name ?? 'this member'}?</span>
                  {isEquip && (
                    <Select value={cond} onChange={(e) => setCond(e.target.value)} className="w-auto! px-2! py-1.5! text-sm">
                      {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </Select>
                  )}
                  <Button size="sm" disabled={pending} className="min-h-9" onClick={() => doReturn(l.loanId, isEquip)}>Confirm return</Button>
                  <Button size="sm" variant="secondary" disabled={pending} className="min-h-9" onClick={() => setConfirmingLoan(null)}>Cancel</Button>
                </div>
              ) : (
                <Button size="sm" variant="secondary" disabled={pending} className="mt-3 min-h-9" onClick={() => { setCond('Good'); setConfirmingLoan(l.loanId) }}>
                  <span aria-hidden>↩️</span>Mark returned
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      <Button variant="ghost" size="sm" disabled={pending} onClick={toggleHistory} className="mt-3 px-0!">
        <span aria-hidden>🕘</span>{showHistory ? 'Hide past loans' : 'Show past loans'}
      </Button>
      {showHistory && history && (
        history.length === 0
          ? <p className="mt-2 text-sm text-foreground/40">No past loans.</p>
          : <ul className="mt-2 space-y-1 text-sm text-foreground/60">
              {history.map((h) => (
                <li key={h.loanId} className="break-words">
                  <span aria-hidden>{lendingVisual(h).icon} </span>
                  {h.itemTitle}{h.copyLabel ? ` (${h.copyLabel})` : ''} · {iso(h.checkedOutAt)} → {iso(h.returnedAt)}
                  {h.category === 'equipment' && h.conditionIn && <span className="ml-1 text-foreground/40">[{h.conditionIn}]</span>}
                </li>
              ))}
            </ul>
      )}
      {err && <p className="mt-2 text-sm text-red-400"><span aria-hidden>⚠️ </span>{err}</p>}
    </div>
  )
}
