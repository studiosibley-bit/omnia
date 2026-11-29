import { isLive, type SpaceDoc } from './doc'
import type { Entity, ID, Link } from './model/types'

/**
 * Derived relationship index. Backlinks are never stored — they're computed
 * from the links table, so they can never drift out of sync (D8).
 */

export interface Connection {
  link: Link
  /** The entry on the other end. */
  other: Entity
  /** 'out' = this entry → other; 'in' = other → this entry. Undirected links are 'out' from both sides. */
  direction: 'out' | 'in'
}

export interface LinkIndex {
  byEntity: ReadonlyMap<ID, readonly Link[]>
}

const cache = new WeakMap<SpaceDoc['links'], LinkIndex>()

/** Builds (and caches per links-table version) an index from entity id → links touching it. */
export function linkIndex(doc: SpaceDoc): LinkIndex {
  const hit = cache.get(doc.links)
  if (hit) return hit
  const byEntity = new Map<ID, Link[]>()
  const push = (id: ID, link: Link) => {
    const list = byEntity.get(id)
    if (list) list.push(link)
    else byEntity.set(id, [link])
  }
  for (const link of Object.values(doc.links)) {
    if (!isLive(link)) continue
    push(link.fromId, link)
    push(link.toId, link)
  }
  const index = { byEntity }
  cache.set(doc.links, index)
  return index
}

/** All live connections of an entry, hiding links whose other end is in the trash. */
export function connectionsOf(doc: SpaceDoc, entityId: ID): Connection[] {
  const links = linkIndex(doc).byEntity.get(entityId) ?? []
  const out: Connection[] = []
  for (const link of links) {
    const outgoing = link.fromId === entityId
    const other = doc.entities[outgoing ? link.toId : link.fromId]
    if (!other || !isLive(other)) continue
    out.push({ link, other, direction: outgoing || !link.directed ? 'out' : 'in' })
  }
  return out.sort(
    (a, b) => a.link.kind.localeCompare(b.link.kind) || a.other.title.localeCompare(b.other.title),
  )
}

/** Entries linked through a specific entity-reference field. */
export function fieldRefs(doc: SpaceDoc, entityId: ID, fieldId: ID): Connection[] {
  return connectionsOf(doc, entityId).filter(
    (c) => c.link.fieldId === fieldId && c.link.fromId === entityId,
  )
}

/** Every link kind used in the space, most used first — powers autocomplete. */
export function linkKinds(doc: SpaceDoc): string[] {
  const counts = new Map<string, number>()
  for (const link of Object.values(doc.links)) {
    if (isLive(link) && !link.fieldId) counts.set(link.kind, (counts.get(link.kind) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
}
