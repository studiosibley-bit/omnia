/**
 * The story planner (Stage 3, D34): operations and queries.
 *
 * A plan is one outline of typed lines — acts, beats, chapters, scenes and
 * notes — plus the story's threads (subplots), clues and character arcs. The
 * outline uses the same tree as Notes, so the Workflowy-style editor works on
 * it unchanged; `normalizeOutline` keeps every line's kind sensible as lines
 * are typed, indented and moved. The corkboard is another view of the same
 * outline.
 */
import { isLive, type SpaceDoc } from './doc'
import { mentionedIds } from './mentions'
import type {
  CatColor,
  ID,
  PlanArc,
  PlanClue,
  PlanKind,
  PlanNode,
  PlanThread,
  Project,
  StoryPlan,
  StructureKey,
} from './model/types'
import { cleanTitle, OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import { findStructure } from './structures'

type Outline = StoryPlan['outline']

/* ------------------------------------------------------------------ */
/* Kinds                                                               */
/* ------------------------------------------------------------------ */

export const KIND_LABELS: Record<PlanKind, string> = {
  act: 'Act',
  beat: 'Beat',
  chapter: 'Chapter',
  scene: 'Scene',
  note: 'Note',
}

/** The kinds a line may be, given what it sits inside (null = top level). */
export function allowedKinds(parent: PlanKind | null): PlanKind[] {
  switch (parent) {
    case null:
      return ['act', 'beat', 'chapter', 'scene']
    case 'act':
      return ['beat', 'chapter', 'scene']
    case 'beat':
    case 'chapter':
      return ['scene']
    case 'scene':
    case 'note':
      return ['note']
  }
}

/** The nearest sensible kind when a line lands somewhere its kind can't go. */
function fitKind(kind: PlanKind, parent: PlanKind | null): PlanKind {
  const ok = allowedKinds(parent)
  if (ok.includes(kind)) return kind
  if (parent === 'scene' || parent === 'note') return 'note'
  if (kind === 'act' && parent === 'act') return 'beat'
  return 'scene'
}

/**
 * Give every line a kind that fits where it is. A new line takes its
 * neighbour's kind (so Enter after a scene makes a scene); a moved line keeps
 * its kind if it can, else the nearest one that fits.
 */
export function normalizeOutline(outline: Outline): Outline {
  let changed = false
  const fix = (nodes: PlanNode[], parent: PlanKind | null): PlanNode[] =>
    nodes.map((n, i) => {
      const neighbour = nodes[i - 1]?.kind ?? nodes[i + 1]?.kind
      const wanted =
        n.kind ?? neighbour ?? (parent === 'scene' || parent === 'note' ? 'note' : 'scene')
      const kind = fitKind(wanted, parent)
      const children = fix(n.children ?? [], kind)
      if (kind === n.kind && children.every((c, j) => c === n.children[j])) return n
      changed = true
      return { ...n, kind, children }
    })
  const nodes = fix(outline.nodes, null)
  return changed ? { nodes } : outline
}

/* ------------------------------------------------------------------ */
/* Walking the outline                                                 */
/* ------------------------------------------------------------------ */

export function findPlanNode(nodes: readonly PlanNode[], id: ID): PlanNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n
    const hit = findPlanNode(n.children, id)
    if (hit) return hit
  }
  return undefined
}

/** The scene a line belongs to: itself if it's a scene, else the scene it's a note under. */
export function owningScene(nodes: readonly PlanNode[], id: ID): PlanNode | undefined {
  const walk = (list: readonly PlanNode[], scene: PlanNode | undefined): PlanNode | undefined => {
    for (const n of list) {
      const s = n.kind === 'scene' ? n : scene
      if (n.id === id) return s
      const hit = walk(n.children, s)
      if (hit) return hit
    }
    return undefined
  }
  return walk(nodes, undefined)
}

export interface SceneRef {
  scene: PlanNode
  /** 1-based, in reading order. */
  number: number
  act: PlanNode | null
  /** The beat or chapter it sits in. */
  group: PlanNode | null
}

/** Every scene in reading order, with where it sits. */
export function scenesInOrder(outline: Outline): SceneRef[] {
  const out: SceneRef[] = []
  const walk = (nodes: PlanNode[], act: PlanNode | null, group: PlanNode | null) => {
    for (const n of nodes) {
      if (n.kind === 'scene') out.push({ scene: n, number: out.length + 1, act, group })
      else if (n.kind === 'act') walk(n.children, n, null)
      else if (n.kind === 'beat' || n.kind === 'chapter') walk(n.children, act, n)
    }
  }
  walk(outline.nodes, null, null)
  return out
}

/** Change one line's fields (scene details, kind, text…). */
export function setNodeFields(outline: Outline, id: ID, changes: Partial<PlanNode>): Outline {
  const edit = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) =>
      n.id === id
        ? { ...n, ...changes }
        : n.children.length
          ? { ...n, children: edit(n.children) }
          : n,
    )
  return normalizeOutline({ nodes: edit(outline.nodes) })
}

/** Take a line (with what's under it) out of the outline. */
export function detachNode(outline: Outline, id: ID): { outline: Outline; node: PlanNode | null } {
  let found: PlanNode | null = null
  const strip = (nodes: PlanNode[]): PlanNode[] =>
    nodes.flatMap((n) => {
      if (n.id === id) {
        found = n
        return []
      }
      return n.children.length ? [{ ...n, children: strip(n.children) }] : [n]
    })
  return { outline: { nodes: strip(outline.nodes) }, node: found }
}

/**
 * Move a line to sit inside `parentId` (null = top level) at `index`.
 * Moving a line inside itself is refused.
 */
export function moveNodeTo(outline: Outline, id: ID, parentId: ID | null, index: number): Outline {
  if (parentId === id) return outline
  const moving = findPlanNode(outline.nodes, id)
  if (!moving) return outline
  if (parentId && findPlanNode(moving.children, parentId)) return outline
  const { outline: without, node } = detachNode(outline, id)
  if (!node) return outline
  const insert = (nodes: PlanNode[]): PlanNode[] => {
    const at = Math.max(0, Math.min(index, nodes.length))
    return [...nodes.slice(0, at), node, ...nodes.slice(at)]
  }
  if (parentId === null) return normalizeOutline({ nodes: insert(without.nodes) })
  const place = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) =>
      n.id === parentId
        ? { ...n, collapsed: false, children: insert(n.children) }
        : n.children.length
          ? { ...n, children: place(n.children) }
          : n,
    )
  return normalizeOutline({ nodes: place(without.nodes) })
}

/** Add a new scene at the end of `parentId` (null = top level). */
export function appendScene(outline: Outline, parentId: ID | null, scene: PlanNode): Outline {
  const parent = parentId ? findPlanNode(outline.nodes, parentId) : null
  return moveNodeTo(
    { nodes: [...outline.nodes, { ...scene, kind: 'scene' }] },
    scene.id,
    parentId,
    parent ? parent.children.length : outline.nodes.length,
  )
}

/* ------------------------------------------------------------------ */
/* Plans                                                               */
/* ------------------------------------------------------------------ */

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new OpError(`${what} not found`)
  return value
}

export function plansOf(doc: SpaceDoc, projectId: ID): StoryPlan[] {
  return Object.values(doc.plans)
    .filter((p) => p.projectId === projectId && isLive(p))
    .sort((a, b) => a.createdAt - b.createdAt)
}

/** The version in use: the story's chosen plan, else its first. */
export function currentPlan(doc: SpaceDoc, projectId: ID): StoryPlan | undefined {
  const project = doc.projects[projectId]
  const chosen = project?.planId ? doc.plans[project.planId] : undefined
  if (chosen && isLive(chosen)) return chosen
  return plansOf(doc, projectId)[0]
}

function choosePlan(project: Project, planId: ID | null, at: number): Patch {
  return {
    table: 'projects',
    id: project.id,
    before: project,
    after: { ...project, planId, updatedAt: at },
  }
}

export function startPlan(
  doc: SpaceDoc,
  projectId: ID,
  structure: StructureKey,
  ctx: OpContext,
): { plan: StoryPlan; patches: Patch[] } {
  const project = must(doc.projects[projectId], 'Story')
  const shape = findStructure(structure)
  const line = (
    kind: PlanKind,
    text: string,
    hint: string,
    children: PlanNode[] = [],
  ): PlanNode => ({
    id: ctx.newId(),
    kind,
    text,
    ...(hint ? { hint } : {}),
    children,
  })
  const nodes = shape.acts.map((a) =>
    line(
      'act',
      a.title,
      a.hint,
      a.beats.map((bt) => line('beat', bt.title, bt.hint)),
    ),
  )
  const at = ctx.now()
  const plan: StoryPlan = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    projectId,
    title: 'First version',
    structure,
    premise: '',
    synopsis: '',
    outline: { nodes },
    threads: [],
    clues: [],
    arcs: [],
  }
  return {
    plan,
    patches: [
      { table: 'plans', id: plan.id, before: null, after: plan },
      choosePlan(project, plan.id, at),
    ],
  }
}

export type PlanChanges = Partial<
  Pick<StoryPlan, 'title' | 'premise' | 'synopsis' | 'outline' | 'threads' | 'clues' | 'arcs'>
>

export function updatePlan(doc: SpaceDoc, id: ID, changes: PlanChanges, ctx: OpContext): Patch[] {
  const before = must(doc.plans[id], 'Plan')
  const after: StoryPlan = {
    ...before,
    ...changes,
    ...(changes.outline ? { outline: normalizeOutline(changes.outline) } : {}),
    ...(changes.title !== undefined ? { title: changes.title.replace(/[\r\n]+/g, ' ') } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'plans', id, before, after }]
}

/** Switch which version of the plan the story uses. */
export function switchPlan(doc: SpaceDoc, planId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const project = must(doc.projects[plan.projectId], 'Story')
  return [choosePlan(project, planId, ctx.now())]
}

/**
 * Try an alternative: copy the plan (scenes, threads, clues, arcs) as a new
 * version and switch to it. The original stays exactly as it was.
 */
export function duplicatePlan(
  doc: SpaceDoc,
  planId: ID,
  title: string,
  ctx: OpContext,
): { plan: StoryPlan; patches: Patch[] } {
  const source = must(doc.plans[planId], 'Plan')
  const project = must(doc.projects[source.projectId], 'Story')
  const ids = new Map<ID, ID>()
  const fresh = (old: ID) => {
    let id = ids.get(old)
    if (!id) {
      id = ctx.newId()
      ids.set(old, id)
    }
    return id
  }
  const copy = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) => ({ ...n, id: fresh(n.id), children: copy(n.children) }))
  const outline = { nodes: copy(source.outline.nodes) }
  const threads = source.threads.map((t) => ({ ...t, id: fresh(t.id) }))
  const retag = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) => ({
      ...n,
      ...(n.threads ? { threads: n.threads.map((t) => ids.get(t) ?? t) } : {}),
      children: retag(n.children),
    }))
  const ref = (id: ID | null) => (id ? (ids.get(id) ?? null) : null)
  const at = ctx.now()
  const plan: StoryPlan = {
    ...source,
    id: ctx.newId(),
    title: cleanTitle(title, `${source.title} (copy)`),
    createdAt: at,
    updatedAt: at,
    outline: { nodes: retag(outline.nodes) },
    threads,
    clues: source.clues.map((c) => ({
      ...c,
      id: ctx.newId(),
      plantedIn: ref(c.plantedIn),
      revealedIn: ref(c.revealedIn),
    })),
    arcs: source.arcs.map((a) => ({
      ...a,
      id: ctx.newId(),
      moments: a.moments
        .filter((m) => ids.has(m.sceneId))
        .map((m) => ({ ...m, id: ctx.newId(), sceneId: ids.get(m.sceneId)! })),
    })),
  }
  return {
    plan,
    patches: [
      { table: 'plans', id: plan.id, before: null, after: plan },
      choosePlan(project, plan.id, at),
    ],
  }
}

/** Remove a version. The story switches to another one if this was in use. */
export function trashPlan(doc: SpaceDoc, planId: ID, ctx: OpContext): Patch[] {
  const plan = must(doc.plans[planId], 'Plan')
  const project = must(doc.projects[plan.projectId], 'Story')
  const at = ctx.now()
  const patches: Patch[] = [
    { table: 'plans', id: planId, before: plan, after: { ...plan, deletedAt: at } },
  ]
  if (currentPlan(doc, project.id)?.id === planId) {
    const next = plansOf(doc, project.id).find((p) => p.id !== planId)
    patches.push(choosePlan(project, next?.id ?? null, at))
  }
  return patches
}

/* ------------------------------------------------------------------ */
/* Threads, clues, arcs (pure helpers on a plan)                       */
/* ------------------------------------------------------------------ */

const THREAD_COLORS: CatColor[] = ['rose', 'teal', 'amber', 'blue', 'green', 'orange', 'violet']

export function addThread(
  plan: StoryPlan,
  name: string,
  newId: () => ID,
): PlanChanges & { thread: PlanThread } {
  const thread: PlanThread = {
    id: newId(),
    name: cleanTitle(name, 'New thread'),
    color: THREAD_COLORS[plan.threads.length % THREAD_COLORS.length]!,
  }
  return { thread, threads: [...plan.threads, thread] }
}

/** Remove a thread, and untag its scenes. */
export function removeThread(plan: StoryPlan, threadId: ID): PlanChanges {
  const untag = (nodes: PlanNode[]): PlanNode[] =>
    nodes.map((n) => ({
      ...n,
      ...(n.threads?.includes(threadId)
        ? { threads: n.threads.filter((t) => t !== threadId) }
        : {}),
      children: untag(n.children),
    }))
  return {
    threads: plan.threads.filter((t) => t.id !== threadId),
    outline: { nodes: untag(plan.outline.nodes) },
  }
}

export function scenesInThread(plan: StoryPlan, threadId: ID): SceneRef[] {
  return scenesInOrder(plan.outline).filter((s) => s.scene.threads?.includes(threadId))
}

export type ClueState = 'not planted' | 'open' | 'paid off' | 'out of order'

export interface ClueInfo {
  clue: PlanClue
  state: ClueState
  planted: SceneRef | null
  revealed: SceneRef | null
}

/** Each clue with where it's planted and paid off — and what still needs doing. */
export function clueStatus(plan: StoryPlan): ClueInfo[] {
  const scenes = new Map(scenesInOrder(plan.outline).map((s) => [s.scene.id, s]))
  return plan.clues.map((clue) => {
    const planted = clue.plantedIn ? (scenes.get(clue.plantedIn) ?? null) : null
    const revealed = clue.revealedIn ? (scenes.get(clue.revealedIn) ?? null) : null
    const state: ClueState = !planted
      ? 'not planted'
      : !revealed
        ? 'open'
        : revealed.number < planted.number
          ? 'out of order'
          : 'paid off'
    return { clue, state, planted, revealed }
  })
}

export function newArc(entityId: ID, newId: () => ID): PlanArc {
  return { id: newId(), entityId, start: '', end: '', moments: [] }
}

/** An arc's turning points in story order (moments in removed scenes drop out). */
export function arcMoments(plan: StoryPlan, arc: PlanArc) {
  const order = new Map(scenesInOrder(plan.outline).map((s) => [s.scene.id, s]))
  return arc.moments
    .filter((m) => order.has(m.sceneId))
    .map((m) => ({ moment: m, scene: order.get(m.sceneId)! }))
    .sort((a, b) => a.scene.number - b.scene.number)
}

/* ------------------------------------------------------------------ */
/* Entries in scenes                                                   */
/* ------------------------------------------------------------------ */

/** Everyone and everywhere a scene involves: point of view, place, cast and @-mentions. */
export function sceneEntityIds(scene: PlanNode): Set<ID> {
  const ids = new Set<ID>(scene.cast ?? [])
  if (scene.povId) ids.add(scene.povId)
  if (scene.placeId) ids.add(scene.placeId)
  const texts = [scene.text, scene.summary ?? '']
  const notes = (nodes: PlanNode[]) => {
    for (const n of nodes) {
      texts.push(n.text)
      notes(n.children)
    }
  }
  notes(scene.children)
  for (const t of texts) for (const id of mentionedIds(t)) ids.add(id)
  return ids
}

/** The scenes (in each story's current plan) an entry takes part in. */
export function scenesWithEntity(
  doc: SpaceDoc,
  entityId: ID,
): Array<{ project: Project; plan: StoryPlan; ref: SceneRef }> {
  const out: Array<{ project: Project; plan: StoryPlan; ref: SceneRef }> = []
  for (const project of Object.values(doc.projects)) {
    if (!isLive(project)) continue
    const plan = currentPlan(doc, project.id)
    if (!plan) continue
    for (const ref of scenesInOrder(plan.outline)) {
      if (sceneEntityIds(ref.scene).has(entityId)) out.push({ project, plan, ref })
    }
  }
  return out
}
