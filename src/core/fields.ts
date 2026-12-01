import { isLive, type SpaceDoc } from './doc'
import { connectionsOf, linkIndex } from './graph'
import { isoToDay } from './realDates'
import type { Entity, Field, FieldKey, FieldValue, FictionalDate, ID } from './model/types'

/*
 * Lookups by field *role* (key) rather than label, so layouts keep working
 * after a user renames "Part of" to "Located in" or "Done" to "Finished".
 */

export function fieldByKey(entity: Entity, key: FieldKey): Field | undefined {
  return entity.fields.find((f) => f.key === key)
}

export function valueByKey(entity: Entity, key: FieldKey): FieldValue | undefined {
  return fieldByKey(entity, key)?.value
}

export function isDone(entity: Entity): boolean {
  return valueByKey(entity, 'done') === true
}

export function dateSort(entity: Entity, key: FieldKey = 'date'): number | null {
  const v = valueByKey(entity, key) as FictionalDate | null | undefined
  return v && typeof v === 'object' && 'sort' in v ? v.sort : null
}

/** Entries this entry points to through its field with `key` (e.g. its "Part of"). */
export function refsByKey(doc: SpaceDoc, entityId: ID, key: FieldKey): Entity[] {
  const entity = doc.entities[entityId]
  const field = entity && fieldByKey(entity, key)
  if (!field) return []
  return (linkIndex(doc).byEntity.get(entityId) ?? [])
    .filter((l) => l.fromId === entityId && l.fieldId === field.id && isLive(l))
    .map((l) => doc.entities[l.toId])
    .filter((e): e is Entity => !!e && isLive(e))
}

/** Entries that point at this one through their field with `key` (e.g. places "Part of" it). */
export function referrersByKey(doc: SpaceDoc, entityId: ID, key: FieldKey): Entity[] {
  const out: Entity[] = []
  for (const l of linkIndex(doc).byEntity.get(entityId) ?? []) {
    if (l.toId !== entityId || !l.fieldId || !isLive(l)) continue
    const from = doc.entities[l.fromId]
    if (!from || !isLive(from)) continue
    if (from.fields.some((f) => f.id === l.fieldId && f.key === key)) out.push(from)
  }
  return out.sort((a, b) => a.title.localeCompare(b.title))
}

/**
 * The chain of places containing this one, outermost first:
 * The Tidelands › Saltmere › (this). Safe against loops (A part of B part of A).
 */
export function ancestors(doc: SpaceDoc, entityId: ID, key: FieldKey = 'partOf'): Entity[] {
  const up =
    key === 'partOf' ? (id: ID) => parentOf(doc, id) : (id: ID) => refsByKey(doc, id, key)[0]
  const chain: Entity[] = []
  const seen = new Set<ID>([entityId])
  let current = up(entityId)
  while (current && !seen.has(current.id) && chain.length < 50) {
    chain.unshift(current)
    seen.add(current.id)
    current = up(current.id)
  }
  return chain
}

/**
 * What this sits inside: its Part of field, or else a plain "part of"
 * connection to one of the same kind (both mean the same hierarchy, D44).
 */
export function parentOf(doc: SpaceDoc, entityId: ID): Entity | undefined {
  const field = refsByKey(doc, entityId, 'partOf')[0]
  if (field) return field
  const self = doc.entities[entityId]
  return connectionsOf(doc, entityId).find(
    (c) =>
      c.link.fromId === entityId &&
      c.link.kind.trim().toLowerCase() === 'part of' &&
      c.other.typeId === self?.typeId,
  )?.other
}

/** What sits inside this one (sub-topics, places within), either way of saying it. */
export function childrenOfEntry(doc: SpaceDoc, entityId: ID): Entity[] {
  const self = doc.entities[entityId]
  const out = new Map<ID, Entity>()
  for (const e of referrersByKey(doc, entityId, 'partOf')) out.set(e.id, e)
  for (const c of connectionsOf(doc, entityId)) {
    if (
      c.link.toId === entityId &&
      c.link.kind.trim().toLowerCase() === 'part of' &&
      c.other.typeId === self?.typeId
    )
      out.set(c.other.id, c.other)
  }
  return [...out.values()]
}

/** Tasks linked to a project, and how many are done. */
export function projectProgress(doc: SpaceDoc, projectId: ID) {
  const tasks = referrersByKey(doc, projectId, 'project')
  const done = tasks.filter(isDone).length
  return { tasks, done, total: tasks.length, ratio: tasks.length ? done / tasks.length : 0 }
}

/** A real calendar due date as a day number (see realDates), or null. */
export function dueDay(entity: Entity): number | null {
  const v = valueByKey(entity, 'due') as FictionalDate | null | undefined
  return v && typeof v === 'object' && 'iso' in v && v.iso ? isoToDay(v.iso) : null
}
