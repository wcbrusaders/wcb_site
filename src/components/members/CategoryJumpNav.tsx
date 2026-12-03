'use client'

import { categorySlug } from '@/lib/lending'

// Sticky chip row that jump-scrolls to each equipment category section (icon + name + count).
// Anchors target the section ids produced by `categorySlug` (shared with the page,
// which lives in the framework-free lib so a server component can also call it).
// Negative margins match the page's px-4 / md:px-6 gutter so it never overflows at 375px.
export function CategoryJumpNav({ categories }: { categories: { name: string; icon: string; count: number }[] }) {
  if (categories.length <= 1) return null
  return (
    <nav aria-label="Equipment categories" className="sticky top-14 z-30 -mx-4 px-4 md:-mx-6 md:px-6 py-3 mb-6 bg-background/85 backdrop-blur border-b border-border/40 overflow-x-auto">
      <div className="flex gap-2 w-max">
        {categories.map((c) => (
          <a
            key={c.name}
            href={`#${categorySlug(c.name)}`}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-foreground/75 hover:text-foreground border border-border/50 hover:border-accent/50 rounded-full px-3 py-1.5 min-h-9 transition-colors"
          >
            <span aria-hidden>{c.icon}</span>{c.name}
            <span className="text-foreground/45 tabular-nums">{c.count}</span>
          </a>
        ))}
      </div>
    </nav>
  )
}
