/**
 * `.storyworld` files: a whole space — entries, links, types, projects, maps
 * and pictures — in one zip, for backups, moving computers and sharing.
 *
 *   manifest.json   { format, version, exportedAt, title }
 *   space.json      every record of the space (trashed ones too)
 *   images/<id>     picture bytes; metadata lives in space.json
 *
 * Importing always creates a *new* space with fresh ids, so it can never
 * overwrite or collide with what's already here — including importing the
 * same file twice. Ids inside text (@-mentions) are renewed too.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { z } from 'zod'
import type { SpaceDoc } from './doc'
import { contentImageIds, mapContent } from './richText'
import { liftDrafts } from './manuscript'
import { linkProjectEntries } from './projectLinks'
import type {
  Entity,
  EntityType,
  FieldValue,
  ID,
  ImageRecord,
  Link,
  MapEdge,
  MapItem,
  MapNode,
  MindMap,
  OutlineNode,
  PlanNode,
  Project,
  Space,
  StoryPlan,
  DocRevision,
  WritingDoc,
} from './model/types'

export const FORMAT = 'story-studio/space'
export const FORMAT_VERSION = 1
export const BACKUP_FORMAT = 'story-studio/backup'

export class ImportError extends Error {
  override name = 'ImportError'
}

interface SpaceFile {
  space: Space
  projects: Project[]
  entityTypes: EntityType[]
  entities: Entity[]
  links: Link[]
  /** Added with mind maps; older files don't have them. */
  maps?: MindMap[]
  mapNodes?: MapNode[]
  mapEdges?: MapEdge[]
  mapItems?: MapItem[]
  /** Added with the Writing Studio (D67). */
  documents?: WritingDoc[]
  /** Documents' saved versions (D69). */
  revisions?: DocRevision[]
  /** Added with the story planner. */
  plans?: StoryPlan[]
  images: Array<Omit<ImageRecord, 'data'>>
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

/** Every picture id a space refers to (cover + entry pictures, trashed entries included). */
export function referencedImageIds(doc: SpaceDoc): ID[] {
  const ids = new Set<ID>()
  if (doc.space.coverImageId) ids.add(doc.space.coverImageId)
  for (const m of Object.values(doc.mapItems)) for (const id of m.imageIds ?? []) ids.add(id)
  // Pictures inside documents (D67).
  for (const d of Object.values(doc.documents))
    if (d.content) for (const id of contentImageIds(d.content)) ids.add(id)
  for (const p of Object.values(doc.projects)) {
    if (p.coverImageId) ids.add(p.coverImageId)
    for (const m of p.moodboard ?? []) if (m.imageId) ids.add(m.imageId)
  }
  for (const e of Object.values(doc.entities)) {
    for (const id of e.imageIds) ids.add(id)
    if (e.mapImageId) ids.add(e.mapImageId)
  }
  // Pictures on parts of story plans (D50).
  const walk = (nodes: PlanNode[]) =>
    nodes.forEach((n) => {
      for (const id of n.imageIds ?? []) ids.add(id)
      walk(n.children ?? [])
    })
  for (const p of Object.values(doc.plans)) walk(p.outline?.nodes ?? [])
  return [...ids]
}

export function exportSpace(
  doc: SpaceDoc,
  images: ImageRecord[],
  now = Date.now(),
  revisions: DocRevision[] = [],
): Uint8Array {
  const file: SpaceFile = {
    space: doc.space,
    projects: Object.values(doc.projects),
    entityTypes: Object.values(doc.entityTypes),
    entities: Object.values(doc.entities),
    links: Object.values(doc.links),
    maps: Object.values(doc.maps),
    mapNodes: Object.values(doc.mapNodes),
    mapEdges: Object.values(doc.mapEdges),
    mapItems: Object.values(doc.mapItems),
    documents: Object.values(doc.documents),
    revisions,
    plans: Object.values(doc.plans),
    images: images.map(({ data: _data, ...meta }) => meta),
  }
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(
      JSON.stringify({
        format: FORMAT,
        version: FORMAT_VERSION,
        exportedAt: new Date(now).toISOString(),
        title: doc.space.title,
      }),
    ),
    'space.json': strToU8(JSON.stringify(file)),
  }
  for (const img of images) files[`images/${img.id}`] = new Uint8Array(img.data)
  // Pictures are already compressed; don't waste time squeezing them again.
  return zipSync(files, { level: 6, mem: 8 })
}

/** Several spaces in one file — "Back up everything". */
export function exportBackup(
  spaces: Array<{ title: string; bytes: Uint8Array }>,
  now = Date.now(),
) {
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: FORMAT_VERSION,
        exportedAt: new Date(now).toISOString(),
        spaces: spaces.length,
      }),
    ),
  }
  spaces.forEach((s, i) => {
    files[`spaces/${String(i + 1).padStart(3, '0')} ${safeName(s.title)}.storyworld`] = s.bytes
  })
  return zipSync(files, { level: 0 })
}

export function safeName(title: string): string {
  return (
    title
      // Characters not allowed in file names, including control characters.
      // oxlint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
      .trim()
      .slice(0, 80) || 'Untitled'
  )
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

const record = z.looseObject({ id: z.string().min(1) })
const spaceFile = z.object({
  space: z.looseObject({
    id: z.string(),
    title: z.string(),
    kind: z.enum(['story', 'planning', 'research']),
  }),
  projects: z.array(record),
  entityTypes: z.array(record),
  entities: z.array(z.looseObject({ id: z.string(), typeId: z.string(), fields: z.array(record) })),
  links: z.array(z.looseObject({ id: z.string(), fromId: z.string(), toId: z.string() })),
  maps: z.array(record).optional(),
  mapNodes: z.array(z.looseObject({ id: z.string(), mapId: z.string() })).optional(),
  mapEdges: z
    .array(
      z.looseObject({ id: z.string(), mapId: z.string(), fromId: z.string(), toId: z.string() }),
    )
    .optional(),
  mapItems: z.array(z.looseObject({ id: z.string(), mapId: z.string() })).optional(),
  documents: z.array(z.looseObject({ id: z.string(), title: z.string() })).optional(),
  revisions: z.array(z.looseObject({ id: z.string(), documentId: z.string() })).optional(),
  plans: z
    .array(
      z.looseObject({
        id: z.string(),
        projectId: z.string(),
        outline: z.looseObject({ nodes: z.array(z.unknown()) }),
      }),
    )
    .optional(),
  images: z.array(z.looseObject({ id: z.string(), mime: z.string() })),
})
const manifest = z.looseObject({ format: z.string(), version: z.number() })

export interface ImportedSpace {
  space: Space
  projects: Project[]
  entityTypes: EntityType[]
  entities: Entity[]
  links: Link[]
  maps: MindMap[]
  mapNodes: MapNode[]
  mapEdges: MapEdge[]
  plans: StoryPlan[]
  mapItems: MapItem[]
  documents: WritingDoc[]
  /** Documents' saved versions (stored apart from the space, D67). */
  revisions: DocRevision[]
  images: ImageRecord[]
}

/**
 * Read a `.storyworld` file (or a full backup, which holds several) and
 * return the spaces in it, re-keyed with fresh ids ready to be added.
 */
export function importFile(bytes: Uint8Array, newId: () => ID): ImportedSpace[] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new ImportError('This file isn’t a Story Studio file (it couldn’t be opened).')
  }
  const m = readJson(files, 'manifest.json', manifest)
  if (m.format === BACKUP_FORMAT) {
    return Object.keys(files)
      .filter((name) => name.startsWith('spaces/') && name.endsWith('.storyworld'))
      .sort()
      .flatMap((name) => importFile(files[name]!, newId))
  }
  if (m.format !== FORMAT) throw new ImportError('This file isn’t a Story Studio space.')
  if (m.version > FORMAT_VERSION) {
    throw new ImportError(
      'This file was made by a newer version of Story Studio. Update the app to open it.',
    )
  }
  const data = readJson(files, 'space.json', spaceFile) as unknown as SpaceFile
  return [rekey(data, files, newId)]
}

function readJson<T>(files: Record<string, Uint8Array>, name: string, schema: z.ZodType<T>): T {
  const raw = files[name]
  if (!raw) throw new ImportError('This file is missing parts — it may be damaged.')
  let parsed: unknown
  try {
    parsed = JSON.parse(strFromU8(raw))
  } catch {
    throw new ImportError('This file is damaged (its contents couldn’t be read).')
  }
  const result = schema.safeParse(parsed)
  if (!result.success) throw new ImportError('This file is damaged or from an unknown program.')
  return result.data
}

/** Give everything new ids, rewriting every reference — including @-mentions in text. */
function rekey(data: SpaceFile, files: Record<string, Uint8Array>, newId: () => ID): ImportedSpace {
  const space = rekeyRecords(data, files, newId)
  // Files from before the Writing Studio kept scene drafts on the plan: move them into documents (D69).
  const lifted = liftDrafts(
    space.space.id,
    space.plans,
    Object.fromEntries(space.projects.map((p) => [p.id, p])),
    space.documents,
    newId,
    Date.now(),
  )
  const changed = new Map(lifted.plans.map((p) => [p.id, p]))
  // Files from before D78: planning Projects get the record that holds their writing.
  const linked = linkProjectEntries(
    space.space,
    space.entityTypes,
    space.entities,
    space.projects,
    { now: Date.now, newId },
  )
  return {
    ...space,
    projects: [...space.projects, ...linked],
    plans: space.plans.map((p) => changed.get(p.id) ?? p),
    documents: [...space.documents, ...lifted.documents],
    revisions: [...space.revisions, ...lifted.revisions],
  }
}

function rekeyRecords(
  data: SpaceFile,
  files: Record<string, Uint8Array>,
  newId: () => ID,
): ImportedSpace {
  const map = new Map<ID, ID>()
  const fresh = (old: ID) => {
    let id = map.get(old)
    if (!id) {
      id = newId()
      map.set(old, id)
    }
    return id
  }
  const ref = (old: ID) => map.get(old) ?? old
  // Allocate ids first so references resolve regardless of order.
  fresh(data.space.id)
  for (const r of [
    ...data.projects,
    ...data.entityTypes,
    ...data.entities,
    ...data.links,
    ...(data.maps ?? []),
    ...(data.mapNodes ?? []),
    ...(data.mapEdges ?? []),
    ...(data.plans ?? []),
    ...(data.mapItems ?? []),
    ...(data.documents ?? []),
    ...(data.revisions ?? []),
    ...data.images,
  ]) {
    fresh(r.id)
  }

  const MENTION = /(@\[[^\]\n]*\]\()([A-Za-z0-9_-]+)(\))/g
  const text = (s: string) =>
    s.replace(MENTION, (_m, a: string, id: string, b: string) => a + ref(id) + b)
  const outline = (nodes: OutlineNode[]): OutlineNode[] =>
    nodes.map((n) => ({ ...n, text: text(n.text), children: outline(n.children ?? []) }))
  // Plan lines point at entries (point of view, place, cast); scene ids stay as they are.
  const planNodes = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) => ({
      ...n,
      text: text(n.text ?? ''),
      ...(n.summary ? { summary: text(n.summary) } : {}),
      ...(n.povId ? { povId: ref(n.povId) } : {}),
      ...(n.placeId ? { placeId: ref(n.placeId) } : {}),
      ...(n.eventId ? { eventId: ref(n.eventId) } : {}),
      ...(n.cast ? { cast: n.cast.map(ref) } : {}),
      ...(n.description ? { description: text(n.description) } : {}),
      ...(n.purpose ? { purpose: text(n.purpose) } : {}),
      ...(n.conflict ? { conflict: text(n.conflict) } : {}),
      ...(n.draft ? { draft: text(n.draft) } : {}),
      ...(n.revisions
        ? { revisions: n.revisions.map((r) => ({ ...r, text: text(r.text ?? '') })) }
        : {}),
      ...(n.imageIds ? { imageIds: n.imageIds.map(ref) } : {}),
      ...(n.extra
        ? { extra: Object.fromEntries(Object.entries(n.extra).map(([k, v]) => [k, text(v)])) }
        : {}),
      children: planNodes(n.children ?? []),
    }))
  const value = (v: FieldValue): FieldValue => {
    if (typeof v === 'string') return text(v)
    if (v && typeof v === 'object' && 'nodes' in v) return { nodes: outline(v.nodes) }
    return v
  }

  const spaceId = ref(data.space.id)
  const space: Space = {
    ...data.space,
    id: spaceId,
    coverImageId: data.space.coverImageId ? ref(data.space.coverImageId) : null,
  }
  return {
    space,
    projects: data.projects.map((p) => ({
      ...p,
      id: ref(p.id),
      spaceId,
      ...(p.planId ? { planId: ref(p.planId) } : {}),
      ...(p.entryId ? { entryId: ref(p.entryId) } : {}),
      ...(p.sharedEntryIds ? { sharedEntryIds: p.sharedEntryIds.map(ref) } : {}),
      ...(p.coverImageId ? { coverImageId: ref(p.coverImageId) } : {}),
      ...(p.moodboard
        ? {
            moodboard: p.moodboard.map((m) => ({
              ...m,
              ...(m.imageId ? { imageId: ref(m.imageId) } : {}),
            })),
          }
        : {}),
    })),
    entityTypes: data.entityTypes.map((t) => ({ ...t, id: ref(t.id), spaceId })),
    entities: data.entities.map((e) => ({
      ...e,
      id: ref(e.id),
      spaceId,
      typeId: ref(e.typeId),
      containerId: ref(e.containerId),
      summary: text(e.summary ?? ''),
      imageIds: (e.imageIds ?? []).map(ref),
      fields: e.fields.map((f) => ({ ...f, value: value(f.value) })),
      ...(e.mapImageId ? { mapImageId: ref(e.mapImageId) } : {}),
      ...(e.pins
        ? {
            pins: e.pins.map((p) => ({
              ...p,
              ...(p.entityId ? { entityId: ref(p.entityId) } : {}),
            })),
          }
        : {}),
    })),
    links: data.links.map((l) => ({
      ...l,
      id: ref(l.id),
      spaceId,
      fromId: ref(l.fromId),
      toId: ref(l.toId),
    })),
    maps: (data.maps ?? []).map((m) => ({
      ...m,
      id: ref(m.id),
      spaceId,
      ...(m.storyId ? { storyId: ref(m.storyId) } : {}),
      ...(m.placeId ? { placeId: ref(m.placeId) } : {}),
    })),
    mapNodes: (data.mapNodes ?? []).map((n) => ({
      ...n,
      id: ref(n.id),
      spaceId,
      mapId: ref(n.mapId),
      parentId: n.parentId ? ref(n.parentId) : null,
      entityId: n.entityId ? ref(n.entityId) : null,
      text: text(n.text ?? ''),
    })),
    mapEdges: (data.mapEdges ?? []).map((e) => ({
      ...e,
      id: ref(e.id),
      spaceId,
      mapId: ref(e.mapId),
      fromId: ref(e.fromId),
      toId: ref(e.toId),
    })),
    mapItems: (data.mapItems ?? []).map((m) => ({
      ...m,
      id: ref(m.id),
      spaceId,
      mapId: ref(m.mapId),
      ...(m.entityId ? { entityId: ref(m.entityId) } : {}),
      ...(m.linkMapId ? { linkMapId: ref(m.linkMapId) } : {}),
      ...(m.groupId ? { groupId: ref(m.groupId) } : {}),
      ...(m.ends ? { ends: m.ends.map((e) => (e ? ref(e) : null)) as [ID | null, ID | null] } : {}),
      ...(m.related ? { related: m.related.map(ref) } : {}),
      ...(m.imageIds ? { imageIds: m.imageIds.map(ref) } : {}),
      ...(m.description ? { description: text(m.description) } : {}),
      ...(m.notes ? { notes: text(m.notes) } : {}),
    })),
    documents: (data.documents ?? []).map((d) => ({
      ...d,
      id: ref(d.id),
      spaceId,
      projectId: d.projectId ? ref(d.projectId) : null,
      parentId: d.parentId ? ref(d.parentId) : null,
      ...(d.planNodeId ? { planNodeId: ref(d.planNodeId) } : {}),
      content: d.content ? mapContent(d.content, ref) : null,
    })),
    revisions: (data.revisions ?? [])
      .filter((r) => r.documentId && r.content)
      .map((r) => ({
        ...r,
        id: ref(r.id),
        spaceId,
        documentId: ref(r.documentId),
        content: mapContent(r.content, ref),
      })),
    plans: (data.plans ?? []).map((p) => ({
      ...p,
      id: ref(p.id),
      spaceId,
      projectId: ref(p.projectId),
      premise: text(p.premise ?? ''),
      synopsis: text(p.synopsis ?? ''),
      ...(p.conflict ? { conflict: text(p.conflict) } : {}),
      outline: { nodes: planNodes(p.outline?.nodes ?? []) },
      ...(p.unplaced ? { unplaced: planNodes(p.unplaced) } : {}),
      ...(p.trashedScenes
        ? {
            trashedScenes: p.trashedScenes.map((t) => ({
              ...t,
              node: planNodes([t.node])[0]!,
              parentId: t.parentId ? ref(t.parentId) : null,
            })),
          }
        : {}),
      threads: p.threads ?? [],
      clues: p.clues ?? [],
      arcs: (p.arcs ?? []).map((a) => ({
        ...a,
        entityId: ref(a.entityId),
        start: text(a.start ?? ''),
        end: text(a.end ?? ''),
        ...(a.want ? { want: text(a.want) } : {}),
        ...(a.need ? { need: text(a.need) } : {}),
        ...(a.flaw ? { flaw: text(a.flaw) } : {}),
        ...(a.conflict ? { conflict: text(a.conflict) } : {}),
        moments: (a.moments ?? []).map((m) => ({ ...m, text: text(m.text ?? '') })),
      })),
    })),
    images: data.images
      .filter((img) => files[`images/${img.id}`])
      .map((img) => {
        const bytes = files[`images/${img.id}`]!
        return {
          ...img,
          id: ref(img.id),
          spaceId,
          data: bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ) as ArrayBuffer,
        }
      }),
  }
}

/* ------------------------------------------------------------------ */
/* Backup reminders                                                    */
/* ------------------------------------------------------------------ */

export const BACKUP_EVERY_DAYS = 7

/**
 * Should we remind the person to back up? Only if something changed since the
 * last backup, it's been a week (or never), and they haven't said "later".
 */
export function backupDue(opts: {
  lastBackupAt: number | undefined
  lastEditAt: number | undefined
  snoozedUntil: number | undefined
  now: number
}): boolean {
  const { lastBackupAt, lastEditAt, snoozedUntil, now } = opts
  if (!lastEditAt) return false
  if (snoozedUntil && now < snoozedUntil) return false
  if (lastBackupAt && lastEditAt <= lastBackupAt) return false
  const since = lastBackupAt ?? lastEditAt
  return now - since >= BACKUP_EVERY_DAYS * 86_400_000
}
