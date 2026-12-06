/**
 * A story's plot board (D54): the story's own mind map (a whiteboard), where
 * scenes and parts of the plan sit as cards beside free ideas — what-ifs,
 * possibilities — with lines for cause and effect. A card can stand for a
 * scene (it shows the scene's current title, and renaming it renames the
 * scene), and an idea card can be turned into a real scene in the outline.
 */
import { applyPatches, type SpaceDoc } from './doc'
import {
  addNode,
  connectNodes,
  createMap,
  isPlotBoard,
  liveMaps,
  nodesOf,
  updateNode,
} from './maps'
import { readText } from './mentions'
import type { ID, MapNode, MindMap, PlanNode, StoryPlan } from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import {
  addUnplaced,
  appendScene,
  currentPlan,
  findInPlan,
  findPlanNode,
  isLeafKind,
  scenesInOrder,
  scenesWithin,
  setPlanNodeFields,
  unitLabel,
  unplacedOf,
  updatePlan,
} from './plans'

/** Words offered for lines on a plot board (any can be typed). */
export const PLOT_LINE_WORDS = [
  'leads to',
  'causes',
  'because of',
  'what if…',
  'instead of',
  'reveals',
  'complicates',
  'resolves',
]

/** The story's plot board, if it has one. */
export function storyMapOf(doc: SpaceDoc, storyId: ID): MindMap | undefined {
  return liveMaps(doc)
    .filter((m) => m.storyId === storyId && isPlotBoard(m))
    .sort((a, b) => a.createdAt - b.createdAt)[0]
}

/** What a plot card stands for, in the story's current plan (undefined if it's gone). */
export function planCardInfo(
  doc: SpaceDoc,
  node: Pick<MapNode, 'mapId' | 'planNodeId'>,
): { plan: StoryPlan; node: PlanNode; label: string; title: string } | undefined {
  if (!node.planNodeId) return undefined
  const storyId = doc.maps[node.mapId]?.storyId
  const plan = storyId ? currentPlan(doc, storyId) : undefined
  const part = plan ? findInPlan(plan, node.planNodeId) : undefined
  if (!plan || !part) return undefined
  // Waiting for a place in the story (D66): the card says so.
  if (!findPlanNode(plan.outline.nodes, part.id))
    return { plan, node: part, label: 'Not placed yet', title: readText(part.text) || 'Untitled' }
  const number =
    part.kind === 'scene'
      ? scenesInOrder(plan.outline).find((r) => r.scene.id === part.id)?.number
      : undefined
  return {
    plan,
    node: part,
    label:
      part.kind === 'scene' ? `Scene ${number ?? ''}`.trim() : unitLabel(plan, part.kind ?? 'act'),
    title: readText(part.text) || (part.kind === 'scene' ? 'Untitled scene' : 'Untitled'),
  }
}

const COL = 240
const ROW = 170

/**
 * Start a story's plot board, laid out from its plan: a row per act (or
 * top-level part) with the part first and then its scenes, each leading to
 * the next.
 */
export function startStoryMap(
  doc: SpaceDoc,
  storyId: ID,
  ctx: OpContext,
): { map: MindMap; patches: Patch[] } {
  const story = doc.projects[storyId]
  if (!story) throw new OpError('Story not found')
  if (storyMapOf(doc, storyId)) throw new OpError('This story already has a plot board')
  const made = createMap(
    doc,
    { title: `${story.title || 'Untitled story'} — plot board`, style: 'whiteboard' },
    ctx,
  )
  const map: MindMap = { ...made.map, storyId, plotBoard: true }
  let patches: Patch[] = [{ table: 'maps', id: map.id, before: null, after: map }]
  let d = applyPatches(doc, patches)
  const plan = currentPlan(doc, storyId)
  if (!plan) return { map, patches }

  const parts = plan.outline.nodes.filter((n) => n.kind !== 'note')
  const looseScenes = parts.filter((n) => n.kind === 'scene')
  const rows: PlanNode[][] = []
  for (const part of parts) {
    if (part.kind === 'scene') continue
    const inside = scenesWithin(part)
    const items = inside.length
      ? inside
      : part.children.filter((c) => c.kind !== 'note' && !isLeafKind(c.kind))
    rows.push([part, ...items])
  }
  if (looseScenes.length) rows.push(looseScenes)

  rows.forEach((row, r) => {
    let prev: ID | null = null
    row.forEach((item, c) => {
      const add = addNode(
        d,
        {
          mapId: map.id,
          x: c * COL,
          y: r * ROW,
          text: readText(item.text),
          ...(c === 0 && item.kind !== 'scene' ? { color: 'violet' as const } : {}),
        },
        ctx,
      )
      const node: MapNode = { ...add.node, planNodeId: item.id }
      const step: Patch[] = [{ table: 'mapNodes', id: node.id, before: null, after: node }]
      d = applyPatches(d, step)
      patches = [...patches, ...step]
      if (prev) {
        const line = connectNodes(d, prev, node.id, ctx)
        d = applyPatches(d, line.patches)
        patches = [...patches, ...line.patches]
      }
      prev = node.id
    })
  })
  return { map, patches }
}

/** Put a scene or part of the plan on the board as a card. */
export function addPlanCard(
  doc: SpaceDoc,
  mapId: ID,
  planNodeId: ID,
  at: { x: number; y: number },
  ctx: OpContext,
): { node: MapNode; patches: Patch[] } {
  if (nodesOf(doc, mapId).some((n) => n.planNodeId === planNodeId)) {
    throw new OpError('That’s already on the board')
  }
  const info = planCardInfo(doc, { mapId, planNodeId })
  if (!info) throw new OpError('That part of the plan couldn’t be found')
  const add = addNode(doc, { mapId, x: at.x, y: at.y, text: info.title }, ctx)
  const node: MapNode = { ...add.node, planNodeId }
  return { node, patches: [{ table: 'mapNodes', id: node.id, before: null, after: node }] }
}

/** Rename what a plot card stands for (the scene itself), keeping the card's fallback text. */
export function renamePlanCard(doc: SpaceDoc, nodeId: ID, title: string, ctx: OpContext): Patch[] {
  const card = doc.mapNodes[nodeId]
  const info = card && planCardInfo(doc, card)
  if (!card || !info) throw new OpError('Card not found')
  const text = title.replace(/\s+/g, ' ').trim()
  if (!text) return []
  return [
    ...updatePlan(doc, info.plan.id, setPlanNodeFields(info.plan, info.node.id, { text }), ctx),
    ...updateNode(doc, nodeId, { text }, ctx),
  ]
}

/**
 * Turn an idea card into a real scene: it's added to the outline (at the end
 * of `parentId`, or of the story) and the card now stands for it.
 */
export function cardToScene(
  doc: SpaceDoc,
  nodeId: ID,
  parentId: ID | null,
  ctx: OpContext,
): { sceneId: ID; patches: Patch[] } {
  const card = doc.mapNodes[nodeId]
  if (!card) throw new OpError('Card not found')
  if (card.planNodeId || card.entityId) throw new OpError('That card already stands for something')
  const storyId = doc.maps[card.mapId]?.storyId
  const plan = storyId ? currentPlan(doc, storyId) : undefined
  if (!plan) throw new OpError('This board’s story has no plan yet')
  const text = readText(card.text).replace(/\s+/g, ' ').trim()
  if (!text) throw new OpError('Write the idea on the card first')
  const sceneId = ctx.newId()
  const outline = appendScene(plan.outline, parentId, {
    id: sceneId,
    text: card.text.replace(/\s*\n\s*/g, ' ').trim(),
    children: [],
    status: 'idea',
  })
  const before = doc.mapNodes[nodeId]!
  const after: MapNode = { ...before, planNodeId: sceneId, updatedAt: ctx.now() }
  return {
    sceneId,
    patches: [
      ...updatePlan(doc, plan.id, { outline }, ctx),
      { table: 'mapNodes', id: nodeId, before, after },
    ],
  }
}

/** Parts of the plan not yet on the board, in outline order (for "Add from the plan"). */
export function planPartsOffBoard(doc: SpaceDoc, map: MindMap) {
  const plan = map.storyId ? currentPlan(doc, map.storyId) : undefined
  if (!plan) return []
  const on = new Set(
    nodesOf(doc, map.id)
      .map((n) => n.planNodeId)
      .filter(Boolean),
  )
  const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
  const out: Array<{ id: ID; label: string; depth: number }> = []
  const walk = (nodes: PlanNode[], depth: number) =>
    nodes.forEach((n) => {
      if (n.kind === 'note') return
      if (!on.has(n.id)) {
        const title = readText(n.text) || 'Untitled'
        out.push({
          id: n.id,
          depth,
          label:
            n.kind === 'scene'
              ? `${numbers.get(n.id)}. ${title}`
              : `${unitLabel(plan, n.kind ?? 'act')}: ${title}`,
        })
      }
      if (!isLeafKind(n.kind)) walk(n.children, depth + 1)
    })
  walk(plan.outline.nodes, 0)
  for (const n of unplacedOf(plan))
    if (!on.has(n.id))
      out.push({ id: n.id, depth: 0, label: `Not placed yet: ${readText(n.text) || 'Untitled'}` })
  return out
}

/**
 * Keep an idea card for later (D66): it goes on the story's "Not placed yet"
 * list, and the card now stands for it — place it in the outline when you know where.
 */
export function cardToUnplaced(
  doc: SpaceDoc,
  nodeId: ID,
  ctx: OpContext,
): { itemId: ID; patches: Patch[] } {
  const card = doc.mapNodes[nodeId]
  if (!card) throw new OpError('Card not found')
  if (card.planNodeId || card.entityId) throw new OpError('That card already stands for something')
  const storyId = doc.maps[card.mapId]?.storyId
  const plan = storyId ? currentPlan(doc, storyId) : undefined
  if (!plan) throw new OpError('This board’s story has no plan yet')
  const text = readText(card.text).replace(/\s+/g, ' ').trim()
  if (!text) throw new OpError('Write the idea on the card first')
  const itemId = ctx.newId()
  const before = doc.mapNodes[nodeId]!
  return {
    itemId,
    patches: [
      ...updatePlan(doc, plan.id, addUnplaced(plan, card.text, itemId), ctx),
      {
        table: 'mapNodes',
        id: nodeId,
        before,
        after: { ...before, planNodeId: itemId, updatedAt: ctx.now() },
      },
    ],
  }
}
