import { createStore, type StoreApi } from 'zustand/vanilla'
import { applyPatches, type SpaceDoc } from '../core/doc'
import {
  emptyHistory,
  record,
  redo as redoStep,
  undo as undoStep,
  type History,
} from '../core/history'
import { newId as defaultNewId } from '../core/ids'
import type { ID, Space } from '../core/model/types'
import { OpError, type OpContext } from '../core/ops'
import { changeKey, patchesToChanges, type Change, type Patch } from '../core/patch'
import type { StorageAdapter } from '../storage/adapter'

/**
 * The workspace store: the in-memory state of the app plus autosave.
 *
 *   UI ──perform(op)──▶ patches ──▶ in-memory state (instant)
 *                               ├─▶ undo history
 *                               └─▶ save queue ──(debounced)──▶ storage adapter
 */

export type SaveStatus = 'saved' | 'saving' | 'error'

export interface SaveState {
  status: SaveStatus
  lastSavedAt?: number
  error?: string
}

type OpResult = Patch[] | { patches: Patch[] }

export interface PerformOptions {
  /** Rapid changes with the same key merge into one undo step (e.g. typing). */
  coalesceKey?: string
}

export interface WorkspaceState {
  ready: boolean
  spaces: Space[]
  doc: SpaceDoc | null
  history: History
  save: SaveState
  /** The last user-facing error (e.g. an invalid operation), for a toast. */
  lastError: string | null

  init(): Promise<void>
  openSpace(id: ID): Promise<boolean>
  closeSpace(): Promise<void>
  /** Run an operation. Returns its result, or null if it was refused. */
  perform<T extends OpResult>(
    label: string,
    fn: (ctx: OpContext, doc: SpaceDoc | null) => T,
    options?: PerformOptions,
  ): T | null
  undo(): string | null
  redo(): string | null
  /** Write any pending changes now. */
  flush(): Promise<void>
  /** Store an uploaded picture for a space; returns its id. */
  saveImage(
    spaceId: ID,
    image: { data: ArrayBuffer; mime: string; width: number; height: number },
  ): Promise<ID>
  /** A picture's bytes, or undefined if it's gone. */
  loadImage(id: ID): Promise<{ data: ArrayBuffer; mime: string } | undefined>
  /** Permanently delete a space (not undoable — confirm first). */
  purgeSpace(id: ID): Promise<void>
  clearError(): void
}

export interface WorkspaceOptions {
  adapter: StorageAdapter
  now?: () => number
  newId?: () => string
  saveDelay?: number
  retryDelay?: number
}

export type WorkspaceStore = StoreApi<WorkspaceState>

export function createWorkspaceStore({
  adapter,
  now = Date.now,
  newId = defaultNewId,
  saveDelay = 400,
  retryDelay = 3000,
}: WorkspaceOptions): WorkspaceStore {
  const ctx: OpContext = { now, newId }
  const pending = new Map<string, Change>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let inFlight: Promise<void> | null = null

  const store = createStore<WorkspaceState>()((set, get) => {
    /** Apply patches to memory and queue them for saving. */
    function apply(patches: readonly Patch[]) {
      if (patches.length === 0) return
      set((s) => ({
        spaces: applyToSpaces(s.spaces, patches),
        doc: s.doc ? applyPatches(s.doc, patches) : null,
      }))
      for (const change of patchesToChanges(patches)) {
        const key = changeKey(change)
        pending.delete(key)
        pending.set(key, change)
      }
      set({ save: { ...get().save, status: 'saving' } })
      schedule(saveDelay)
    }

    function schedule(delay: number) {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        void get().flush()
      }, delay)
    }

    async function writePending(): Promise<void> {
      while (pending.size > 0) {
        const batch = [...pending.values()]
        pending.clear()
        try {
          await adapter.write(batch)
        } catch (err) {
          // Put back anything not superseded by a newer edit, then retry later.
          for (const change of batch) {
            const key = changeKey(change)
            if (!pending.has(key)) pending.set(key, change)
          }
          set({ save: { ...get().save, status: 'error', error: messageOf(err) } })
          schedule(retryDelay)
          return
        }
      }
      set({ save: { status: 'saved', lastSavedAt: now() } })
    }

    return {
      ready: false,
      spaces: [],
      doc: null,
      history: emptyHistory(),
      save: { status: 'saved' },
      lastError: null,

      async init() {
        const spaces = await adapter.listSpaces()
        set({ spaces, ready: true })
      },

      async openSpace(id) {
        await get().flush()
        const doc = await adapter.loadSpace(id)
        if (!doc) return false
        set({ doc, history: emptyHistory() })
        return true
      },

      async closeSpace() {
        await get().flush()
        set({ doc: null, history: emptyHistory() })
      },

      perform(label, fn, options) {
        let result
        try {
          result = fn(ctx, get().doc)
        } catch (err) {
          if (err instanceof OpError) {
            set({ lastError: err.message })
            return null
          }
          throw err
        }
        const patches = Array.isArray(result) ? result : result.patches
        apply(patches)
        set((s) => ({
          history: record(s.history, {
            label,
            patches,
            at: now(),
            ...(options?.coalesceKey ? { coalesceKey: options.coalesceKey } : {}),
          }),
        }))
        return result
      },

      undo() {
        const step = undoStep(get().history)
        if (!step) return null
        set({ history: step.history })
        apply(step.patches)
        return step.label
      },

      redo() {
        const step = redoStep(get().history)
        if (!step) return null
        set({ history: step.history })
        apply(step.patches)
        return step.label
      },

      async flush() {
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        // Serialise flushes so writes always land in order.
        while (inFlight) await inFlight
        if (pending.size === 0) return
        inFlight = writePending().finally(() => {
          inFlight = null
        })
        await inFlight
      },

      async saveImage(spaceId, image) {
        const id = newId()
        await adapter.putImage({ id, spaceId, ...image, createdAt: now() })
        return id
      },

      async loadImage(id) {
        const img = await adapter.getImage(id)
        return img ? { data: img.data, mime: img.mime } : undefined
      },

      async purgeSpace(id) {
        await get().flush()
        await adapter.purgeSpace(id)
        set((s) => ({
          spaces: s.spaces.filter((sp) => sp.id !== id),
          doc: s.doc?.space.id === id ? null : s.doc,
          // History may reference the purged space; drop it to keep undo safe.
          history: emptyHistory(),
        }))
      },

      clearError() {
        set({ lastError: null })
      },
    }
  })

  return store
}

function applyToSpaces(spaces: Space[], patches: readonly Patch[]): Space[] {
  let next = spaces
  for (const p of patches) {
    if (p.table !== 'spaces') continue
    const rest = next.filter((s) => s.id !== p.id)
    next = p.after ? [...rest, p.after] : rest
  }
  return next
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/* ---------- Selectors ---------- */

export const liveSpaces = (s: WorkspaceState) =>
  s.spaces.filter((sp) => sp.deletedAt === undefined).sort((a, b) => b.updatedAt - a.updatedAt)

export const trashedSpaces = (s: WorkspaceState) =>
  s.spaces.filter((sp) => sp.deletedAt !== undefined).sort((a, b) => b.deletedAt! - a.deletedAt!)
