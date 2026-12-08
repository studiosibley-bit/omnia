/**
 * Operations: the ONLY way data changes (D7).
 *
 * Each operation is a pure function that reads the current state and returns
 * the patches describing the change. It never mutates anything itself. The
 * workspace store applies the patches, records them for undo and saves them.
 */
import { syncEntryProject } from './projectLinks'
import { applyPatches, isLive, type SpaceDoc } from './doc'
import { mentionedIds } from './mentions'
import { isOutline, toBulletText } from './outline'
import type {
  Entity,
  EntityType,
  Field,
  FieldDef,
  FieldKey,
  FieldKind,
  FieldValue,
  ID,
  Link,
  Project,
  ProjectKind,
  Space,
  SpaceKind,
} from './model/types'
import type { Patch } from './patch'
import { findPreset, PRESETS, SPACE_KIND_INFO, type TypePreset } from './presets'

export interface OpContext {
  now: () => number
  newId: () => string
}

export class OpError extends Error {
  override name = 'OpError'
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function cleanTitle(title: string, fallback: string): string {
  const t = title.trim().replace(/\s+/g, ' ')
  return t.length > 0 ? t : fallback
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new OpError(`${what} not found`)
  return value
}

export function emptyValue(kind: FieldKind): FieldValue {
  switch (kind) {
    case 'tags':
      return []
    case 'checkbox':
      return false
    case 'outline':
      return { nodes: [] }
    case 'number':
    case 'date':
    case 'entityRef':
      return null
    default:
      return ''
  }
}

export function presetToType(
  preset: TypePreset,
  spaceId: ID,
  order: number,
  ctx: OpContext,
): EntityType {
  const at = ctx.now()
  return {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId,
    presetKey: preset.key,
    name: preset.name,
    pluralName: preset.pluralName,
    icon: preset.icon,
    color: preset.color,
    order,
    layout: preset.layout,
    listView: preset.listView,
    ...(preset.listOptions ? { listOptions: { ...preset.listOptions } } : {}),
    fieldDefs: preset.fields.map((f) => ({
      id: ctx.newId(),
      label: f.label,
      kind: f.kind,
      ...(f.options ? { options: [...f.options] } : {}),
      ...(f.key ? { key: f.key } : {}),
    })),
  }
}

/* ------------------------------------------------------------------ */
/* Spaces                                                              */
/* ------------------------------------------------------------------ */

export function createSpace(
  input: { title: string; kind: SpaceKind; description?: string },
  ctx: OpContext,
): { space: Space; patches: Patch[] } {
  const at = ctx.now()
  const space: Space = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    title: cleanTitle(input.title, 'Untitled space'),
    kind: input.kind,
    description: input.description?.trim() ?? '',
    color: SPACE_KIND_INFO[input.kind].color,
  }
  const types = PRESETS[input.kind].map((p, i) => presetToType(p, space.id, i, ctx))
  return {
    space,
    patches: [
      { table: 'spaces', id: space.id, before: null, after: space },
      ...types.map((t): Patch => ({ table: 'entityTypes', id: t.id, before: null, after: t })),
    ],
  }
}

export function updateSpace(
  space: Space,
  changes: Partial<
    Pick<Space, 'title' | 'description' | 'color' | 'coverImageId' | 'writing' | 'copyOf'>
  >,
  ctx: OpContext,
): Patch[] {
  const after: Space = {
    ...space,
    ...changes,
    ...(changes.title !== undefined ? { title: cleanTitle(changes.title, space.title) } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'spaces', id: space.id, before: space, after }]
}

export function trashSpace(space: Space, ctx: OpContext): Patch[] {
  if (!isLive(space)) return []
  const at = ctx.now()
  return [
    {
      table: 'spaces',
      id: space.id,
      before: space,
      after: { ...space, deletedAt: at, updatedAt: at },
    },
  ]
}

export function restoreSpace(space: Space, ctx: OpContext): Patch[] {
  if (isLive(space)) return []
  const { deletedAt: _gone, ...rest } = space
  return [
    { table: 'spaces', id: space.id, before: space, after: { ...rest, updatedAt: ctx.now() } },
  ]
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export function createProject(
  doc: SpaceDoc,
  input: { title: string; kind: ProjectKind; description?: string },
  ctx: OpContext,
): { project: Project; patches: Patch[] } {
  const at = ctx.now()
  const project: Project = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    title: cleanTitle(input.title, 'Untitled project'),
    kind: input.kind,
    description: input.description?.trim() ?? '',
  }
  return { project, patches: [{ table: 'projects', id: project.id, before: null, after: project }] }
}

export function updateProject(
  doc: SpaceDoc,
  id: ID,
  changes: Partial<
    Pick<
      Project,
      | 'title'
      | 'kind'
      | 'description'
      | 'planId'
      | 'coverImageId'
      | 'songs'
      | 'moodboard'
      | 'wordTarget'
      | 'targetDate'
      | 'writingDays'
      | 'bookExport'
    >
  >,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.projects[id], 'Story')
  const after: Project = {
    ...before,
    ...changes,
    ...(changes.title !== undefined ? { title: changes.title.replace(/[\r\n]+/g, ' ') } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'projects', id, before, after }]
}

/* ------------------------------------------------------------------ */
/* Entity types                                                        */
/* ------------------------------------------------------------------ */

export function createEntityType(
  doc: SpaceDoc,
  input: Pick<EntityType, 'name' | 'pluralName' | 'icon' | 'color'> &
    Partial<Pick<EntityType, 'layout' | 'listView'>> & {
      fieldDefs?: Omit<FieldDef, 'id'>[]
    },
  ctx: OpContext,
): { type: EntityType; patches: Patch[] } {
  const at = ctx.now()
  const order = Math.max(-1, ...Object.values(doc.entityTypes).map((t) => t.order)) + 1
  const name = cleanTitle(input.name, 'Entry')
  const type: EntityType = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    name,
    pluralName: cleanTitle(input.pluralName, `${name}s`),
    icon: input.icon,
    color: input.color,
    order,
    layout: input.layout ?? 'standard',
    listView: input.listView ?? 'gallery',
    fieldDefs: (input.fieldDefs ?? []).map((f) => ({ ...f, id: ctx.newId() })),
  }
  return { type, patches: [{ table: 'entityTypes', id: type.id, before: null, after: type }] }
}

export function updateEntityType(
  doc: SpaceDoc,
  typeId: ID,
  changes: Partial<
    Pick<
      EntityType,
      | 'name'
      | 'pluralName'
      | 'icon'
      | 'color'
      | 'fieldDefs'
      | 'order'
      | 'layout'
      | 'listView'
      | 'listOptions'
    >
  >,
  ctx: OpContext,
): Patch[] {
  const type = must(doc.entityTypes[typeId], 'Type')
  const after: EntityType = { ...type, ...changes, updatedAt: ctx.now() }
  return [{ table: 'entityTypes', id: typeId, before: type, after }]
}

/** Remove an entry type. Refused while it still has entries, so nothing is orphaned. */
export function trashEntityType(doc: SpaceDoc, typeId: ID, ctx: OpContext): Patch[] {
  const type = must(doc.entityTypes[typeId], 'Type')
  const inUse = Object.values(doc.entities).some((e) => e.typeId === typeId && isLive(e))
  if (inUse) throw new OpError(`“${type.pluralName}” still has entries. Move or delete them first.`)
  const at = ctx.now()
  return [
    {
      table: 'entityTypes',
      id: typeId,
      before: type,
      after: { ...type, deletedAt: at, updatedAt: at },
    },
  ]
}

/** A new type that "works like" an existing preset: same tool, same starting fields. */
export function createTypeLike(
  doc: SpaceDoc,
  input: { name: string; pluralName: string; color: EntityType['color']; like: string },
  ctx: OpContext,
): { type: EntityType; patches: Patch[] } {
  const preset = findPreset(doc.space.kind, input.like)
  return createEntityType(
    doc,
    {
      name: input.name,
      pluralName: input.pluralName,
      icon: preset?.icon ?? 'StickyNote',
      color: input.color,
      layout: preset?.layout ?? 'standard',
      listView: preset?.listView ?? 'gallery',
      fieldDefs: (preset?.fields ?? [{ label: 'Notes', kind: 'longText' as const }]).map((f) => ({
        label: f.label,
        kind: f.kind,
        ...(f.options ? { options: [...f.options] } : {}),
        ...(f.key ? { key: f.key } : {}),
      })),
    },
    ctx,
  )
}

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

function fieldFromDef(def: FieldDef, ctx: OpContext): Field {
  return {
    id: ctx.newId(),
    label: def.label,
    kind: def.kind,
    value: emptyValue(def.kind),
    ...(def.options ? { options: [...def.options] } : {}),
    ...(def.key ? { key: def.key } : {}),
  }
}

export function createEntity(
  doc: SpaceDoc,
  input: { typeId: ID; title: string; containerId?: ID; summary?: string },
  ctx: OpContext,
): { entity: Entity; patches: Patch[] } {
  const type = must(doc.entityTypes[input.typeId], 'Type')
  const containerId = input.containerId ?? doc.space.id
  if (containerId !== doc.space.id) must(doc.projects[containerId], 'Project')

  const at = ctx.now()
  const entity: Entity = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    containerId,
    typeId: type.id,
    // Names stay plain text: "Call @Ana" is named "Call Ana" and connected to Ana.
    title: cleanTitle(plainMentions(input.title), `Untitled ${type.name.toLowerCase()}`),
    summary: input.summary ?? '',
    fields: type.fieldDefs.map((d) => fieldFromDef(d, ctx)),
    tags: [],
    imageIds: [],
  }
  const patches: Patch[] = [
    { table: 'entities', id: entity.id, before: null, after: entity },
    // A planning Project also holds writing (D78).
    ...syncEntryProject(doc, entity, ctx),
  ]
  let after = applyPatches(doc, patches)
  for (const id of new Set(mentionedIds(input.title))) {
    const other = after.entities[id]
    if (!other || other.deletedAt !== undefined) continue
    const link = addLink(after, { fromId: entity.id, toId: id, kind: 'involves' }, ctx)
    patches.push(...link.patches)
    after = applyPatches(after, link.patches)
  }
  return { entity, patches }
}

/** "Call @[Ana](id)" → "Call Ana". */
function plainMentions(title: string): string {
  return title.replace(/@\[([^\]\n]*)\]\([A-Za-z0-9_-]+\)/g, '$1')
}

/**
 * Create an entry already linked to another through one of its keyed fields —
 * e.g. a Task whose "Project" is this project, or a Location "Part of" this one.
 */
export function createLinkedEntity(
  doc: SpaceDoc,
  input: { typeId: ID; title: string; key: FieldKey; toId: ID },
  ctx: OpContext,
): { entity: Entity; patches: Patch[] } {
  const created = createEntity(doc, { typeId: input.typeId, title: input.title }, ctx)
  const field = created.entity.fields.find((f) => f.key === input.key)
  if (!field) return created
  const after = applyPatches(doc, created.patches)
  const link = addLink(
    after,
    { fromId: created.entity.id, toId: input.toId, kind: field.label, fieldId: field.id },
    ctx,
  )
  return { entity: created.entity, patches: [...created.patches, ...link.patches] }
}

/**
 * "Turn into a project": an Idea that's ready becomes a Project. The project
 * starts with the idea's name and summary, its bullets become the project's
 * goal, and the two stay linked ("became") so you can always trace it back.
 */
export function ideaToProject(
  doc: SpaceDoc,
  ideaId: ID,
  projectTypeId: ID,
  ctx: OpContext,
): { entity: Entity; patches: Patch[] } {
  const idea = must(doc.entities[ideaId], 'Idea')
  const created = createEntity(
    doc,
    { typeId: projectTypeId, title: idea.title, summary: idea.summary },
    ctx,
  )
  let after = applyPatches(doc, created.patches)
  const patches = [...created.patches]

  const body = idea.fields.find((f) => f.key === 'body' && f.kind === 'outline')
  const goal =
    created.entity.fields.find((f) => f.label.toLowerCase() === 'goal' && f.kind === 'longText') ??
    created.entity.fields.find((f) => f.kind === 'longText')
  if (body && goal && isOutline(body.value)) {
    const text = toBulletText(body.value)
    if (text) {
      const p = setFieldValue(after, created.entity.id, goal.id, text, ctx)
      after = applyPatches(after, p)
      patches.push(...p)
    }
  }
  const link = addLink(
    after,
    { fromId: ideaId, toId: created.entity.id, kind: 'became', directed: true },
    ctx,
  )
  patches.push(...link.patches)
  return { entity: created.entity, patches }
}

function entityPatch(
  doc: SpaceDoc,
  id: ID,
  change: (e: Entity) => Entity,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.entities[id], 'Entry')
  const after = { ...change(before), updatedAt: ctx.now() }
  // A planning Project's writing follows its name (D78).
  return [{ table: 'entities', id, before, after }, ...syncEntryProject(doc, after, ctx)]
}

export function updateEntity(
  doc: SpaceDoc,
  id: ID,
  changes: Partial<
    Pick<
      Entity,
      | 'title'
      | 'aliases'
      | 'summary'
      | 'tags'
      | 'containerId'
      | 'imageIds'
      | 'typeId'
      | 'songs'
      | 'mapImageId'
      | 'pins'
    >
  >,
  ctx: OpContext,
): Patch[] {
  if (changes.containerId && changes.containerId !== doc.space.id) {
    must(doc.projects[changes.containerId], 'Project')
  }
  if (changes.typeId) must(doc.entityTypes[changes.typeId], 'Type')
  return entityPatch(
    doc,
    id,
    (e) => ({
      ...e,
      ...changes,
      // Titles are stored as typed (so spaces aren't eaten mid-word); call
      // finishEntityTitle when editing ends to tidy and fill in a fallback.
      ...(changes.title !== undefined ? { title: changes.title.replace(/[\r\n]+/g, ' ') } : {}),
      ...(changes.tags ? { tags: normaliseTags(changes.tags) } : {}),
      ...(changes.aliases ? { aliases: normaliseAliases(changes.aliases) } : {}),
    }),
    ctx,
  )
}

/** Other names: trimmed, one of each (ignoring case), in the order given. */
export function normaliseAliases(aliases: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const a of aliases) {
    const name = a.replace(/\s+/g, ' ').trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push(name)
  }
  return out
}

/** Tidy an entry's title after editing: trim, collapse spaces, never leave it empty. */
export function finishEntityTitle(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const e = must(doc.entities[id], 'Entry')
  const typeName = doc.entityTypes[e.typeId]?.name.toLowerCase() ?? 'entry'
  const title = cleanTitle(e.title, `Untitled ${typeName}`)
  return title === e.title ? [] : entityPatch(doc, id, (x) => ({ ...x, title }), ctx)
}

export function normaliseTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ')
    const key = tag.toLowerCase()
    if (tag && !seen.has(key)) {
      seen.add(key)
      out.push(tag)
    }
  }
  return out
}

export function setFieldValue(
  doc: SpaceDoc,
  entityId: ID,
  fieldId: ID,
  value: FieldValue,
  ctx: OpContext,
): Patch[] {
  return entityPatch(
    doc,
    entityId,
    (e) => {
      must(
        e.fields.find((f) => f.id === fieldId),
        'Field',
      )
      return { ...e, fields: e.fields.map((f) => (f.id === fieldId ? { ...f, value } : f)) }
    },
    ctx,
  )
}

/**
 * Set the field with a given key (e.g. "done", "status"), adding it first if
 * this entry doesn't have one. Lets layouts offer e.g. a tick-box on any task,
 * even one whose "Done" field was removed.
 */
export function setFieldByKey(
  doc: SpaceDoc,
  entityId: ID,
  def: { key: FieldKey; label: string; kind: FieldKind; options?: string[] },
  value: FieldValue,
  ctx: OpContext,
): Patch[] {
  const entity = must(doc.entities[entityId], 'Entry')
  const existing = entity.fields.find((f) => f.key === def.key)
  if (existing) return setFieldValue(doc, entityId, existing.id, value, ctx)
  return entityPatch(
    doc,
    entityId,
    (e) => ({
      ...e,
      fields: [
        ...e.fields,
        {
          id: ctx.newId(),
          label: def.label,
          kind: def.kind,
          key: def.key,
          value,
          ...(def.options ? { options: def.options } : {}),
        },
      ],
    }),
    ctx,
  )
}

export function addField(
  doc: SpaceDoc,
  entityId: ID,
  input: { label: string; kind: FieldKind; options?: string[]; index?: number },
  ctx: OpContext,
): { field: Field; patches: Patch[] } {
  const field: Field = {
    id: ctx.newId(),
    label: cleanTitle(input.label, 'New field'),
    kind: input.kind,
    value: emptyValue(input.kind),
    ...(input.options ? { options: input.options } : {}),
  }
  const patches = entityPatch(
    doc,
    entityId,
    (e) => {
      const fields = [...e.fields]
      fields.splice(input.index ?? fields.length, 0, field)
      return { ...e, fields }
    },
    ctx,
  )
  return { field, patches }
}

export function updateField(
  doc: SpaceDoc,
  entityId: ID,
  fieldId: ID,
  changes: Partial<Pick<Field, 'label' | 'options'>>,
  ctx: OpContext,
): Patch[] {
  return entityPatch(
    doc,
    entityId,
    (e) => {
      const field = must(
        e.fields.find((f) => f.id === fieldId),
        'Field',
      )
      const label =
        changes.label !== undefined ? cleanTitle(changes.label, field.label) : field.label
      return {
        ...e,
        fields: e.fields.map((f) => (f.id === fieldId ? { ...f, ...changes, label } : f)),
      }
    },
    ctx,
  )
}

/** Removing a field also removes any links stored as its value. */
export function removeField(doc: SpaceDoc, entityId: ID, fieldId: ID, ctx: OpContext): Patch[] {
  const patches = entityPatch(
    doc,
    entityId,
    (e) => {
      must(
        e.fields.find((f) => f.id === fieldId),
        'Field',
      )
      return { ...e, fields: e.fields.filter((f) => f.id !== fieldId) }
    },
    ctx,
  )
  for (const link of Object.values(doc.links)) {
    if (link.fieldId === fieldId && link.fromId === entityId) {
      patches.push({ table: 'links', id: link.id, before: link, after: null })
    }
  }
  return patches
}

export function moveField(
  doc: SpaceDoc,
  entityId: ID,
  fieldId: ID,
  toIndex: number,
  ctx: OpContext,
): Patch[] {
  return entityPatch(
    doc,
    entityId,
    (e) => {
      const from = e.fields.findIndex((f) => f.id === fieldId)
      if (from < 0) throw new OpError('Field not found')
      const fields = [...e.fields]
      const [moved] = fields.splice(from, 1)
      fields.splice(Math.max(0, Math.min(toIndex, fields.length)), 0, moved!)
      return { ...e, fields }
    },
    ctx,
  )
}

/** Soft delete: the entry moves to the trash; its links are kept for restore. */
export function trashEntity(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const e = must(doc.entities[id], 'Entry')
  if (!isLive(e)) return []
  return entityPatch(doc, id, (x) => ({ ...x, deletedAt: ctx.now() }), ctx)
}

export function restoreEntity(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const e = must(doc.entities[id], 'Entry')
  if (isLive(e)) return []
  return entityPatch(
    doc,
    id,
    (x) => {
      const { deletedAt: _gone, ...rest } = x
      return rest
    },
    ctx,
  )
}

/** Permanently remove an entry and every link touching it. */
/**
 * A copy of an entry (S9, D85): its fields, pictures and connections, named
 * "(copy)". It sits next to the original, in the same story or the shared world.
 */
export function duplicateEntity(
  doc: SpaceDoc,
  id: ID,
  ctx: OpContext,
): { entity: Entity; patches: Patch[] } {
  const source = must(doc.entities[id], 'Entry')
  const at = ctx.now()
  const entity: Entity = {
    ...source,
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    title: `${source.title || 'Untitled'} (copy)`,
    fields: source.fields.map((f) => ({ ...f })),
    tags: [...source.tags],
    imageIds: [...source.imageIds],
    ...(source.pins ? { pins: source.pins.map((p) => ({ ...p, id: ctx.newId() })) } : {}),
    ...(source.songs ? { songs: source.songs.map((x) => ({ ...x, id: ctx.newId() })) } : {}),
  }
  const patches: Patch[] = [
    { table: 'entities', id: entity.id, before: null, after: entity },
    ...syncEntryProject(doc, entity, ctx),
  ]
  // The same connections, both ways.
  for (const link of Object.values(doc.links)) {
    if (link.deletedAt !== undefined || (link.fromId !== id && link.toId !== id)) continue
    const copy: Link = {
      ...link,
      id: ctx.newId(),
      createdAt: at,
      updatedAt: at,
      fromId: link.fromId === id ? entity.id : link.fromId,
      toId: link.toId === id ? entity.id : link.toId,
    }
    if (copy.fromId !== copy.toId)
      patches.push({ table: 'links', id: copy.id, before: null, after: copy })
  }
  return { entity, patches }
}

export function purgeEntity(doc: SpaceDoc, id: ID): Patch[] {
  const e = must(doc.entities[id], 'Entry')
  const patches: Patch[] = [{ table: 'entities', id, before: e, after: null }]
  for (const link of Object.values(doc.links)) {
    if (link.fromId === id || link.toId === id) {
      patches.push({ table: 'links', id: link.id, before: link, after: null })
    }
  }
  return patches
}

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

export function addLink(
  doc: SpaceDoc,
  input: { fromId: ID; toId: ID; kind: string; directed?: boolean; notes?: string; fieldId?: ID },
  ctx: OpContext,
): { link: Link; patches: Patch[] } {
  if (input.fromId === input.toId) throw new OpError('An entry can’t link to itself')
  must(doc.entities[input.fromId], 'Entry')
  must(doc.entities[input.toId], 'Linked entry')

  const at = ctx.now()
  const link: Link = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    fromId: input.fromId,
    toId: input.toId,
    kind: cleanTitle(input.kind, 'related to'),
    directed: input.directed ?? true,
    notes: input.notes ?? '',
    ...(input.fieldId ? { fieldId: input.fieldId } : {}),
  }
  return { link, patches: [{ table: 'links', id: link.id, before: null, after: link }] }
}

export function updateLink(
  doc: SpaceDoc,
  id: ID,
  changes: Partial<
    Pick<
      Link,
      | 'kind'
      | 'directed'
      | 'notes'
      | 'fromId'
      | 'toId'
      | 'description'
      | 'history'
      | 'status'
      | 'strength'
    >
  >,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.links[id], 'Link')
  const after: Link = {
    ...before,
    ...changes,
    ...(changes.kind !== undefined ? { kind: cleanTitle(changes.kind, before.kind) } : {}),
    updatedAt: ctx.now(),
  }
  if (after.fromId === after.toId) throw new OpError('An entry can’t link to itself')
  return [{ table: 'links', id, before, after }]
}

/** Links are removed outright; undo brings them back. */
export function removeLink(doc: SpaceDoc, id: ID): Patch[] {
  const before = must(doc.links[id], 'Link')
  return [{ table: 'links', id, before, after: null }]
}
