import type { RecordMap, TableName } from './model/types'

/**
 * A Patch records one record's state before and after a change.
 *  - before = null  → the record was created
 *  - after  = null  → the record was hard-deleted
 * Because both sides are kept, any list of patches can be inverted (undo),
 * re-applied (redo) and turned into storage writes (autosave).
 */
export type Patch = {
  [T in TableName]: {
    table: T
    id: string
    before: RecordMap[T] | null
    after: RecordMap[T] | null
  }
}[TableName]

/** A storage write: put the record, or delete it by id. */
export type Change = {
  [T in TableName]:
    { table: T; op: 'put'; record: RecordMap[T] } | { table: T; op: 'delete'; id: string }
}[TableName]

/** The patches that undo `patches` (reverse order, before/after swapped). */
export function invertPatches(patches: readonly Patch[]): Patch[] {
  return patches
    .slice()
    .reverse()
    .map((p) => ({ ...p, before: p.after, after: p.before }) as Patch)
}

/**
 * Combine two consecutive patch lists into one, keeping the earliest `before`
 * and the latest `after` per record. Used to merge rapid edits (typing) into a
 * single undo step. A record created and then deleted disappears entirely.
 */
export function mergePatches(first: readonly Patch[], second: readonly Patch[]): Patch[] {
  const merged = new Map<string, Patch>()
  for (const p of [...first, ...second]) {
    const key = `${p.table}:${p.id}`
    const existing = merged.get(key)
    if (existing) {
      merged.set(key, { ...existing, after: p.after } as Patch)
    } else {
      merged.set(key, p)
    }
  }
  return [...merged.values()].filter((p) => !(p.before === null && p.after === null))
}

/** Turn patches into the minimal set of storage writes (last write per record wins). */
export function patchesToChanges(patches: readonly Patch[]): Change[] {
  const latest = new Map<string, Change>()
  for (const p of patches) {
    const key = `${p.table}:${p.id}`
    latest.delete(key) // keep insertion order = order of last touch
    latest.set(
      key,
      p.after === null
        ? ({ table: p.table, op: 'delete', id: p.id } as Change)
        : ({ table: p.table, op: 'put', record: p.after } as Change),
    )
  }
  return [...latest.values()]
}

export function changeKey(c: Change): string {
  return `${c.table}:${c.op === 'put' ? c.record.id : c.id}`
}
