import { invertPatches, mergePatches, type Patch } from './patch'

/**
 * Undo/redo history. Pure data + functions; the workspace store holds it.
 *
 * Rapid edits with the same `coalesceKey` (e.g. typing into one field) are
 * merged into a single undo step if they arrive within COALESCE_MS.
 */

export interface HistoryEntry {
  label: string
  patches: Patch[]
  at: number
  coalesceKey?: string
}

export interface History {
  past: HistoryEntry[]
  future: HistoryEntry[]
}

export const COALESCE_MS = 1500
export const HISTORY_LIMIT = 300

export const emptyHistory = (): History => ({ past: [], future: [] })

export function record(history: History, entry: HistoryEntry): History {
  if (entry.patches.length === 0) return history
  const last = history.past[history.past.length - 1]
  if (
    last &&
    entry.coalesceKey !== undefined &&
    last.coalesceKey === entry.coalesceKey &&
    entry.at - last.at <= COALESCE_MS
  ) {
    const merged: HistoryEntry = {
      ...last,
      patches: mergePatches(last.patches, entry.patches),
      at: entry.at,
    }
    return { past: [...history.past.slice(0, -1), merged], future: [] }
  }
  const past = [...history.past, entry]
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT)
  return { past, future: [] }
}

/** Returns the patches to apply to undo the last step, or null if nothing to undo. */
export function undo(
  history: History,
): { history: History; patches: Patch[]; label: string } | null {
  const entry = history.past[history.past.length - 1]
  if (!entry) return null
  return {
    history: { past: history.past.slice(0, -1), future: [entry, ...history.future] },
    patches: invertPatches(entry.patches),
    label: entry.label,
  }
}

export function redo(
  history: History,
): { history: History; patches: Patch[]; label: string } | null {
  const [entry, ...rest] = history.future
  if (!entry) return null
  return {
    history: { past: [...history.past, { ...entry, coalesceKey: undefined }], future: rest },
    patches: entry.patches,
    label: entry.label,
  }
}
