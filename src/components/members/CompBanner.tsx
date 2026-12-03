import { compTitle } from '@/lib/comp-format'
import Link from 'next/link'
import { CountdownChip, SectionLabel } from '@/components/ui'
import type { BannerItem } from '@/lib/competitions'
import { compMilestones } from '@/lib/hub'

// "Coming up" strip on the members hub: one row per open competition with
// urgency-colored countdown chips for its milestones (register → beer arrives
// → awards). The viewer's personal to-dos (computeBannerItems: register your
// entries / deliver your bottles / board shipping) ride under their comp row
// as chips with a short detail line. Server component.

export type ComingUpComp = {
  id: string; name: string
  registrationDeadline: Date; shippingDeadline: Date; resultsDate: Date | null
}

const TODO_LABEL: Record<BannerItem['kind'], string> = {
  register: 'Register entries',
  commit: 'Commit entries',
  deliver: 'Drop off bottles',
  ship: 'Ship club box',
}

export function CompBanner({ comps, items, now }: { comps: ComingUpComp[]; items: BannerItem[]; now: Date }) {
  if (comps.length === 0 && items.length === 0) return null
  const nowMs = now.getTime()
  const byComp = new Map<string, BannerItem[]>()
  for (const b of items) byComp.set(b.competitionId, [...(byComp.get(b.competitionId) ?? []), b])
  // A to-do for a comp not in the open list (shouldn't happen) still renders.
  const rows: { id: string; name: string; comp: ComingUpComp | null }[] = comps.map((c) => ({ id: c.id, name: compTitle(c.name, c.shippingDeadline), comp: c }))
  for (const b of items) {
    if (!rows.some((r) => r.id === b.competitionId)) rows.push({ id: b.competitionId, name: b.competitionName, comp: null })
  }

  return (
    <section>
      <SectionLabel icon="🗓️">Coming up</SectionLabel>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((c) => {
          const todos = byComp.get(c.id) ?? []
          return (
            <Link key={c.id} href={`/members/competitions/${c.id}`}
              className="group block rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:-translate-y-0.5 hover:border-accent/40 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span aria-hidden className="text-lg">🏆</span>
                <span className="font-semibold truncate group-hover:text-accent transition-colors">{c.name}</span>
                <span aria-hidden className="ml-auto text-foreground/40 group-hover:text-accent">→</span>
              </div>
              {c.comp && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {compMilestones(c.comp).map((m) => <CountdownChip key={m.key} label={m.label} date={m.date} now={nowMs} />)}
                </div>
              )}
              {todos.length > 0 && (
                <ul className="mt-3 pt-3 border-t border-[#2c2c2c] space-y-1.5">
                  {todos.map((t, i) => (
                    <li key={`${t.kind}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <CountdownChip label={`You: ${TODO_LABEL[t.kind]}`} date={t.date} now={nowMs} />
                      <span className="text-xs text-foreground/55">{t.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
