/**
 * A topic's hub (D44, D97): everything about a subject in one place — whatever
 * links to it, mentions it, or is tagged with its name — and, below those, what
 * its sub-topics gather, so a broad topic ("Glass") isn't empty while its
 * narrower ones ("Colour in glass") are full. Writing that mentions any of them
 * is included. The topic's own parents and sub-topics are left out: they have
 * their own places on the page.
 */
import { isLive, type SpaceDoc } from './doc'
import { ancestors, childrenOfEntry } from './fields'
import { connectionsOf, mentionedIn, mentionedInWriting } from './graph'
import type { Entity, ID, WritingDoc } from './model/types'

export interface HubItem<T> {
  item: T
  /** The sub-topic it was found through; absent when it's on this topic itself. */
  via?: Entity
}

export interface TopicHub {
  entries: HubItem<Entity>[]
  writing: HubItem<WritingDoc>[]
}

/** Sub-topics at every depth, nearest first (safe against loops). */
export function subtopicsDeep(doc: SpaceDoc, topicId: ID): Entity[] {
  const self = doc.entities[topicId]
  const out: Entity[] = []
  const seen = new Set<ID>([topicId])
  const queue = [topicId]
  while (queue.length && out.length < 500) {
    const id = queue.shift()!
    for (const c of childrenOfEntry(doc, id)) {
      if (seen.has(c.id) || c.typeId !== self?.typeId) continue
      seen.add(c.id)
      out.push(c)
      queue.push(c.id)
    }
  }
  return out
}

function gathered(doc: SpaceDoc, topic: Entity): Entity[] {
  const found = new Map<ID, Entity>()
  for (const c of connectionsOf(doc, topic.id)) found.set(c.other.id, c.other)
  for (const e of mentionedIn(doc, topic.id)) found.set(e.id, e)
  const tag = topic.title.trim().toLowerCase()
  if (tag) {
    for (const e of Object.values(doc.entities)) {
      if (isLive(e) && e.id !== topic.id && e.tags.some((t) => t.toLowerCase() === tag)) {
        found.set(e.id, e)
      }
    }
  }
  return [...found.values()]
}

export function topicHub(doc: SpaceDoc, topicId: ID): TopicHub {
  const topic = doc.entities[topicId]
  if (!topic) return { entries: [], writing: [] }
  const subs = subtopicsDeep(doc, topicId)
  const skip = new Set<ID>([topicId, ...subs.map((s) => s.id)])
  for (const a of ancestors(doc, topicId)) skip.add(a.id)

  const entries = new Map<ID, HubItem<Entity>>()
  const writing = new Map<ID, HubItem<WritingDoc>>()
  for (const t of [topic, ...subs]) {
    const via = t.id === topicId ? undefined : t
    for (const e of gathered(doc, t)) {
      if (skip.has(e.id) || entries.has(e.id)) continue
      entries.set(e.id, via ? { item: e, via } : { item: e })
    }
    for (const { document } of mentionedInWriting(doc, t.id)) {
      if (writing.has(document.id)) continue
      writing.set(document.id, via ? { item: document, via } : { item: document })
    }
  }
  return { entries: [...entries.values()], writing: [...writing.values()] }
}
