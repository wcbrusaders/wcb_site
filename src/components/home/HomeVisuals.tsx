// Homepage-only presentational pieces (server-safe, no hooks).
// Shared primitives (StatTile etc.) come from '@/components/ui'; these are the
// bits that only make sense on the public landing page.

// ── AwardBadge — trophy medallion + award name + where/when ───────────────────
export function AwardBadge({ icon = "🏆", title, detail, credit }: { icon?: string; title: string; detail: string; credit?: string }) {
  return (
    <div className="h-full flex items-center gap-4 rounded-2xl border border-[#ffd34d]/30 bg-[linear-gradient(135deg,rgba(255,211,77,0.10),rgba(255,149,0,0.04))] p-4 md:p-5">
      <span
        aria-hidden="true"
        className="shrink-0 w-14 h-14 rounded-full grid place-items-center text-3xl bg-[#ffd34d]/15 ring-2 ring-[#ffd34d]/40 shadow-[0_0_24px_rgba(255,211,77,0.15)]"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-[#ffe08a] leading-tight">{title}</p>
        <p className="text-sm text-foreground/55 mt-1">{detail}</p>
        {credit && <p className="text-xs text-foreground/70 mt-1.5 leading-snug">{credit}</p>}
      </div>
    </div>
  );
}

// ── FermentTile — one thing members ferment ───────────────────────────────────
export function FermentTile({ icon, label }: { icon: string; label: string }) {
  return (
    <li className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] px-2 py-4 text-center transition-colors hover:border-accent/40">
      <span aria-hidden="true" className="text-3xl md:text-4xl leading-none">{icon}</span>
      <span className="text-xs md:text-sm font-medium text-foreground/80">{label}</span>
    </li>
  );
}

// ── PathwayCard — colour-coded pathway with a 5-tier level track ──────────────
export type PathwayTone = "blue" | "purple" | "orange";
const TONE: Record<PathwayTone, { hex: string; text: string; border: string }> = {
  blue: { hex: "#60a5fa", text: "text-blue-400", border: "border-blue-500/30 hover:border-blue-500/60" },
  purple: { hex: "#c084fc", text: "text-purple-400", border: "border-purple-500/30 hover:border-purple-500/60" },
  orange: { hex: "#ff9500", text: "text-accent", border: "border-accent/30 hover:border-accent/60" },
};

export function PathwayCard({ icon, name, tagline, focus, tone, tiers }: {
  icon: string; name: string; tagline: string; focus: string[]; tone: PathwayTone; tiers: number
}) {
  const t = TONE[tone];
  return (
    <div className={`h-full rounded-2xl border p-5 md:p-6 bg-[linear-gradient(#1c1c1c,#161616)] transition-colors ${t.border}`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="w-12 h-12 rounded-xl grid place-items-center text-2xl shrink-0"
          style={{ background: `color-mix(in srgb, ${t.hex} 18%, transparent)` }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className={`font-semibold text-lg leading-tight ${t.text}`}>{name}</h3>
          <p className="text-sm text-foreground/55">{tagline}</p>
        </div>
      </div>

      <ul className="flex flex-wrap gap-1.5 mt-4" aria-label={`${name} topics`}>
        {focus.map((f) => (
          <li key={f} className="text-xs rounded-full border border-border/60 px-2.5 py-1 text-foreground/70">{f}</li>
        ))}
      </ul>

      {/* Level progression: tier 1 (Foundations) → tier N (Expert), rising intensity. */}
      <div className="mt-5" role="img" aria-label={`${name} pathway: ${tiers} tiers from Foundations to Expert`}>
        <div className="flex items-end gap-1.5 h-10">
          {Array.from({ length: tiers }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="flex-1 rounded-md"
              style={{
                height: `${30 + (70 * i) / Math.max(1, tiers - 1)}%`,
                background: `color-mix(in srgb, ${t.hex} ${30 + (70 * i) / Math.max(1, tiers - 1)}%, #2c2c2c)`,
              }}
            />
          ))}
        </div>
        <div className="flex justify-between mt-2 text-[10px] uppercase tracking-wide text-foreground/50">
          <span>Foundations</span>
          <span>Expert</span>
        </div>
      </div>
    </div>
  );
}
