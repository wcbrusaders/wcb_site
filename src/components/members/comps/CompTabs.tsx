import Link from 'next/link'

export type CompTab = 'upcoming' | 'mine' | 'results' | 'officer'

const TABS: { key: CompTab; label: string; icon: string }[] = [
  { key: 'upcoming', label: 'Upcoming', icon: '⏳' },
  { key: 'mine', label: 'My beers', icon: '🍺' },
  { key: 'results', label: 'Results', icon: '🏅' },
  { key: 'officer', label: 'Officer', icon: '🚚' },
]

/** Resolve ?tab= to a tab this viewer may see (unknown / non-board officer → upcoming). */
export function parseCompTab(raw: string | string[] | undefined, isBoard: boolean): CompTab {
  const t = Array.isArray(raw) ? raw[0] : raw
  if (t === 'mine' || t === 'results') return t
  if (t === 'officer' && isBoard) return t
  return 'upcoming'
}

// Server-rendered tab bar: plain links to ?tab=… (no client state).
export function CompTabs({ active, isBoard }: { active: CompTab; isBoard: boolean }) {
  const tabs = TABS.filter((t) => t.key !== 'officer' || isBoard)
  return (
    <nav aria-label="Competitions" className="grid gap-1 rounded-2xl border border-[#2c2c2c] bg-[#161616] p-1 mb-6"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => {
        const on = t.key === active
        return (
          <Link key={t.key} href={t.key === 'upcoming' ? '/members/competitions' : `/members/competitions?tab=${t.key}`}
            aria-current={on ? 'page' : undefined}
            className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-1 py-2 text-xs sm:text-sm font-semibold transition-colors ${
              on ? 'bg-accent text-background' : 'text-foreground/60 hover:text-foreground hover:bg-white/[0.04]'}`}>
            <span aria-hidden>{t.icon}</span><span className="whitespace-nowrap">{t.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
