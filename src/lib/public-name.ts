// Public-site naming rule: people appear as "Firstname L." (first name + last initial).
// Used anywhere a member's name could reach a logged-out visitor.

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v', 'phd', 'md'])
const FALLBACK = 'A Brusader'

/** "Dana Q. Fakebrewer" → "Dana F."; "Dana" → "Dana"; null / roster sentinels → "A Brusader". */
export function publicName(full: string | null | undefined, last?: string | null): string {
  const raw = [full, last].map((s) => (s ?? '').trim()).filter(Boolean).join(' ')
  // Roster placeholders like "[Partner of X - UPDATE]" are never a real name.
  if (!raw || /[[\]@]/.test(raw)) return FALLBACK
  const parts = raw
    .replace(/["“”‘’']([^"“”‘’']*)["“”‘’']/g, ' ') // drop quoted nicknames: Allan 'Shiny' X
    .split(/\s+/)
    .map((p) => p.replace(/[.,]+$/, ''))
    .filter(Boolean)
  while (parts.length > 1 && SUFFIXES.has(parts[parts.length - 1].toLowerCase())) parts.pop()
  if (parts.length === 0) return FALLBACK
  const first = parts[0]
  if (parts.length === 1) return first
  const initial = parts[parts.length - 1].match(/\p{L}/u)?.[0]
  return initial ? `${first} ${initial.toUpperCase()}.` : first
}
