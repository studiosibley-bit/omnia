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
  BuiltinKind,
  CatColor,
  ID,
  PlanArc,
  PlanClue,
  PlanKind,
  PlanLink,
  PlanNode,
  PlanThread,
  PlanUnit,
  Project,
  SavedFramework,
  SceneStatus,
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

/** The built-in units, in the order they're offered. */
export const BUILTIN_UNITS: Array<{ key: BuiltinKind; label: string; short: string }> = [
  { key: 'part', label: 'Part', short: 'Part' },
  { key: 'act', label: 'Act', short: 'Act' },
  { key: 'sequence', label: 'Sequence', short: 'Seq' },
  { key: 'chapter', label: 'Chapter', short: 'Ch' },
  { key: 'beat', label: 'Beat', short: 'Beat' },
  { key: 'scene', label: 'Scene', short: '' },
  { key: 'note', label: 'Note', short: '' },
]

/** @deprecated use unitLabel(plan, kind) — kept for built-in names. */
export const KIND_LABELS: Record<string, string> = Object.fromEntries(
  BUILTIN_UNITS.map((u) => [u.key, u.label]),
)

/** A line that only holds notes (scenes and notes) — everything else can hold anything. */
export const isLeafKind = (kind: PlanKind | null | undefined) => kind === 'scene' || kind === 'note'

export interface UnitInfo {
  key: PlanKind
  label: string
  short: string
  custom: boolean
}

/** Every unit a plan can use: the built-ins (with its own names) and its own units. */
export function unitsOf(plan: Pick<StoryPlan, 'units'> | null | undefined): UnitInfo[] {
  const own = plan?.units ?? []
  const named = new Map(own.map((u) => [u.key, u.label]))
  const builtins = BUILTIN_UNITS.map((u) => ({
    key: u.key as PlanKind,
    label: named.get(u.key) || u.label,
    short: named.get(u.key) ? shortOf(named.get(u.key)!) : u.short,
    custom: false,
  }))
  const extra = own
    .filter((u) => !BUILTIN_UNITS.some((b) => b.key === u.key))
    .map((u) => ({ key: u.key, label: u.label, short: shortOf(u.label), custom: true }))
  return [...builtins, ...extra]
}

const shortOf = (label: string) => (label.length <= 5 ? label : label.slice(0, 4))

/** What a kind is called in this plan ("Act", or "Episode" for a story's own unit). */
export function unitLabel(plan: Pick<StoryPlan, 'units'> | null | undefined, kind: PlanKind) {
  return unitsOf(plan).find((u) => u.key === kind)?.label ?? kind
}

/**
 * The kinds a line may be, given what it sits inside (null = top level).
 * Units nest freely; scenes sit in any unit; inside a scene there are notes.
 */
export function allowedKinds(
  parent: PlanKind | null,
  plan?: Pick<StoryPlan, 'units'> | null,
): PlanKind[] {
  if (isLeafKind(parent)) return ['note']
  return unitsOf(plan)
    .map((u) => u.key)
    .filter((k) => k !== 'note')
}

/** The nearest sensible kind when a line lands somewhere its kind can't go. */
function fitKind(kind: PlanKind, parent: PlanKind | null): PlanKind {
  if (isLeafKind(parent)) return 'note'
  if (kind === 'note') return 'scene'
  // A unit inside one of its own kind steps down a level — so typing Enter
  // then Tab under an act gives a beat, under a beat a scene (D34's feel).
  if (kind === parent) return STEP_DOWN[kind] ?? 'scene'
  return kind
}

const STEP_DOWN: Record<string, PlanKind> = { part: 'act', act: 'beat' }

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
      const wanted = n.kind ?? neighbour ?? (isLeafKind(parent) ? 'note' : 'scene')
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
  // `act`: the nearest act (or, if there's none, the top-level unit);
  // `group`: the unit the scene sits in directly, when that's not the act.
  const walk = (nodes: PlanNode[], act: PlanNode | null, group: PlanNode | null, top: boolean) => {
    for (const n of nodes) {
      if (n.kind === 'scene') out.push({ scene: n, number: out.length + 1, act, group })
      else if (n.kind === 'note') continue
      else if (n.kind === 'act' || (top && !act)) walk(n.children, n, null, false)
      else walk(n.children, act, n, false)
    }
  }
  walk(outline.nodes, null, null, true)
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
  // A structure saved from another story (this space's own templates), or a built-in.
  const saved = doc.space.frameworks?.find((f) => f.key === structure)
  const fromSaved = (list: SavedFramework['nodes']): PlanNode[] =>
    list.map((n) => line(n.kind, n.title, n.hint ?? '', fromSaved(n.children)))
  const nodes = saved
    ? fromSaved(saved.nodes)
    : shape.acts.map((a) =>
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
    ...(saved?.units?.length ? { units: saved.units } : {}),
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
  Pick<
    StoryPlan,
    | 'title'
    | 'premise'
    | 'synopsis'
    | 'outline'
    | 'unplaced'
    | 'threads'
    | 'clues'
    | 'arcs'
    | 'units'
    | 'genre'
    | 'themes'
    | 'conflict'
    | 'fields'
    | 'wordGoal'
  >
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
      // Connections between parts point at the copies, not the original's lines.
      ...(n.links
        ? {
            links: n.links
              .filter((l) => ids.has(l.toId))
              .map((l) => ({ ...l, id: ctx.newId(), toId: ids.get(l.toId)! })),
          }
        : {}),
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
    ...(source.unplaced ? { unplaced: retag(copy(source.unplaced)) } : {}),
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

/** Kinds of step on a character's journey (any words can be typed). */
export const MOMENT_KINDS = [
  'Turning point',
  'Decision',
  'Revelation',
  'Setback',
  'Conflict',
  'Victory',
]

/** Shapes an arc can take (any words can be typed). */
export const ARC_SHAPES = [
  'Positive — they grow',
  'Negative — they fall',
  'Flat — they hold firm and change others',
  'Disillusionment — they see the truth',
]

/**
 * A character's journey in story order: each step with how far along they
 * are (start at 0; each step moves them by its shift, +1 if unset).
 */
export function arcJourney(plan: StoryPlan, arc: PlanArc) {
  let level = 0
  return arcMoments(plan, arc).map((m) => {
    level += m.moment.shift ?? 1
    return { ...m, level }
  })
}

/** The scenes (in reading order) an entry is in — as point of view, cast, place or @mention. */
export function presence(plan: StoryPlan, entityId: ID): SceneRef[] {
  return scenesInOrder(plan.outline).filter((r) => sceneEntityIds(r.scene).has(entityId))
}

/** Subplots against scenes: which subplot runs through which scene (the "weave"). */
export function threadWeave(plan: StoryPlan) {
  const scenes = scenesInOrder(plan.outline)
  return {
    scenes,
    rows: plan.threads.map((thread) => ({
      thread,
      cells: scenes.map((r) => !!r.scene.threads?.includes(thread.id)),
    })),
  }
}

/** Where subplots cross: every pair sharing scenes, with those scenes. */
export function threadCrossings(plan: StoryPlan) {
  const scenes = scenesInOrder(plan.outline)
  const out: Array<{ a: PlanThread; b: PlanThread; scenes: SceneRef[] }> = []
  plan.threads.forEach((a, i) =>
    plan.threads.slice(i + 1).forEach((b) => {
      const shared = scenes.filter(
        (r) => r.scene.threads?.includes(a.id) && r.scene.threads?.includes(b.id),
      )
      if (shared.length) out.push({ a, b, scenes: shared })
    }),
  )
  return out
}

/** Who a subplot involves — everyone in its scenes, most-involved first. */
export function threadCast(plan: StoryPlan, threadId: ID): Array<{ id: ID; scenes: number }> {
  const counts = new Map<ID, number>()
  for (const r of scenesInThread(plan, threadId))
    for (const id of sceneEntityIds(r.scene)) counts.set(id, (counts.get(id) ?? 0) + 1)
  return [...counts].map(([id, scenes]) => ({ id, scenes })).sort((x, y) => y.scenes - x.scenes)
}

/** Add or remove a scene from a subplot. */
export function toggleThreadScene(outline: Outline, sceneId: ID, threadId: ID): Outline {
  const node = findPlanNode(outline.nodes, sceneId)
  if (!node) return outline
  const on = node.threads?.includes(threadId)
  return setNodeFields(outline, sceneId, {
    threads: on
      ? (node.threads ?? []).filter((t) => t !== threadId)
      : [...(node.threads ?? []), threadId],
  })
}

/* ------------------------------------------------------------------ */
/* Entries in scenes                                                   */
/* ------------------------------------------------------------------ */

/** Everyone and everywhere a scene involves: point of view, place, cast and @-mentions. */
export function sceneEntityIds(scene: PlanNode): Set<ID> {
  const ids = new Set<ID>(scene.cast ?? [])
  if (scene.povId) ids.add(scene.povId)
  if (scene.placeId) ids.add(scene.placeId)
  if (scene.eventId) ids.add(scene.eventId)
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

/* ------------------------------------------------------------------ */
/* Templates saved from a plan (D48)                                   */
/* ------------------------------------------------------------------ */

/** A plan's shape — its units with titles and hints, no scenes or notes — as a template. */
export function frameworkFromPlan(
  plan: StoryPlan,
  name: string,
  description: string,
  key: string,
): SavedFramework {
  const shape = (nodes: PlanNode[]): SavedFramework['nodes'] =>
    nodes
      .filter((n) => !isLeafKind(n.kind))
      .map((n) => ({
        kind: n.kind ?? 'act',
        title: n.text,
        ...(n.hint ? { hint: n.hint } : {}),
        children: shape(n.children),
      }))
  return {
    key,
    name: cleanTitle(name, 'My structure'),
    description: description.trim(),
    ...(plan.units?.length ? { units: plan.units } : {}),
    nodes: shape(plan.outline.nodes),
  }
}

/** Keep a template on the space, to start its other stories from. */
export function saveFramework(doc: SpaceDoc, framework: SavedFramework, ctx: OpContext): Patch[] {
  const space = doc.space
  const list = [...(space.frameworks ?? []).filter((f) => f.key !== framework.key), framework]
  return [
    {
      table: 'spaces',
      id: space.id,
      before: space,
      after: { ...space, frameworks: list, updatedAt: ctx.now() },
    },
  ]
}

export function removeFramework(doc: SpaceDoc, key: string, ctx: OpContext): Patch[] {
  const space = doc.space
  return [
    {
      table: 'spaces',
      id: space.id,
      before: space,
      after: {
        ...space,
        frameworks: (space.frameworks ?? []).filter((f) => f.key !== key),
        updatedAt: ctx.now(),
      },
    },
  ]
}

/** Rename built-in units and add the story's own (empty names are dropped). */
export function setUnits(units: PlanUnit[]): PlanChanges {
  const clean = units
    .map((u) => ({ key: u.key, label: u.label.trim() }))
    .filter((u) => u.label && !BUILTIN_UNITS.some((b) => b.key === u.key && b.label === u.label))
  return { units: clean }
}

/* ------------------------------------------------------------------ */
/* The story at a glance (D49)                                         */
/* ------------------------------------------------------------------ */

export interface StoryStats {
  scenes: number
  byStatus: Record<SceneStatus, number>
  /** How many of each unit ("3 acts · 8 beats"), in the plan's unit order. */
  units: Array<{ key: PlanKind; label: string; count: number }>
  /** Everyone and everything the scenes involve, most-used first. */
  entries: Array<{ id: ID; scenes: number; pov: number; place: number }>
}

/** Worked out from the scenes themselves — nothing is entered twice. */
export function storyStats(plan: StoryPlan): StoryStats {
  const refs = scenesInOrder(plan.outline)
  const byStatus: Record<SceneStatus, number> = { idea: 0, drafted: 0, done: 0 }
  const counts = new Map<ID, { id: ID; scenes: number; pov: number; place: number }>()
  for (const { scene } of refs) {
    byStatus[scene.status ?? 'idea']++
    for (const id of sceneEntityIds(scene)) {
      const c = counts.get(id) ?? { id, scenes: 0, pov: 0, place: 0 }
      c.scenes++
      if (scene.povId === id) c.pov++
      if (scene.placeId === id) c.place++
      counts.set(id, c)
    }
  }
  const unitCount = new Map<PlanKind, number>()
  const walk = (nodes: PlanNode[]) =>
    nodes.forEach((n) => {
      if (!isLeafKind(n.kind))
        unitCount.set(n.kind ?? 'act', (unitCount.get(n.kind ?? 'act') ?? 0) + 1)
      walk(n.children)
    })
  walk(plan.outline.nodes)
  return {
    scenes: refs.length,
    byStatus,
    units: unitsOf(plan)
      .filter((u) => unitCount.get(u.key))
      .map((u) => ({ key: u.key, label: u.label, count: unitCount.get(u.key)! })),
    entries: [...counts.values()].sort((a, b) => b.scenes - a.scenes || b.pov - a.pov),
  }
}

/** How far along the story is, 0–100: a finished scene counts fully, a drafted one half. */
export function storyProgress(stats: Pick<StoryStats, 'scenes' | 'byStatus'>): number {
  if (!stats.scenes) return 0
  return Math.round(((stats.byStatus.done + stats.byStatus.drafted / 2) / stats.scenes) * 100)
}

/** Words in a piece of writing (mentions count as their name). */
export function wordCount(text: string | null | undefined): number {
  const plain = (text ?? '').replace(/@\[([^\]]*)\]\([^)]*\)/g, '$1').trim()
  return plain ? plain.split(/\s+/).length : 0
}

/** The colour each top-level part of the plan is shown in (map, timeline, outline). */
export const PART_COLORS = ['blue', 'green', 'amber', 'violet', 'rose', 'teal', 'orange'] as const

export function partColor(index: number) {
  return PART_COLORS[index % PART_COLORS.length]!
}

/* ------------------------------------------------------------------ */
/* Each part's own workspace (D50)                                     */
/* ------------------------------------------------------------------ */

/** Connections between parts of a plan: offered words (any can be typed). */
export const ELEMENT_LINK_KINDS = [
  'leads to',
  'caused by',
  'foreshadows',
  'pays off',
  'mirrors',
  'contrasts with',
  'flashback to',
  'happens alongside',
]

/** How a connection reads from the other end. */
const LINK_INVERSE: Record<string, string> = {
  'leads to': 'follows from',
  'caused by': 'causes',
  foreshadows: 'foreshadowed by',
  'pays off': 'set up by',
  'flashback to': 'recalled in',
}

/** Every connection touching a part, read from its side. */
export function elementLinks(
  plan: StoryPlan,
  id: ID,
): Array<{ link: PlanLink; other: PlanNode; kind: string; from: ID }> {
  const out: Array<{ link: PlanLink; other: PlanNode; kind: string; from: ID }> = []
  const all: PlanNode[] = []
  const walk = (nodes: PlanNode[]) =>
    nodes.forEach((n) => {
      all.push(n)
      walk(n.children)
    })
  walk(plan.outline.nodes)
  const byId = new Map(all.map((n) => [n.id, n]))
  for (const n of all) {
    for (const l of n.links ?? []) {
      if (n.id === id && byId.has(l.toId)) {
        out.push({ link: l, other: byId.get(l.toId)!, kind: l.kind, from: n.id })
      } else if (l.toId === id) {
        out.push({ link: l, other: n, kind: LINK_INVERSE[l.kind] ?? l.kind, from: n.id })
      }
    }
  }
  return out
}

/** Every scene inside a part, in order (a scene's is just itself). */
export function scenesWithin(node: PlanNode): PlanNode[] {
  if (node.kind === 'scene') return [node]
  return node.children.flatMap((c) =>
    isLeafKind(c.kind) && c.kind !== 'scene' ? [] : scenesWithin(c),
  )
}

/** Remove a connection wherever it's stored. */
export function removeElementLink(outline: Outline, fromId: ID, linkId: ID): Outline {
  const node = findPlanNode(outline.nodes, fromId)
  if (!node) return outline
  return setNodeFields(outline, fromId, {
    links: (node.links ?? []).filter((l) => l.id !== linkId),
  })
}

/* ------------------------------------------------------------------ */
/* Not placed yet (D66)                                                */
/* ------------------------------------------------------------------ */

/** Events and scenes waiting for a place in the story, in the order you keep them. */
export function unplacedOf(plan: Pick<StoryPlan, 'unplaced'>): PlanNode[] {
  return plan.unplaced ?? []
}

/** A part of the plan wherever it is: in the outline, or not placed yet. */
export function findInPlan(plan: Pick<StoryPlan, 'outline' | 'unplaced'>, id: ID) {
  return findPlanNode(plan.outline.nodes, id) ?? unplacedOf(plan).find((n) => n.id === id)
}

/** Note down something that needs to happen, without deciding where yet. */
export function addUnplaced(
  plan: StoryPlan,
  text: string,
  id: ID,
  extra: Partial<PlanNode> = {},
): PlanChanges {
  const node: PlanNode = {
    ...extra,
    id,
    text: text.replace(/\s*\n\s*/g, ' ').trim(),
    children: [],
    kind: 'scene',
    status: 'idea',
  }
  return { unplaced: [...unplacedOf(plan), node] }
}

/** Change a part of the plan, whether it's in the outline or still waiting. */
export function setPlanNodeFields(
  plan: StoryPlan,
  id: ID,
  changes: Partial<PlanNode>,
): PlanChanges {
  if (unplacedOf(plan).some((n) => n.id === id))
    return {
      unplaced: unplacedOf(plan).map((n) => (n.id === id ? { ...n, ...changes } : n)),
    }
  return { outline: setNodeFields(plan.outline, id, changes) }
}

export function removeUnplaced(plan: StoryPlan, id: ID): PlanChanges {
  return { unplaced: unplacedOf(plan).filter((n) => n.id !== id) }
}

/** Move a waiting item up or down the list. */
export function moveUnplaced(plan: StoryPlan, id: ID, dir: -1 | 1): PlanChanges {
  const list = [...unplacedOf(plan)]
  const i = list.findIndex((n) => n.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return {}
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  return { unplaced: list }
}

/**
 * Give a waiting item its place: it becomes a scene at the end of `parentId`
 * (an act, chapter…; null = the end of the story), keeping everything noted on it.
 */
export function placeUnplaced(plan: StoryPlan, id: ID, parentId: ID | null): PlanChanges {
  const node = unplacedOf(plan).find((n) => n.id === id)
  if (!node) throw new OpError('That isn’t waiting to be placed')
  return {
    outline: appendScene(plan.outline, parentId, node),
    unplaced: unplacedOf(plan).filter((n) => n.id !== id),
  }
}

/** Not sure where a scene goes after all: take it out of the outline and keep it waiting. */
export function unplaceScene(plan: StoryPlan, id: ID): PlanChanges {
  const node = findPlanNode(plan.outline.nodes, id)
  if (!node || (node.kind ?? 'scene') !== 'scene') throw new OpError('Only a scene can wait')
  const { outline } = detachNode(plan.outline, id)
  return { outline, unplaced: [...unplacedOf(plan), node] }
}
