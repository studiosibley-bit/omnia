import { docFromRecords } from '../core/doc'
import {
  TABLES,
  type DocRevision,
  type ID,
  type ImageRecord,
  type SnapshotRecord,
  type RecordMap,
  type TableName,
} from '../core/model/types'
import type { Change } from '../core/patch'
import type { StorageAdapter } from './adapter'

/** In-memory storage for tests and previews. Copies records so callers can't mutate stored data. */
export function createMemoryAdapter(): StorageAdapter & { failNextWrite: () => void } {
  const tables = Object.fromEntries(TABLES.map((t) => [t, new Map()])) as {
    [T in TableName]: Map<ID, RecordMap[T]>
  }
  const settings = new Map<string, unknown>()
  const images = new Map<ID, ImageRecord>()
  const snapshots = new Map<ID, SnapshotRecord>()
  const revisions = new Map<ID, DocRevision>()
  let shouldFail = false
  const clone = <T>(v: T): T => structuredClone(v)

  const inSpace = <T extends TableName>(table: T, spaceId: ID) =>
    [...tables[table].values()]
      .filter((r) => (r as { spaceId?: ID }).spaceId === spaceId)
      .map(clone)

  return {
    async listSpaces() {
      return [...tables.spaces.values()].map(clone)
    },

    async loadSpace(spaceId) {
      const space = tables.spaces.get(spaceId)
      if (!space) return null
      return docFromRecords(clone(space), {
        projects: inSpace('projects', spaceId),
        entityTypes: inSpace('entityTypes', spaceId),
        entities: inSpace('entities', spaceId),
        links: inSpace('links', spaceId),
        maps: inSpace('maps', spaceId),
        mapNodes: inSpace('mapNodes', spaceId),
        mapEdges: inSpace('mapEdges', spaceId),
        plans: inSpace('plans', spaceId),
        mapItems: inSpace('mapItems', spaceId),
        documents: inSpace('documents', spaceId),
      })
    },

    async write(changes: readonly Change[]) {
      if (shouldFail) {
        shouldFail = false
        throw new Error('Simulated write failure')
      }
      for (const c of changes) {
        const table = tables[c.table] as Map<ID, unknown>
        if (c.op === 'put') table.set(c.record.id, clone(c.record))
        else table.delete(c.id)
      }
    },

    async putImage(image) {
      images.set(image.id, { ...image, data: image.data.slice(0) })
    },

    async getImage(id) {
      const img = images.get(id)
      return img ? { ...img, data: img.data.slice(0) } : undefined
    },

    async listSnapshots(spaceId) {
      return [...snapshots.values()]
        .filter((x) => x.spaceId === spaceId)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(({ data: _d, ...meta }) => meta)
    },

    async getSnapshot(id) {
      const x = snapshots.get(id)
      return x ? { ...x, data: x.data.slice(0) } : undefined
    },

    async putSnapshot(snapshot) {
      snapshots.set(snapshot.id, { ...snapshot, data: snapshot.data.slice(0) })
    },

    async deleteSnapshot(id) {
      snapshots.delete(id)
    },

    async listRevisions(documentId) {
      return [...revisions.values()]
        .filter((r) => r.documentId === documentId)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(clone)
    },

    async putRevision(revision) {
      revisions.set(revision.id, clone(revision))
    },

    async deleteRevision(id) {
      revisions.delete(id)
    },

    async purgeSpace(spaceId) {
      for (const [id, r] of revisions) if (r.spaceId === spaceId) revisions.delete(id)
      for (const [id, x] of snapshots) if (x.spaceId === spaceId) snapshots.delete(id)
      tables.spaces.delete(spaceId)
      for (const [id, img] of images) if (img.spaceId === spaceId) images.delete(id)
      for (const t of TABLES) {
        if (t === 'spaces') continue
        for (const [id, r] of tables[t]) {
          if ((r as { spaceId: ID }).spaceId === spaceId) tables[t].delete(id)
        }
      }
    },

    async getSetting<T>(key: string) {
      return settings.get(key) as T | undefined
    },

    async setSetting(key, value) {
      settings.set(key, clone(value))
    },

    close() {},

    failNextWrite() {
      shouldFail = true
    },
  }
}
