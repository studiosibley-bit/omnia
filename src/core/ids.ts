import { monotonicFactory } from 'ulid'

/**
 * IDs are ULIDs: globally unique, and they sort by creation time.
 * The monotonic factory guarantees ordering even within the same millisecond.
 */
const next = monotonicFactory()

export function newId(): string {
  return next()
}

/** Deterministic ID generator for tests: "id-1", "id-2", … */
export function sequentialIds(prefix = 'id'): () => string {
  let n = 0
  return () => `${prefix}-${++n}`
}
