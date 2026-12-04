/**
 * Planning projects and their writing are one thing (audit L5, D78).
 *
 * In a planning space a Project entry (status, due date, tasks) is also where
 * its documents live. Behind the scenes each Project entry has a writing
 * project record (`Project.entryId` points back at the entry) that holds the
 * documents and the word target — made with the entry, renamed with it, and
 * never shown as a "story".
 */
import { isLive, type SpaceDoc } from './doc'
import type { Entity, EntityType, ID, Project, Space } from './model/types'
import type { OpContext } from './ops'
import type { Patch } from './patch'

type Docish = Pick<SpaceDoc, 'space' | 'entityTypes' | 'entities' | 'projects'>

/** A story or a stand-alone writing project — not the writing record of a planning Project. */
export const isStory = (p: Project) => isLive(p) && !p.entryId

/** The space's stories, oldest first. */
export function storiesOf(doc: Pick<SpaceDoc, 'projects'>): Project[] {
  return Object.values(doc.projects)
    .filter(isStory)
    .sort((a, b) => a.createdAt - b.createdAt)
}

function isProjectType(space: Pick<Space, 'kind'>, type: EntityType | undefined) {
  return space.kind === 'planning' && !!type && isLive(type) && type.presetKey === 'project'
}

/** Is this entry a planning Project (so it holds writing)? */
export function isProjectEntry(doc: Docish, e: Entity): boolean {
  return isProjectType(doc.space, doc.entityTypes[e.typeId])
}

/** The writing record of a planning Project entry. */
export function entryProjectOf(doc: Pick<SpaceDoc, 'projects'>, entryId: ID): Project | undefined {
  return Object.values(doc.projects).find((p) => isLive(p) && p.entryId === entryId)
}

function newRecord(space: Pick<Space, 'id'>, e: Entity, ctx: OpContext): Project {
  const at = ctx.now()
  return {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: space.id,
    title: e.title,
    kind: 'plan',
    description: '',
    entryId: e.id,
  }
}

/**
 * Keep an entry's writing record in step: made when a Project entry appears,
 * renamed with it. `after` is the entry as it will be.
 */
export function syncEntryProject(doc: Docish, after: Entity, ctx: OpContext): Patch[] {
  if (!isProjectEntry(doc, after)) return []
  const had = entryProjectOf(doc, after.id)
  if (!had) {
    const record = newRecord(doc.space, after, ctx)
    return [{ table: 'projects', id: record.id, before: null, after: record }]
  }
  if (had.title === after.title) return []
  return [
    {
      table: 'projects',
      id: had.id,
      before: had,
      after: { ...had, title: after.title, updatedAt: ctx.now() },
    },
  ]
}

/**
 * Writing records for Project entries that don't have one yet — for spaces
 * made before D78 (on upgrade and import). Nothing else is touched.
 */
export function linkProjectEntries(
  space: Pick<Space, 'id' | 'kind'>,
  types: EntityType[],
  entities: Entity[],
  projects: Project[],
  ctx: OpContext,
): Project[] {
  if (space.kind !== 'planning') return []
  const projectTypes = new Set(types.filter((t) => isProjectType(space, t)).map((t) => t.id))
  const linked = new Set(projects.filter(isLive).map((p) => p.entryId))
  return entities
    .filter((e) => isLive(e) && projectTypes.has(e.typeId) && !linked.has(e.id))
    .map((e) => newRecord(space, e, ctx))
}

/**
 * Places Writing offers to put documents: stories and stand-alone projects,
 * then planning Projects (by their entry's name). A Project whose entry is in
 * the trash still shows while it holds writing, so nothing goes missing.
 */
export function writingProjects(doc: Pick<SpaceDoc, 'projects' | 'entities' | 'documents'>) {
  const used = new Set(
    Object.values(doc.documents)
      .filter(isLive)
      .map((d) => d.projectId),
  )
  return Object.values(doc.projects)
    .filter((p) => {
      if (!isLive(p)) return false
      if (!p.entryId) return true
      const entry = doc.entities[p.entryId]
      return (!!entry && isLive(entry)) || used.has(p.id)
    })
    .sort((a, b) => Number(!!a.entryId) - Number(!!b.entryId) || a.createdAt - b.createdAt)
}
