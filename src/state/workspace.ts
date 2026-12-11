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
import { exportBackup, exportSpace, importFile, referencedImageIds } from '../core/exchange'
import type {
  DocRevision,
  ID,
  ImageRecord,
  SnapshotRecord,
  Space,
  SpaceCopy,
} from '../core/model/types'
import { uniqueSpaceTitle } from '../core/spaceNames'
import { makeRevision } from '../core/writing'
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
  /**
   * false: save it, but leave it out of the undo history. For the Writing
   * Studio's words, whose editor keeps its own undo for typing (D67).
   */
  record?: boolean
}

export interface WorkspaceState {
  ready: boolean
  spaces: Space[]
  doc: SpaceDoc | null
  history: History
  save: SaveState
  /** The last user-facing error (e.g. an invalid operation), for a toast. */
  lastError: string | null
  /**
   * The one daily writing goal, for all spaces (D114), as saved in the app's
   * settings: a number, 0 for "no goal", or undefined if it's never been set.
   * Read it through `effectiveGoal` (core/writingStats).
   */
  dailyGoal: number | undefined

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
  /** Store pictures that already have ids (an example space's drawings). */
  putImages(
    spaceId: ID,
    images: ReadonlyArray<{
      id: ID
      data: ArrayBuffer
      mime: string
      width: number
      height: number
    }>,
  ): Promise<void>
  /** A picture's bytes, or undefined if it's gone. */
  loadImage(id: ID): Promise<{ data: ArrayBuffer; mime: string } | undefined>
  /* ---------- Document versions (D67) ---------- */
  listRevisions(documentId: ID): Promise<DocRevision[]>
  /** Keep the document's current words as a version. */
  keepRevision(
    documentId: ID,
    options?: { label?: string; auto?: boolean; batch?: ID },
  ): Promise<DocRevision | null>
  deleteRevision(id: ID): Promise<void>
  /** Store versions made elsewhere (an example story's earlier drafts). */
  putRevisions(revisions: readonly DocRevision[]): Promise<void>
  /* ---------- Safety net ---------- */
  /** A space as a `.storyworld` file. */
  exportSpaceFile(spaceId: ID): Promise<Uint8Array>
  /** Add the space(s) in a `.storyworld` or backup file as new copies. */
  importSpaceFile(bytes: Uint8Array, as?: { title?: string; copyOf?: SpaceCopy }): Promise<Space[]>
  /** A separate copy of a space, named "(copy)" (S9, D85). */
  duplicateSpace(id: ID): Promise<Space | undefined>
  /** Every space in one file; records the backup time. */
  backupAll(): Promise<Uint8Array>
  listSnapshots(spaceId: ID): Promise<Array<Omit<SnapshotRecord, 'data'>>>
  takeSnapshot(spaceId: ID, reason?: SnapshotRecord['reason']): Promise<void>
  snapshotBytes(id: ID): Promise<Uint8Array | undefined>
  /** Bring back a snapshot as a separate copy (never overwrites). */
  restoreSnapshot(id: ID): Promise<Space | undefined>
  getSetting<T>(key: string): Promise<T | undefined>
  setSetting<T>(key: string, value: T): Promise<void>
  /** Set the daily goal for all spaces; undefined or 0 means no goal. */
  setDailyGoal(goal: number | undefined): Promise<void>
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

    /** A space's daily snapshot: taken when it's opened, at most once a day. */
    const snapshotting = new Set<ID>()
    async function autoSnapshot(spaceId: ID) {
      // Opening a space can trigger this twice in quick succession; only one runs.
      if (snapshotting.has(spaceId)) return
      snapshotting.add(spaceId)
      try {
        const [latest] = await adapter.listSnapshots(spaceId)
        if (latest && now() - latest.createdAt < 86_400_000) return
        await get().takeSnapshot(spaceId, 'auto')
      } catch (err) {
        console.warn('Snapshot failed', err)
      } finally {
        snapshotting.delete(spaceId)
      }
    }

    async function writePending(): Promise<void> {
      while (pending.size > 0) {
        const batch = [...pending.values()]
        pending.clear()
        try {
          await adapter.write(batch)
          void adapter.setSetting('lastEditAt', now()).catch(() => {})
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
      dailyGoal: undefined,

      async init() {
        const spaces = await adapter.listSpaces()
        const dailyGoal = await adapter.getSetting<number>('dailyGoal').catch(() => undefined)
        set({ spaces, dailyGoal, ready: true })
      },

      async openSpace(id) {
        await get().flush()
        const doc = await adapter.loadSpace(id)
        if (!doc) return false
        set({ doc, history: emptyHistory() })
        void autoSnapshot(id)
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
        if (options?.record === false) return result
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

      async listRevisions(documentId) {
        return adapter.listRevisions(documentId)
      },

      async keepRevision(documentId, options) {
        const d = get().doc?.documents[documentId]
        if (!d || d.role === 'folder') return null
        const revision = makeRevision(d, ctx, options)
        await adapter.putRevision(revision)
        return revision
      },

      async deleteRevision(id) {
        await adapter.deleteRevision(id)
      },

      async putRevisions(revisions) {
        for (const r of revisions) await adapter.putRevision(r)
      },

      async saveImage(spaceId, image) {
        const id = newId()
        await adapter.putImage({ id, spaceId, ...image, createdAt: now() })
        return id
      },

      async putImages(spaceId, images) {
        for (const image of images) await adapter.putImage({ ...image, spaceId, createdAt: now() })
      },

      async loadImage(id) {
        const img = await adapter.getImage(id)
        return img ? { data: img.data, mime: img.mime } : undefined
      },

      async exportSpaceFile(spaceId) {
        await get().flush()
        const doc = get().doc?.space.id === spaceId ? get().doc : await adapter.loadSpace(spaceId)
        if (!doc) throw new Error('Space not found')
        const images: ImageRecord[] = []
        for (const imageId of referencedImageIds(doc)) {
          const img = await adapter.getImage(imageId)
          if (img) images.push(img)
        }
        // Every document's saved versions travel with it (D69).
        const revisions: DocRevision[] = []
        for (const d of Object.values(doc.documents ?? {}))
          if (d.role === 'document') revisions.push(...(await adapter.listRevisions(d.id)))
        return exportSpace(doc, images, now(), revisions)
      },

      async importSpaceFile(bytes, as) {
        const imported = importFile(bytes, newId)
        const added: Space[] = []
        for (const data of imported) {
          const taken = get()
            .spaces.filter((sp) => sp.deletedAt === undefined)
            .map((sp) => sp.title)
          // Never two spaces with one name (S7).
          const title = uniqueSpaceTitle(taken, as?.title ?? data.space.title)
          const { copyOf: _was, ...rest } = data.space
          const space: Space = {
            ...rest,
            title,
            updatedAt: now(),
            ...(as?.copyOf ? { copyOf: as.copyOf } : {}),
          }
          const changes: Change[] = [
            { table: 'spaces', op: 'put', record: space },
            ...data.projects.map((record): Change => ({ table: 'projects', op: 'put', record })),
            ...data.entityTypes.map((record): Change => ({
              table: 'entityTypes',
              op: 'put',
              record,
            })),
            ...data.entities.map((record): Change => ({ table: 'entities', op: 'put', record })),
            ...data.links.map((record): Change => ({ table: 'links', op: 'put', record })),
            ...data.maps.map((record): Change => ({ table: 'maps', op: 'put', record })),
            ...data.mapNodes.map((record): Change => ({ table: 'mapNodes', op: 'put', record })),
            ...data.mapEdges.map((record): Change => ({ table: 'mapEdges', op: 'put', record })),
            ...data.plans.map((record): Change => ({ table: 'plans', op: 'put', record })),
            ...data.mapItems.map((record): Change => ({ table: 'mapItems', op: 'put', record })),
            ...data.documents.map((record): Change => ({ table: 'documents', op: 'put', record })),
          ]
          for (const img of data.images) await adapter.putImage(img)
          await adapter.write(changes)
          for (const r of data.revisions) await adapter.putRevision(r)
          added.push(space)
          set((s) => ({ spaces: [...s.spaces, space] }))
        }
        return added
      },

      async backupAll() {
        await get().flush()
        const spaces = get().spaces.filter((sp) => sp.deletedAt === undefined)
        const files = []
        for (const sp of spaces) {
          files.push({ title: sp.title, bytes: await get().exportSpaceFile(sp.id) })
        }
        const bytes = exportBackup(files, now())
        await adapter.setSetting('lastBackupAt', now())
        return bytes
      },

      listSnapshots: (spaceId) => adapter.listSnapshots(spaceId),

      async takeSnapshot(spaceId, reason = 'manual') {
        const bytes = await get().exportSpaceFile(spaceId)
        await adapter.putSnapshot({
          id: newId(),
          spaceId,
          createdAt: now(),
          reason,
          size: bytes.byteLength,
          data: bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ) as ArrayBuffer,
        })
        // Keep the last 14 automatic and 20 manual snapshots per space.
        const all = await adapter.listSnapshots(spaceId)
        const excess = [
          ...all.filter((x) => x.reason === 'auto').slice(14),
          ...all.filter((x) => x.reason === 'manual').slice(20),
        ]
        for (const x of excess) await adapter.deleteSnapshot(x.id)
      },

      async snapshotBytes(id) {
        const snap = await adapter.getSnapshot(id)
        return snap ? new Uint8Array(snap.data) : undefined
      },

      async restoreSnapshot(id) {
        const snap = await adapter.getSnapshot(id)
        if (!snap) return undefined
        const original = get().spaces.find((sp) => sp.id === snap.spaceId)
        const name = original?.title ?? 'Space'
        const when = new Date(snap.createdAt).toLocaleString(undefined, {
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
        // Written directly (not through perform), so restoring never touches undo history.
        const [space] = await get().importSpaceFile(new Uint8Array(snap.data), {
          title: `${name} (restored from ${when})`,
          copyOf: { title: name, at: snap.createdAt, how: 'snapshot' },
        })
        return space
      },

      async duplicateSpace(id) {
        const original = get().spaces.find((sp) => sp.id === id)
        if (!original) return undefined
        const bytes = await get().exportSpaceFile(id)
        const [space] = await get().importSpaceFile(bytes, {
          copyOf: { title: original.title, at: now(), how: 'duplicate' },
        })
        return space
      },

      getSetting: (key) => adapter.getSetting(key),
      setSetting: (key, value) => adapter.setSetting(key, value),

      async setDailyGoal(goal) {
        const value = goal && goal > 0 ? Math.round(goal) : 0
        set({ dailyGoal: value })
        await adapter.setSetting('dailyGoal', value)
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
