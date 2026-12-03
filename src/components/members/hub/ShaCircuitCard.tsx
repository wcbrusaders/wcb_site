import { Avatar, SectionLabel } from '@/components/ui'
import { SHA_STANDINGS_URL, rankLabel, shaTitle, type IndividualStandings, type ShaStandings } from '@/lib/sha-standings'

// Members hub: the club's SHA circuit standing (Club of the Year) + our best placers in
// Brewer of the Year and Mead/Cider Maker of the Year. Server component; render only when
// getShaStandings() returned data (it's null on any fetch/parse failure).
// Members-only page, so full names are fine here (they're on the public SHA sheet anyway).

const pts = (n: number) => `${n} pt${n === 1 ? '' : 's'}`

function People({ title, icon, s, noun }: { title: string; icon: string; s: IndividualStandings | null; noun: string }) {
  return (
    <div className="rounded-xl border border-[#2c2c2c] bg-background/40 p-3.5 min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">
        <span aria-hidden>{icon} </span>{title}
      </p>
      {!s ? (
        <p className="text-sm text-foreground/50 mt-2">Standings unavailable</p>
      ) : s.members.length === 0 ? (
        <p className="text-sm text-foreground/50 mt-2">No Brusaders on the board yet</p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {s.members.map((m) => {
            const name = `${m.firstName} ${m.lastName}`.trim()
            return (
              <li key={`${name}-${m.rank}`} className="flex items-center gap-2.5">
                <Avatar name={name} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
                <span className="text-sm font-bold tabular-nums">{rankLabel(m)}</span>
                <span className="text-xs text-foreground/55 tabular-nums w-14 text-right">{pts(m.points)}</span>
              </li>
            )
          })}
        </ul>
      )}
      {s && <p className="text-xs text-foreground/45 mt-2.5 tabular-nums">Leader {pts(s.leaderPoints)} · {s.entrants} {noun}</p>}
    </div>
  )
}

export function ShaCircuitCard({ sha }: { sha: ShaStandings }) {
  const c = sha.club
  return (
    <section aria-labelledby="sha-circuit-title">
      <SectionLabel icon="🎯">SHA Circuit</SectionLabel>
      <div className="rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="sha-circuit-title" className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">
              Club of the Year · {shaTitle(sha.season)}
            </h2>
            <p className="mt-1.5 flex items-baseline gap-2">
              <span className="text-5xl font-bold tabular-nums leading-none">{rankLabel(c)}</span>
              <span className="text-foreground/60">of {c.clubs} clubs</span>
            </p>
            <p className="text-sm text-foreground/60 mt-2 tabular-nums">
              {pts(c.points)}{c.rank > 1 ? ` · leader ${pts(c.leaderPoints)}` : ' · leading the circuit'}
            </p>
          </div>
          <a href={SHA_STANDINGS_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-accent hover:underline whitespace-nowrap">
            Full standings ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
          <People title="Brewer of the Year" icon="🍺" s={sha.brewer} noun="brewers" />
          <People title="Mead/Cider Maker" icon="🍯" s={sha.meadCider} noun="makers" />
        </div>
      </div>
    </section>
  )
}
