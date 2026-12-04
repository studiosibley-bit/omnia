import Dexie, { type Transaction } from 'dexie'
import { docFromRecords } from '../core/doc'
import type {
  Entity,
  EntityType,
  ID,
  ImageRecord,
  Link,
  MapEdge,
  MapItem,
  MapNode,
  MindMap,
  Project,
  SnapshotRecord,
  Space,
  DocRevision,
  WritingDoc,
  StoryPlan,
  TableName,
} from '../core/model/types'
import type { Change } from '../core/patch'
import { newId } from '../core/ids'
import { upgradeAtlasZones } from '../core/atlas'
import { liftDrafts } from '../core/manuscript'
import { linkProjectEntries } from '../core/projectLinks'
import {
  consolidateV5,
  upgradeEntityV2,
  upgradeEntityV3,
  upgradeTypeV2,
  upgradeTypeV3,
} from '../core/migrations'
import type { StorageAdapter } from './adapter'

/**
 * IndexedDB storage via Dexie.
 *
 * SCHEMA VERSIONING
 * The database version is the latest entry in MIGRATIONS. To change the
 * schema, NEVER edit an existing entry — append a new one with a higher
 * version, the new index definitions, and an `upgrade` function that
 * rewrites old records. Dexie runs every missing upgrade in order when an
 * older database is opened, so users never lose data on update.
 */

export interface DbMigration {
  version: number
  /** Dexie index syntax: primary key first, then indexed fields. null drops a table. */
  stores: Record<string, string | null>
  upgrade?: (tx: Transaction) => void | PromiseLike<unknown>
}

export const MIGRATIONS: readonly DbMigration[] = [
  {
    version: 1,
    stores: {
      spaces: 'id',
      projects: 'id, spaceId',
      entityTypes: 'id, spaceId',
      entities: 'id, spaceId, typeId',
      links: 'id, spaceId, fromId, toId',
      settings: 'key',
    },
  },
  {
    // Entry types gain page layouts, list views and field keys (docs/ENTRY-TYPES.md).
    version: 2,
    stores: {},
    upgrade: async (tx) => {
      const spaces = new Map<string, Space>(
        (await tx.table<Space, string>('spaces').toArray()).map((s) => [s.id, s]),
      )
      const types = new Map<string, EntityType>()
      await tx
        .table<EntityType, string>('entityTypes')
        .toCollection()
        .modify((type, ref) => {
          const upgraded = upgradeTypeV2(type, spaces.get(type.spaceId))
          types.set(upgraded.id, upgraded)
          ref.value = upgraded
        })
      await tx
        .table<Entity, string>('entities')
        .toCollection()
        .modify((entity, ref) => {
          ref.value = upgradeEntityV2(entity, types.get(entity.typeId))
        })
    },
  },
  {
    // Notes, Ideas and Rules become Workflowy-style outlines; their text becomes bullets.
    version: 3,
    stores: {},
    upgrade: async (tx) => {
      const types = new Map<string, EntityType>()
      await tx
        .table<EntityType, string>('entityTypes')
        .toCollection()
        .modify((type, ref) => {
          const upgraded = upgradeTypeV3(type)
          types.set(upgraded.id, upgraded)
          ref.value = upgraded
        })
      await tx
        .table<Entity, string>('entities')
        .toCollection()
        .modify((entity, ref) => {
          ref.value = upgradeEntityV3(entity, types.get(entity.typeId), newId)
        })
    },
  },
  {
    // Uploaded pictures (covers, portraits), stored apart from the data they decorate.
    version: 4,
    stores: { images: 'id, spaceId' },
  },
  {
    // Fewer, better types: Culture/Religion/Species/Rule/Object → Lore; Organization → Group.
    version: 5,
    stores: {},
    upgrade: runConsolidation,
  },
  {
    // Re-run the (safe, repeatable) consolidation to pick up the "Notes" rename.
    version: 6,
    stores: {},
    upgrade: runConsolidation,
  },
  {
    // Daily snapshots: saved copies of each space, kept on this computer.
    version: 7,
    stores: { snapshots: 'id, spaceId, createdAt' },
  },
  {
    // Mind maps (Stage 2): maps, their cards and the lines between plain cards.
    version: 8,
    stores: {
      maps: 'id, spaceId',
      mapNodes: 'id, spaceId, mapId',
      mapEdges: 'id, spaceId, mapId',
    },
  },
  {
    // Story planner (Stage 3): one record per plan version of a story.
    version: 9,
    stores: { plans: 'id, spaceId, projectId' },
  },
  {
    // Drawn maps (D61): each icon, line, area and label on a map is its own record.
    version: 10,
    stores: { mapItems: 'id, spaceId, mapId' },
  },
  {
    // Districts and zones get their own see-through layer on top of each drawn map (D64).
    version: 11,
    stores: {},
    upgrade: async (tx) => {
      const maps = await tx.table<MindMap, string>('maps').toArray()
      for (const map of maps) {
        if (!map.atlas) continue
        const items = await tx
          .table<MapItem, string>('mapItems')
          .where('mapId')
          .equals(map.id)
          .toArray()
        const up = upgradeAtlasZones(map, items, newId)
        if (!up) continue
        if (up.map !== map) await tx.table('maps').put(up.map)
        if (up.items.length) await tx.table('mapItems').bulkPut(up.items)
      }
    },
  },
  {
    // The Writing Studio (D67): documents, and their saved versions (loaded when asked for).
    version: 12,
    stores: {
      documents: 'id, spaceId, projectId, parentId',
      docRevisions: 'id, spaceId, documentId',
    },
  },
  {
    // Scene drafts move from the plans into the Writing Studio as documents, with their
    // versions (D69). Nothing is lost; the plans keep their scenes.
    version: 13,
    stores: {},
    upgrade: async (tx) => {
      const spaces = await tx.table<Space, string>('spaces').toArray()
      for (const space of spaces) {
        const plans = await tx
          .table<StoryPlan, string>('plans')
          .where('spaceId')
          .equals(space.id)
          .toArray()
        if (!plans.length) continue
        const projects = await tx
          .table<Project, string>('projects')
          .where('spaceId')
          .equals(space.id)
          .toArray()
        const documents = await tx
          .table<WritingDoc, string>('documents')
          .where('spaceId')
          .equals(space.id)
          .toArray()
        const lifted = liftDrafts(
          space.id,
          plans,
          Object.fromEntries(projects.map((p) => [p.id, p])),
          documents,
          newId,
          Date.now(),
        )
        if (lifted.documents.length) await tx.table('documents').bulkPut(lifted.documents)
        if (lifted.revisions.length) await tx.table('docRevisions').bulkPut(lifted.revisions)
        if (lifted.plans.length) await tx.table('plans').bulkPut(lifted.plans)
      }
    },
  },
  {
    // Planning Projects hold their writing (D78): each Project entry gets the record that
    // holds its documents and word target. Nothing else changes.
    version: 14,
    stores: {},
    upgrade: async (tx) => {
      const ctx = { now: Date.now, newId }
      const spaces = await tx.table<Space, string>('spaces').toArray()
      for (const space of spaces) {
        if (space.kind !== 'planning') continue
        const where = <T>(table: string) =>
          tx.table<T, string>(table).where('spaceId').equals(space.id).toArray()
        const added = linkProjectEntries(
          space,
          await where<EntityType>('entityTypes'),
          await where<Entity>('entities'),
          await where<Project>('projects'),
          ctx,
        )
        if (added.length) await tx.table('projects').bulkPut(added)
      }
    },
  },
]

async function runConsolidation(tx: Transaction) {
  const ctx = { now: Date.now, newId }
  const spaces = await tx.table<Space, string>('spaces').toArray()
  for (const space of spaces) {
    const types = await tx
      .table<EntityType, string>('entityTypes')
      .where('spaceId')
      .equals(space.id)
      .toArray()
    const entities = await tx
      .table<Entity, string>('entities')
      .where('spaceId')
      .equals(space.id)
      .toArray()
    const changed = consolidateV5(space, types, entities, ctx)
    if (changed.types.length) await tx.table('entityTypes').bulkPut(changed.types)
    if (changed.entities.length) await tx.table('entities').bulkPut(changed.entities)
  }
}

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version

const DATA_TABLES: TableName[] = [
  'spaces',
  'projects',
  'entityTypes',
  'entities',
  'links',
  'maps',
  'mapNodes',
  'mapEdges',
  'plans',
  'mapItems',
  'documents',
]

export function openDatabase(
  name = 'story-studio',
  migrations: readonly DbMigration[] = MIGRATIONS,
): Dexie {
  const db = new Dexie(name)
  for (const m of migrations) {
    const v = db.version(m.version).stores(m.stores)
    if (m.upgrade) v.upgrade(m.upgrade)
  }
  return db
}

export function createIndexedDbAdapter(db: Dexie = openDatabase()): StorageAdapter {
  const bySpace = <T>(table: string, spaceId: ID) =>
    db.table<T, string>(table).where('spaceId').equals(spaceId).toArray()

  return {
    async listSpaces() {
      return db.table<Space, string>('spaces').toArray()
    },

    async loadSpace(spaceId) {
      return db.transaction('r', DATA_TABLES, async () => {
        const space = await db.table<Space, string>('spaces').get(spaceId)
        if (!space) return null
        const [
          projects,
          entityTypes,
          entities,
          links,
          maps,
          mapNodes,
          mapEdges,
          plans,
          mapItems,
          documents,
        ] = await Promise.all([
          bySpace<Project>('projects', spaceId),
          bySpace<EntityType>('entityTypes', spaceId),
          bySpace<Entity>('entities', spaceId),
          bySpace<Link>('links', spaceId),
          bySpace<MindMap>('maps', spaceId),
          bySpace<MapNode>('mapNodes', spaceId),
          bySpace<MapEdge>('mapEdges', spaceId),
          bySpace<StoryPlan>('plans', spaceId),
          bySpace<MapItem>('mapItems', spaceId),
          bySpace<WritingDoc>('documents', spaceId),
        ])
        return docFromRecords(space, {
          projects,
          entityTypes,
          entities,
          links,
          maps,
          mapNodes,
          mapEdges,
          plans,
          mapItems,
          documents,
        })
      })
    },

    async write(changes) {
      if (changes.length === 0) return
      // Group by table so each table gets one bulk put and one bulk delete.
      const puts = new Map<string, unknown[]>()
      const deletes = new Map<string, string[]>()
      for (const c of changes as readonly Change[]) {
        if (c.op === 'put') {
          const list = puts.get(c.table) ?? []
          list.push(c.record)
          puts.set(c.table, list)
        } else {
          const list = deletes.get(c.table) ?? []
          list.push(c.id)
          deletes.set(c.table, list)
        }
      }
      await db.transaction('rw', DATA_TABLES, async () => {
        for (const [table, records] of puts) await db.table(table).bulkPut(records)
        for (const [table, ids] of deletes) await db.table(table).bulkDelete(ids)
      })
    },

    async putImage(image) {
      await db.table<ImageRecord, string>('images').put(image)
    },

    async getImage(id) {
      return db.table<ImageRecord, string>('images').get(id)
    },

    async listSnapshots(spaceId) {
      const rows = await db
        .table<SnapshotRecord, string>('snapshots')
        .where('spaceId')
        .equals(spaceId)
        .toArray()
      return rows.sort((a, b) => b.createdAt - a.createdAt).map(({ data: _d, ...meta }) => meta)
    },

    async getSnapshot(id) {
      return db.table<SnapshotRecord, string>('snapshots').get(id)
    },

    async putSnapshot(snapshot) {
      await db.table<SnapshotRecord, string>('snapshots').put(snapshot)
    },

    async deleteSnapshot(id) {
      await db.table('snapshots').delete(id)
    },

    async listRevisions(documentId) {
      const rows = await db
        .table<DocRevision, string>('docRevisions')
        .where('documentId')
        .equals(documentId)
        .toArray()
      return rows.sort((a, b) => b.createdAt - a.createdAt)
    },

    async putRevision(revision) {
      await db.table<DocRevision, string>('docRevisions').put(revision)
    },

    async deleteRevision(id) {
      await db.table('docRevisions').delete(id)
    },

    async purgeSpace(spaceId) {
      await db.table('snapshots').where('spaceId').equals(spaceId).delete()
      await db.table('docRevisions').where('spaceId').equals(spaceId).delete()
      await db.transaction('rw', [...DATA_TABLES, 'images'], async () => {
        await db.table('images').where('spaceId').equals(spaceId).delete()
        for (const table of DATA_TABLES) {
          if (table === 'spaces') continue
          await db.table(table).where('spaceId').equals(spaceId).delete()
        }
        await db.table('spaces').delete(spaceId)
      })
    },

    async getSetting<T>(key: string) {
      const row = await db.table<{ key: string; value: T }, string>('settings').get(key)
      return row?.value
    },

    async setSetting(key, value) {
      await db.table('settings').put({ key, value })
    },

    close() {
      db.close()
    },
  }
}

/**
 * Ask the browser/webview not to evict our data under storage pressure.
 * Desktop (Tauri) storage isn't evicted anyway; this matters for the web build.
 */
export async function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unsupported'> {
  try {
    if (!navigator.storage?.persist) return 'unsupported'
    if (await navigator.storage.persisted()) return 'granted'
    return (await navigator.storage.persist()) ? 'granted' : 'denied'
  } catch {
    return 'unsupported'
  }
}
