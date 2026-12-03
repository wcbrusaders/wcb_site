// Public homepage trophy case: this year's medal stats, the latest wins, curated club
// honors and a one-line SHA circuit standing. Server component, no hooks.
//
// PUBLIC PAGE: no brewer names — recent wins come without them and accoladeCredit() drops
// the brewer, both governed by PUBLIC_SHOW_BREWER_NAMES in src/lib/public-name.ts.
//
// Every data block is optional: `trophy` / `sha` are null when the DB or the SHA sheet is
// unavailable, and the curated honors (constants) always render on their own.
import { StatTile, medalInfo } from "@/components/ui";
import { AwardBadge } from "@/components/home/HomeVisuals";
import { HomeIcon } from "@/components/home/HomeIcon";
import { accoladeCredit, accoladeDetail, accoladeTitle, type ClubAccolade } from "@/lib/club-accolades";
import { trophyHeadline, type TrophyCase as TrophyData } from "@/lib/trophy-case";
import { SHA_STANDINGS_URL, shaClubLine, type ClubStanding } from "@/lib/sha-standings";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function TrophyCase({ trophy, accolades, shaClub, shaLabel }: {
  trophy: TrophyData | null;
  accolades: readonly ClubAccolade[];
  shaClub: ClubStanding | null;
  /** "SHA 2026 standings" (no year if the sheet title couldn't be read). */
  shaLabel: string;
}) {
  const hasStats = !!trophy && (trophy.medals > 0 || trophy.compsEntered > 0);
  return (
    <section aria-labelledby="trophy-case-title" className="py-12 md:py-16 border-y border-border/30 bg-card-bg/30">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.2em] text-foreground/50 mb-2">
            <span aria-hidden="true">🏆 </span>Trophy case
          </p>
          <h2 id="trophy-case-title" className="text-2xl md:text-3xl font-bold leading-tight">
            {hasStats ? trophyHeadline(trophy!) : "An award-winning club"}
          </h2>
        </div>

        {hasStats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <StatTile label="Medals" value={trophy!.medals} sub={`Podium finishes in ${trophy!.year}`} icon="🏅" />
            <StatTile label="Golds" value={trophy!.golds} sub="First place" icon="🥇" />
            <StatTile label="Best of Show" value={trophy!.bestOfShow} sub="Top of the whole comp" icon="🏆" />
            <StatTile label="Comps entered" value={trophy!.compsEntered} sub={`In ${trophy!.year}`} icon="📋" />
          </div>
        )}

        {trophy && trophy.recentWins.length > 0 && (
          <div className="mt-8">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45 mb-3">Recent wins</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {trophy.recentWins.map((w, i) => {
                const m = medalInfo(w.result);
                return (
                  <li key={i} className="flex items-start gap-3 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-3.5">
                    <span aria-hidden="true" className="text-2xl leading-none shrink-0 mt-0.5">{m?.icon ?? "🏅"}</span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/60">{m?.label ?? "Medal"}</p>
                      <p className="font-semibold leading-snug break-words">{w.beerName}</p>
                      {/* No brewer name on the public page unless PUBLIC_SHOW_BREWER_NAMES (lib/public-name.ts). */}
                      <p className="text-xs text-foreground/55 mt-0.5 break-words">{w.brewer ? `${w.compTitle} · ${w.brewer}` : w.compTitle}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-8">
          <h3 className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45 mb-3">Club honors</h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {accolades.map((a) => (
              <li key={a.id}>
                <AwardBadge icon={a.icon} title={accoladeTitle(a)} detail={accoladeDetail(a)} credit={accoladeCredit(a) || undefined} />
              </li>
            ))}
          </ul>
        </div>

        {shaClub && (
          <a
            href={SHA_STANDINGS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border/60 hover:border-accent/60 bg-background/60 px-4 py-3 text-sm transition-colors"
          >
            <span aria-hidden="true">🎯</span>
            <span className="font-semibold text-foreground/90">{shaClubLine(shaClub)}</span>
            <span className="text-foreground/55 tabular-nums">· {plural(shaClub.points, "pt")}</span>
            <span className="text-foreground/45"><span className="hidden sm:inline">· </span>{shaLabel}</span>
            <HomeIcon name="external" className="w-4 h-4 ml-auto text-foreground/40 group-hover:text-accent transition-colors" />
            <span className="sr-only"> (opens the SHA circuit standings in a new tab)</span>
          </a>
        )}
      </div>
    </section>
  );
}
