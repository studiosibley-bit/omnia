import type { Space } from './model/types'
import type { Patch } from './patch'

/**
 * Spaces never share a name (audit S7, D85): a copy, an import or a second
 * example gets "(copy)", then "(copy 2)", "(copy 3)"…
 */

/** `wanted` if no other space has it, else the first free "(copy N)" name. */
export function uniqueSpaceTitle(taken: Iterable<string>, wanted: string): string {
  const names = new Set([...taken].map((t) => t.trim().toLowerCase()))
  const free = (t: string) => !names.has(t.toLowerCase())
  if (free(wanted)) return wanted
  // A copy of a copy is "X (copy 2)", not "X (copy) (copy)".
  const base = wanted.replace(/ \(copy(?: \d+)?\)$/, '')
  for (let n = 1; ; n++) {
    const title = `${base} (copy${n === 1 ? '' : ` ${n}`})`
    if (free(title)) return title
  }
}

/** A newly built space (an example) under another name. */
export function retitleSpace<R extends { space: Space; patches: Patch[] }>(r: R, title: string): R {
  if (r.space.title === title) return r
  const space = { ...r.space, title }
  return {
    ...r,
    space,
    patches: r.patches.map((p) =>
      p.table === 'spaces' && p.id === space.id ? { ...p, after: space } : p,
    ),
  }
}
