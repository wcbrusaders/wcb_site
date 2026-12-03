import type { TocEntry } from '@/lib/ui/doc-toc'

// Tap-to-jump contents for a long governance document: a collapsed summary tile that opens
// into a grid of numbered section tiles. Server component (native <details>, no JS).
export function DocContents({ toc }: { toc: TocEntry[] }) {
  if (toc.length < 2) return null
  return (
    <details className="group mt-6 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)]">
      <summary className="flex items-center gap-3 cursor-pointer list-none p-4 min-h-14 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="w-10 h-10 shrink-0 rounded-xl grid place-items-center text-xl bg-accent/15">📑</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">Contents</span>
          <span className="block text-xs text-foreground/50">Jump to a section</span>
        </span>
        <span className="text-2xl font-bold tabular-nums text-foreground">{toc.length}</span>
        <span aria-hidden className="text-foreground/50 transition-transform group-open:rotate-90">›</span>
      </summary>
      <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-4 pb-4">
        {toc.map((t, i) => (
          <li key={t.id} className="min-w-0">
            <a href={`#${t.id}`}
              className="flex items-center gap-3 h-full min-h-12 rounded-xl border border-border/50 bg-background/40 px-3 py-2 hover:border-accent/50 transition-colors">
              <span className="w-7 h-7 shrink-0 rounded-full grid place-items-center text-xs font-bold bg-[#2c2c2c] text-foreground/80 tabular-nums">{i + 1}</span>
              <span className="min-w-0">
                {t.kicker && <span className="block text-[10px] uppercase tracking-wide text-foreground/45 break-words">{t.kicker}</span>}
                <span className="block text-sm font-medium leading-snug break-words">{t.label}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </details>
  )
}
