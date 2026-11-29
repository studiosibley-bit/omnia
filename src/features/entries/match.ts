/**
 * Predictable search scoring for pickers and (later) the command palette.
 * Higher is better; 0 means "hide". Unlike fuzzy matching, "salt" only
 * matches things that actually contain "salt".
 */
export function matchScore(
  title: string,
  search: string,
  keywords: readonly string[] = [],
): number {
  const q = normalise(search)
  if (!q) return 1
  const t = normalise(title)
  if (t === q) return 1
  if (t.startsWith(q)) return 0.9
  if (t.split(/[\s\-–—_/,.]+/).some((word) => word.startsWith(q))) return 0.8
  if (t.includes(q)) return 0.6
  if (keywords.some((k) => normalise(k).startsWith(q))) return 0.3
  return 0
}

/** Lowercase and strip accents so "Ilse" matches "ilsé" and vice versa. */
function normalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}
