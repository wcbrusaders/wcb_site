import Link from 'next/link'
import type { MemberCompView } from '@/lib/competitions'
import { nextAction, compTitle } from '@/lib/comp-format'
import { AvatarStack } from '@/components/ui'
import { NextRing, NextLine, CtaBar, compHref } from './shared'

// Upcoming-tab tile (server component), design "style A": countdown ring left; name, the next
// step (icon + verb + bold date), "you're in" pill + who's in; full-width CTA bar. The whole
// tile links to the detail page. Forms, shipping and chip-in live on the detail page only.
export function CompTile({ comp, nowMs }: { comp: MemberCompView; nowMs: number }) {
  const action = nextAction(comp, comp.myEntries, new Date(nowMs))
  const mine = comp.myEntries.length
  return (
    <div className="group relative h-full rounded-2xl border border-[#2c2c2c] p-4 bg-[linear-gradient(#1c1c1c,#161616)] transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)] flex flex-col gap-4">
      {/* Full-tile link overlay; the CTA bar sits above it (z-[1]) as its own link. */}
      <Link href={compHref(comp.id)} aria-label={`${compTitle(comp.name, comp.shippingDeadline)} — details`} className="absolute inset-0 rounded-2xl" />
      <div className="flex items-center gap-4">
        <NextRing action={action} nowMs={nowMs} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold leading-snug break-words group-hover:text-accent transition-colors">{compTitle(comp.name, comp.shippingDeadline)}</p>
          <NextLine action={action} nowMs={nowMs} className="mt-1" />
          {(mine > 0 || comp.allEntries.length > 0) && (
            <div className="flex items-center gap-2 flex-wrap mt-2">
              {mine > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#4ade80] bg-[#4ade80]/[0.13] whitespace-nowrap">
                  ✓ You&apos;re in · {mine} <span aria-hidden>🍺</span>
                </span>
              )}
              {comp.allEntries.length > 0 && <AvatarStack names={comp.allEntries.map((e) => e.memberName ?? 'Member')} size={26} max={5} />}
            </div>
          )}
        </div>
      </div>
      <div className="mt-auto"><CtaBar cta={action.cta} /></div>
    </div>
  )
}
