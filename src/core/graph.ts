import { isLive, type SpaceDoc } from './doc'
import { mentionedIds } from './mentions'
import { ideaRoleOfOther } from './relations'
import type { Entity, ID, Link, OutlineNode, RichContent, WritingDoc } from './model/types'
import { isOutline } from './outline'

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

/* ------------------------------------------------------------------ */
/* Mentions                                                            */
/* ------------------------------------------------------------------ */

const mentionCache = new WeakMap<SpaceDoc['entities'], ReadonlyMap<ID, readonly Entity[]>>()

/**
 * Who mentions whom: for each entry, the live entries whose text (summary,
 * text fields, bullets) contains an @-mention of it. Derived, never stored.
 */
export function mentionIndex(doc: SpaceDoc): ReadonlyMap<ID, readonly Entity[]> {
  const hit = mentionCache.get(doc.entities)
  if (hit) return hit
  const index = new Map<ID, Entity[]>()
  for (const e of Object.values(doc.entities)) {
    if (!isLive(e)) continue
    for (const id of idsMentionedBy(e)) {
      const list = index.get(id)
      if (list) list.push(e)
      else index.set(id, [e])
    }
  }
  mentionCache.set(doc.entities, index)
  return index
}

/** Every entry an entry's own text @-mentions (summary, text fields, bullets). */
function idsMentionedBy(e: Entity): Set<ID> {
  const ids = new Set<ID>()
  const scan = (text: string) => {
    for (const id of mentionedIds(text)) if (id !== e.id) ids.add(id)
  }
  scan(e.summary)
  for (const f of e.fields) {
    if (typeof f.value === 'string') scan(f.value)
    else if (isOutline(f.value)) {
      const walk = (nodes: readonly OutlineNode[]) =>
        nodes.forEach((n) => {
          scan(n.text)
          walk(n.children)
        })
      walk(f.value.nodes)
    }
  }
  return ids
}

/** Live entries this one @-mentions, in the order first mentioned (N1, D93). */
export function mentionsFrom(doc: SpaceDoc, entityId: ID): Entity[] {
  const e = doc.entities[entityId]
  if (!e) return []
  return [...idsMentionedBy(e)]
    .map((id) => doc.entities[id])
    .filter((x): x is Entity => !!x && isLive(x))
}

/** Live entries that mention this one, most recently edited first. */
export function mentionedIn(doc: SpaceDoc, entityId: ID): Entity[] {
  return [...(mentionIndex(doc).get(entityId) ?? [])].sort((a, b) => b.updatedAt - a.updatedAt)
}

/**
 * Planning (D44): what's connected to a project through its tasks — an idea
 * for one of its tasks, someone helping with one — as if connected to the
 * project itself ("idea for a task"). Things already connected directly, and
 * other tasks, are left out.
 */
export function viaTasks(doc: SpaceDoc, projectId: ID, taskTypeId: ID): Connection[] {
  const direct = connectionsOf(doc, projectId)
  const tasks = direct.filter((c) => c.other.typeId === taskTypeId).map((c) => c.other)
  const seen = new Set<ID>([projectId, ...direct.map((c) => c.other.id)])
  const out: Connection[] = []
  for (const task of tasks) {
    for (const c of connectionsOf(doc, task.id)) {
      if (seen.has(c.other.id) || c.other.typeId === taskTypeId) continue
      seen.add(c.other.id)
      // What it is to the task, read from its side ("idea for"), + "a task".
      const reason = ideaRoleOfOther(c.link.kind, c.direction, c.link.directed)
      out.push({
        link: {
          ...c.link,
          id: `via:${c.other.id}:${c.link.id}`,
          fromId: c.other.id,
          toId: projectId,
          kind: `${reason} a task`,
          directed: true,
          fieldId: 'via',
        },
        other: c.other,
        direction: 'in',
      })
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Mentions in writing (audit L1)                                      */
/* ------------------------------------------------------------------ */

export interface WritingMention {
  document: WritingDoc
  /** How many times the entry is mentioned in it. */
  count: number
}

const writingCache = new WeakMap<object, ReadonlyMap<ID, WritingMention[]>>()

/** For each entry, the live documents whose text @-mentions it. Derived, never stored. */
export function writingMentionIndex(doc: SpaceDoc): ReadonlyMap<ID, WritingMention[]> {
  const documents = doc.documents ?? {}
  const hit = writingCache.get(documents)
  if (hit) return hit
  const index = new Map<ID, WritingMention[]>()
  for (const d of Object.values(documents)) {
    if (!isLive(d) || d.role !== 'document' || d.template || !d.content) continue
    const counts = new Map<ID, number>()
    const walk = (n: RichContent) => {
      // A mention, or a footnote citing a source (audit L6).
      const id =
        n.type === 'mention' ? n.attrs?.id : n.type === 'footnote' ? n.attrs?.sourceId : null
      if (typeof id === 'string' && id) counts.set(id, (counts.get(id) ?? 0) + 1)
      n.content?.forEach(walk)
    }
    walk(d.content)
    for (const [id, count] of counts) {
      const list = index.get(id)
      if (list) list.push({ document: d, count })
      else index.set(id, [{ document: d, count }])
    }
  }
  writingCache.set(documents, index)
  return index
}

/** Documents that mention this entry, most recently edited first. */
export function mentionedInWriting(doc: SpaceDoc, entityId: ID): WritingMention[] {
  return [...(writingMentionIndex(doc).get(entityId) ?? [])].sort(
    (a, b) => b.document.updatedAt - a.document.updatedAt,
  )
}
