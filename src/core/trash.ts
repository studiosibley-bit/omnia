/**
 * Nothing goes missing (audit S1, S2, D83): removed stories, deleted scenes
 * and deleted plan versions wait in the space's Trash — with their writing —
 * and come back whole.
 *
 * Things trashed together share one `deletedAt`, so restoring brings back
 * exactly what went with it, and nothing trashed on its own before.
 */
import { isLive, type SpaceDoc } from './doc'
import type { ID, PlanNode, StoryPlan, TrashedScene, WritingDoc } from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import { currentPlan, findPlanNode, moveNodeTo, normalizeOutline, plansOf } from './plans'
import { purgeDocument } from './writing'
import { purgeMap } from './maps'

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new OpError(`${what} not found`)
  return value
}

const docPatch = (d: WritingDoc, after: WritingDoc | null): Patch => ({
  table: 'documents',
  id: d.id,
  before: d,
  after,
})

function withoutDeleted<T extends { deletedAt?: number; updatedAt: number }>(x: T, at: number): T {
  const copy = { ...x, updatedAt: at }
  delete copy.deletedAt
  return copy
}

/* ------------------------------------------------------------------ */
/* Stories                                                             */
/* ------------------------------------------------------------------ */

/**
 * Remove a story: it goes to the Trash with its writing and maps. Its entries
 * move to the shared world (so nothing else loses them) and are remembered,
 * so restoring takes them back.
 */
export function trashStory(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.projects[id], 'Story')
  const at = ctx.now()
  const shared: ID[] = []
  const patches: Patch[] = []
  for (const e of Object.values(doc.entities)) {
    if (e.containerId !== id) continue
    shared.push(e.id)
    patches.push({
      table: 'entities',
      id: e.id,
      before: e,
      after: { ...e, containerId: doc.space.id, updatedAt: at },
    })
  }
  for (const d of Object.values(doc.documents)) {
    if (d.projectId === id && isLive(d)) patches.push(docPatch(d, { ...d, deletedAt: at }))
  }
  for (const m of Object.values(doc.maps)) {
    if (m.storyId === id && isLive(m))
      patches.push({ table: 'maps', id: m.id, before: m, after: { ...m, deletedAt: at } })
  }
  patches.unshift({
    table: 'projects',
    id,
    before,
    after: {
      ...before,
      deletedAt: at,
      updatedAt: at,
      ...(shared.length ? { sharedEntryIds: shared } : {}),
    },
  })
  return patches
}

/** What went to the Trash with a story. */
export function storyContents(doc: SpaceDoc, id: ID) {
  const story = must(doc.projects[id], 'Story')
  const at = story.deletedAt
  return {
    documents: Object.values(doc.documents).filter(
      (d) => d.projectId === id && d.deletedAt !== undefined && d.deletedAt === at,
    ),
    maps: Object.values(doc.maps).filter(
      (m) => m.storyId === id && m.deletedAt !== undefined && m.deletedAt === at,
    ),
  }
}

/** Bring a story back with its writing, its maps and the entries it had. */
export function restoreStory(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.projects[id], 'Story')
  const at = ctx.now()
  const { documents, maps } = storyContents(doc, id)
  const { sharedEntryIds, ...rest } = withoutDeleted(before, at)
  const patches: Patch[] = [{ table: 'projects', id, before, after: rest }]
  for (const entryId of sharedEntryIds ?? []) {
    const e = doc.entities[entryId]
    // Only if it's still in the shared world (not moved somewhere else since).
    if (e && e.containerId === doc.space.id)
      patches.push({
        table: 'entities',
        id: e.id,
        before: e,
        after: { ...e, containerId: id, updatedAt: at },
      })
  }
  for (const d of documents) {
    const parent = d.parentId ? doc.documents[d.parentId] : undefined
    const parentBack = parent && (isLive(parent) || documents.includes(parent))
    patches.push(
      docPatch(d, { ...withoutDeleted(d, at), parentId: parentBack ? d.parentId : null }),
    )
  }
  for (const m of maps)
    patches.push({ table: 'maps', id: m.id, before: m, after: withoutDeleted(m, at) })
  return patches
}

/**
 * Delete a story for good: its versions, and its writing and maps in the Trash
 * (what went with it, and anything of it trashed before).
 */
export function purgeStory(doc: SpaceDoc, id: ID): Patch[] {
  const before = must(doc.projects[id], 'Story')
  const patches: Patch[] = []
  for (const d of Object.values(doc.documents))
    if (d.projectId === id && d.deletedAt !== undefined) patches.push(docPatch(d, null))
  for (const m of Object.values(doc.maps))
    if (m.storyId === id && m.deletedAt !== undefined) patches.push(...purgeMap(doc, m.id))
  for (const p of Object.values(doc.plans)) {
    if (p.projectId === id) patches.push({ table: 'plans', id: p.id, before: p, after: null })
  }
  patches.push({ table: 'projects', id, before, after: null })
  return patches
}

/* ------------------------------------------------------------------ */
/* Scenes                                                              */
/* ------------------------------------------------------------------ */

function idsIn(node: PlanNode): Set<ID> {
  const ids = new Set<ID>()
  const walk = (n: PlanNode) => {
    ids.add(n.id)
    n.children.forEach(walk)
  }
  walk(node)
  return ids
}

/** Where a line sits: the line it's under (null = top level) and its index there. */
function placeOf(
  nodes: PlanNode[],
  id: ID,
  parentId: ID | null = null,
): [ID | null, number] | null {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!
    if (n.id === id) return [parentId, i]
    const inside = placeOf(n.children, id, n.id)
    if (inside) return inside
  }
  return null
}

const scenesOf = (plan: StoryPlan): TrashedScene[] => plan.trashedScenes ?? []

/** Delete a scene: it goes to the Trash, with the writing for it. */
export function trashScene(doc: SpaceDoc, planId: ID, sceneId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const node = must(findPlanNode(plan.outline.nodes, sceneId), 'Scene')
  const [parentId, index] = placeOf(plan.outline.nodes, sceneId)!
  const at = ctx.now()
  const strip = (nodes: PlanNode[]): PlanNode[] =>
    nodes.flatMap((n) =>
      n.id === sceneId ? [] : [n.children.length ? { ...n, children: strip(n.children) } : n],
    )
  const ids = idsIn(node)
  const after: StoryPlan = {
    ...plan,
    outline: normalizeOutline({ nodes: strip(plan.outline.nodes) }),
    trashedScenes: [...scenesOf(plan), { node, parentId, index, deletedAt: at }],
    updatedAt: at,
  }
  const patches: Patch[] = [{ table: 'plans', id: planId, before: plan, after }]
  for (const d of Object.values(doc.documents)) {
    if (d.planNodeId && ids.has(d.planNodeId) && isLive(d))
      patches.push(docPatch(d, { ...d, deletedAt: at }))
  }
  return patches
}

function trashedScene(plan: StoryPlan, sceneId: ID): TrashedScene {
  return must(
    scenesOf(plan).find((t) => t.node.id === sceneId),
    'Deleted scene',
  )
}

/** The writing that went to the Trash with a scene. */
export function sceneDocuments(doc: SpaceDoc, t: TrashedScene): WritingDoc[] {
  const ids = idsIn(t.node)
  return Object.values(doc.documents).filter(
    (d) => !!d.planNodeId && ids.has(d.planNodeId) && d.deletedAt === t.deletedAt,
  )
}

/** Put a deleted scene back where it was (or at the end, if its chapter is gone). */
export function restoreScene(doc: SpaceDoc, planId: ID, sceneId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const t = trashedScene(plan, sceneId)
  const at = ctx.now()
  const parent = t.parentId ? findPlanNode(plan.outline.nodes, t.parentId) : null
  const added = { nodes: [...plan.outline.nodes, t.node] }
  const outline =
    t.parentId && !parent
      ? normalizeOutline(added)
      : moveNodeTo(added, t.node.id, t.parentId, t.index)
  const after: StoryPlan = {
    ...plan,
    outline,
    trashedScenes: scenesOf(plan).filter((x) => x !== t),
    updatedAt: at,
  }
  return [
    { table: 'plans', id: planId, before: plan, after },
    ...sceneDocuments(doc, t).map((d) => docPatch(d, withoutDeleted(d, at))),
  ]
}

/** Delete a scene for good, with the writing trashed alongside it. */
export function purgeScene(doc: SpaceDoc, planId: ID, sceneId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const t = trashedScene(plan, sceneId)
  const after: StoryPlan = {
    ...plan,
    trashedScenes: scenesOf(plan).filter((x) => x !== t),
    updatedAt: ctx.now(),
  }
  return [
    { table: 'plans', id: planId, before: plan, after },
    ...sceneDocuments(doc, t).flatMap((d) => (doc.documents[d.id] ? purgeDocument(doc, d.id) : [])),
  ]
}

/* ------------------------------------------------------------------ */
/* Plan versions                                                       */
/* ------------------------------------------------------------------ */

/** Bring back a deleted version. The story uses it if it has no other. */
export function restorePlan(doc: SpaceDoc, planId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const project = must(doc.projects[plan.projectId], 'Story')
  const at = ctx.now()
  const patches: Patch[] = [
    { table: 'plans', id: planId, before: plan, after: withoutDeleted(plan, at) },
  ]
  if (!currentPlan(doc, project.id) && plansOf(doc, project.id).length === 0)
    patches.push({
      table: 'projects',
      id: project.id,
      before: project,
      after: { ...project, planId, updatedAt: at },
    })
  return patches
}

/** Delete a version for good. Writing for its scenes stays in Writing. */
export function purgePlan(doc: SpaceDoc, planId: ID): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  return [{ table: 'plans', id: planId, before: plan, after: null }]
}

/* ------------------------------------------------------------------ */
/* What's in the Trash                                                 */
/* ------------------------------------------------------------------ */

export type TrashItem =
  | { kind: 'entry'; id: ID; title: string; deletedAt: number }
  | { kind: 'map'; id: ID; title: string; deletedAt: number }
  | { kind: 'document'; id: ID; title: string; deletedAt: number }
  | { kind: 'story'; id: ID; title: string; deletedAt: number }
  | { kind: 'plan'; id: ID; title: string; deletedAt: number; storyId: ID }
  | { kind: 'scene'; id: ID; title: string; deletedAt: number; planId: ID; storyId: ID }

/**
 * Everything in the space's Trash, newest first. Things that went with
 * something else (a story's writing, a scene's document, a folder's contents)
 * show once, under it.
 */
export function trashItems(doc: SpaceDoc, sceneTitle: (n: PlanNode) => string): TrashItem[] {
  const items: TrashItem[] = []
  const trashedStories = new Set<ID>()
  for (const p of Object.values(doc.projects)) {
    if (p.deletedAt === undefined || p.entryId) continue
    trashedStories.add(p.id)
    items.push({ kind: 'story', id: p.id, title: p.title, deletedAt: p.deletedAt })
  }
  // A trashed story's writing and maps show under it, not on their own.
  const storyGone = (id: ID | null | undefined) => !!id && trashedStories.has(id)

  for (const e of Object.values(doc.entities))
    if (e.deletedAt !== undefined)
      items.push({ kind: 'entry', id: e.id, title: e.title, deletedAt: e.deletedAt })
  for (const m of Object.values(doc.maps))
    if (m.deletedAt !== undefined && !storyGone(m.storyId))
      items.push({ kind: 'map', id: m.id, title: m.title, deletedAt: m.deletedAt })

  // Deleted scenes (in versions that are still around) and the writing that went with them.
  const withScene = new Set<ID>()
  for (const plan of Object.values(doc.plans)) {
    if (!isLive(plan) || trashedStories.has(plan.projectId)) continue
    for (const t of scenesOf(plan)) {
      for (const d of sceneDocuments(doc, t)) withScene.add(d.id)
      items.push({
        kind: 'scene',
        id: t.node.id,
        title: sceneTitle(t.node),
        deletedAt: t.deletedAt,
        planId: plan.id,
        storyId: plan.projectId,
      })
    }
  }
  for (const plan of Object.values(doc.plans))
    if (plan.deletedAt !== undefined && !trashedStories.has(plan.projectId))
      items.push({
        kind: 'plan',
        id: plan.id,
        title: plan.title,
        deletedAt: plan.deletedAt,
        storyId: plan.projectId,
      })

  for (const d of Object.values(doc.documents)) {
    if (d.deletedAt === undefined || withScene.has(d.id) || storyGone(d.projectId)) continue
    // A trashed folder shows once; its contents come back with it (D67).
    const parent = d.parentId ? doc.documents[d.parentId] : undefined
    if (parent && parent.deletedAt === d.deletedAt) continue
    items.push({ kind: 'document', id: d.id, title: d.title, deletedAt: d.deletedAt })
  }
  return items.sort((a, b) => b.deletedAt - a.deletedAt)
}
