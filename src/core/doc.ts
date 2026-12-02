import type {
  Entity,
  EntityType,
  ID,
  Link,
  MapEdge,
  MapItem,
  MapNode,
  MindMap,
  Project,
  Space,
  StoryPlan,
  WritingDoc,
} from './model/types'
import type { Patch } from './patch'

/**
 * Everything in one space, held in memory while the space is open (D6).
 * Treated as immutable: applying patches returns a new doc, touching only the
 * tables that changed, so React can cheaply tell what to re-render.
 */
export interface SpaceDoc {
  space: Space
  projects: Readonly<Record<ID, Project>>
  entityTypes: Readonly<Record<ID, EntityType>>
  entities: Readonly<Record<ID, Entity>>
  links: Readonly<Record<ID, Link>>
  maps: Readonly<Record<ID, MindMap>>
  mapNodes: Readonly<Record<ID, MapNode>>
  mapEdges: Readonly<Record<ID, MapEdge>>
  mapItems: Readonly<Record<ID, MapItem>>
  documents: Readonly<Record<ID, WritingDoc>>
  plans: Readonly<Record<ID, StoryPlan>>
}

export function emptyDoc(space: Space): SpaceDoc {
  return {
    space,
    projects: {},
    entityTypes: {},
    entities: {},
    links: {},
    maps: {},
    mapNodes: {},
    mapEdges: {},
    mapItems: {},
    documents: {},
    plans: {},
  }
}

export function docFromRecords(
  space: Space,
  records: {
    projects: Project[]
    entityTypes: EntityType[]
    entities: Entity[]
    links: Link[]
    maps?: MindMap[]
    mapNodes?: MapNode[]
    mapEdges?: MapEdge[]
    mapItems?: MapItem[]
    documents?: WritingDoc[]
    plans?: StoryPlan[]
  },
): SpaceDoc {
  const byId = <T extends { id: ID }>(rows: T[]) =>
    Object.fromEntries(rows.map((r) => [r.id, r])) as Record<ID, T>
  return {
    space,
    projects: byId(records.projects),
    entityTypes: byId(records.entityTypes),
    entities: byId(records.entities),
    links: byId(records.links),
    maps: byId(records.maps ?? []),
    mapNodes: byId(records.mapNodes ?? []),
    mapEdges: byId(records.mapEdges ?? []),
    mapItems: byId(records.mapItems ?? []),
    documents: byId(records.documents ?? []),
    plans: byId(records.plans ?? []),
  }
}

/** Apply patches (their `after` side) to a doc. Patches for other spaces are ignored. */
export function applyPatches(doc: SpaceDoc, patches: readonly Patch[]): SpaceDoc {
  let next = doc
  const copied = new Set<string>()

  for (const p of patches) {
    if (p.table === 'spaces') {
      if (p.id === next.space.id && p.after) next = { ...next, space: p.after }
      continue
    }
    const record = p.after ?? p.before
    if (record && record.spaceId !== doc.space.id) continue

    if (!copied.has(p.table)) {
      next = { ...next, [p.table]: { ...next[p.table] } }
      copied.add(p.table)
    }
    const table = next[p.table] as Record<ID, unknown>
    if (p.after) table[p.id] = p.after
    else delete table[p.id]
  }
  return next
}

/* ---------- Common queries ---------- */

export const isLive = (r: { deletedAt?: number }) => r.deletedAt === undefined

export function liveEntities(doc: SpaceDoc): Entity[] {
  return Object.values(doc.entities).filter(isLive)
}

export function entityTypesInOrder(doc: SpaceDoc): EntityType[] {
  return Object.values(doc.entityTypes)
    .filter(isLive)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
}

export function entitiesOfType(doc: SpaceDoc, typeId: ID): Entity[] {
  return liveEntities(doc)
    .filter((e) => e.typeId === typeId)
    .sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }),
    )
}

/**
 * Kinds of entry offered for "Create “name” as …" wherever you link to
 * something new: the preferred kind first (a field's own kind, a scene's
 * place), then people, then everything else in sidebar order.
 */
export function typesForNew(doc: SpaceDoc, preferred?: ID | null): EntityType[] {
  const all = entityTypesInOrder(doc)
  const first = all.filter((t) => t.id === preferred)
  const people = all.filter(
    (t) => !first.includes(t) && (t.presetKey === 'person' || t.presetKey === 'character'),
  )
  return [...first, ...people, ...all.filter((t) => !first.includes(t) && !people.includes(t))]
}
