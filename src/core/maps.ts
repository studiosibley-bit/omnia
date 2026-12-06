/**
 * Mind maps (Stage 2, D33): operations and queries.
 *
 * A map is a set of cards. In a *branches* map cards hang from each other
 * (parentId) and are laid out automatically; in a *whiteboard* map every card
 * sits where it was put. A card can be plain words or an entry from the space.
 *
 * Lines: a line between two entries is a real relationship (a Link) and shows
 * on both entries' pages. Any other line is a MapEdge that lives on the map.
 */
import { isLive, type SpaceDoc } from './doc'
import { mentionedIds, readText } from './mentions'
import type { CatColor, Entity, ID, Link, MapEdge, MapNode, MapStyle, MindMap } from './model/types'
import { addLink, cleanTitle, createEntity, OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import { currentPlan, findInPlan } from './plans'

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export function liveMaps(doc: SpaceDoc): MindMap[] {
  return Object.values(doc.maps)
    .filter(isLive)
    .sort((a, b) => a.createdAt - b.createdAt)
}

/** A story's plot board (D54), as opposed to any other map made for a story (D90). */
export function isPlotBoard(map: Pick<MindMap, 'storyId' | 'plotBoard' | 'style'>): boolean {
  return !!map.storyId && (map.plotBoard ?? map.style !== 'atlas')
}

/** The story a map is for, if it's still there (D90). */
export function storyOfMap(doc: SpaceDoc, map: Pick<MindMap, 'storyId'>) {
  const story = map.storyId ? doc.projects[map.storyId] : undefined
  return story && isLive(story) ? story : undefined
}

/** A story's maps (D90): its plot board first, then the rest as they were made. */
export function mapsOfStory(doc: SpaceDoc, storyId: ID): MindMap[] {
  const maps = liveMaps(doc).filter((m) => m.storyId === storyId)
  return [...maps.filter(isPlotBoard), ...maps.filter((m) => !isPlotBoard(m))]
}

/** Choose the story a map is for, or none (D90). A plot board keeps its story. */
export function setMapStory(doc: SpaceDoc, id: ID, storyId: ID | null, ctx: OpContext): Patch[] {
  const before = must(doc.maps[id], 'Map')
  if (isPlotBoard(before)) throw new OpError('A plot board belongs to its story')
  if (storyId && !doc.projects[storyId]) throw new OpError('Story not found')
  if ((before.storyId ?? null) === storyId) return []
  const after: MindMap = { ...before, storyId, updatedAt: ctx.now() }
  if (storyId && before.style !== 'atlas') after.plotBoard = false
  return [{ table: 'maps', id, before, after }]
}

export function nodesOf(doc: SpaceDoc, mapId: ID): MapNode[] {
  return Object.values(doc.mapNodes).filter((n) => n.mapId === mapId && isLive(n))
}

export function edgesOf(doc: SpaceDoc, mapId: ID): MapEdge[] {
  return Object.values(doc.mapEdges).filter((e) => e.mapId === mapId && isLive(e))
}

export function childrenOf(nodes: readonly MapNode[], parentId: ID | null): MapNode[] {
  return nodes.filter((n) => n.parentId === parentId).sort((a, b) => a.order - b.order)
}

/** The node and everything that grows from it. */
export function subtreeIds(nodes: readonly MapNode[], id: ID): Set<ID> {
  const out = new Set<ID>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const n of nodes) {
      if (n.parentId && out.has(n.parentId) && !out.has(n.id)) {
        out.add(n.id)
        grew = true
      }
    }
  }
  return out
}

/** Relationships whose two entries are both on the map, with the cards they join. */
export function relationshipsOnMap(
  doc: SpaceDoc,
  nodes: readonly MapNode[],
): Array<{ link: Link; from: MapNode; to: MapNode }> {
  const byEntity = new Map<ID, MapNode>()
  for (const n of nodes) if (n.entityId) byEntity.set(n.entityId, n)
  const out: Array<{ link: Link; from: MapNode; to: MapNode }> = []
  for (const link of Object.values(doc.links)) {
    if (!isLive(link)) continue
    const from = byEntity.get(link.fromId)
    const to = byEntity.get(link.toId)
    if (from && to) out.push({ link, from, to })
  }
  return out
}

/** The words a card shows: an entry's current title, a scene's (D54), or its own text. */
export function cardLabel(doc: SpaceDoc, node: MapNode): string {
  if (node.entityId) {
    const e = doc.entities[node.entityId]
    return e ? e.title || 'Untitled' : 'Missing entry'
  }
  if (node.planNodeId) {
    const storyId = doc.maps[node.mapId]?.storyId
    const plan = storyId ? currentPlan(doc, storyId) : undefined
    const part = plan ? findInPlan(plan, node.planNodeId) : undefined
    if (part) return readText(part.text) || 'Untitled'
  }
  return readText(node.text)
}

/** Maps an entry appears on — as a card of its own, @-mentioned in a card, or on a drawn map. */
export function mapsWithEntity(doc: SpaceDoc, entityId: ID): MindMap[] {
  const ids = new Set(
    Object.values(doc.mapNodes)
      .filter(
        (n) =>
          isLive(n) && (n.entityId === entityId || mentionedIds(n.text ?? '').includes(entityId)),
      )
      .map((n) => n.mapId),
  )
  // Drawn maps (D63): placed there, linked from an object, related, or mentioned in its details.
  for (const m of Object.values(doc.mapItems ?? {}))
    if (
      isLive(m) &&
      (m.entityId === entityId ||
        m.related?.includes(entityId) ||
        mentionedIds(`${m.description ?? ''} ${m.notes ?? ''}`).includes(entityId))
    )
      ids.add(m.mapId)
  return liveMaps(doc).filter((m) => ids.has(m.id))
}

/* ------------------------------------------------------------------ */
/* Maps                                                                */
/* ------------------------------------------------------------------ */

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new OpError(`${what} not found`)
  return value
}

export function createMap(
  doc: SpaceDoc,
  input: { title: string; style: MapStyle; storyId?: ID | null },
  ctx: OpContext,
): { map: MindMap; centre: MapNode | null; patches: Patch[] } {
  const at = ctx.now()
  const map: MindMap = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    title: cleanTitle(input.title, 'Untitled map'),
    style: input.style,
    // Made for a story (D90); a story's plot board is started with startStoryMap.
    ...(input.storyId ? { storyId: input.storyId, plotBoard: false } : {}),
  }
  const patches: Patch[] = [{ table: 'maps', id: map.id, before: null, after: map }]
  let centre: MapNode | null = null
  if (input.style === 'branches') {
    centre = {
      id: ctx.newId(),
      createdAt: at,
      updatedAt: at,
      spaceId: doc.space.id,
      mapId: map.id,
      text: map.title,
      parentId: null,
      order: 0,
      x: 0,
      y: 0,
    }
    patches.push({ table: 'mapNodes', id: centre.id, before: null, after: centre })
  }
  return { map, centre, patches }
}

export function updateMap(
  doc: SpaceDoc,
  id: ID,
  changes: { title?: string },
  ctx: OpContext,
): Patch[] {
  const before = must(doc.maps[id], 'Map')
  const after: MindMap = {
    ...before,
    ...(changes.title !== undefined ? { title: changes.title.replace(/[\r\n]+/g, ' ') } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'maps', id, before, after }]
}

/** Maps go to the trash; their cards stay with them so restoring is complete. */
export function trashMap(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.maps[id], 'Map')
  return [{ table: 'maps', id, before, after: { ...before, deletedAt: ctx.now() } }]
}

export function restoreMap(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.maps[id], 'Map')
  const { deletedAt: _d, ...rest } = before
  return [{ table: 'maps', id, before, after: { ...rest, updatedAt: ctx.now() } }]
}

/** Delete a trashed map and its cards for good. */
export function purgeMap(doc: SpaceDoc, id: ID): Patch[] {
  const before = must(doc.maps[id], 'Map')
  const patches: Patch[] = []
  for (const n of Object.values(doc.mapNodes)) {
    if (n.mapId === id) patches.push({ table: 'mapNodes', id: n.id, before: n, after: null })
  }
  for (const e of Object.values(doc.mapEdges)) {
    if (e.mapId === id) patches.push({ table: 'mapEdges', id: e.id, before: e, after: null })
  }
  for (const m of Object.values(doc.mapItems)) {
    if (m.mapId === id) patches.push({ table: 'mapItems', id: m.id, before: m, after: null })
  }
  patches.push({ table: 'maps', id, before, after: null })
  return patches
}

export function duplicateMap(
  doc: SpaceDoc,
  id: ID,
  ctx: OpContext,
): { map: MindMap; patches: Patch[] } {
  const source = must(doc.maps[id], 'Map')
  const at = ctx.now()
  const map: MindMap = {
    ...source,
    id: ctx.newId(),
    title: `${source.title} (copy)`,
    createdAt: at,
    updatedAt: at,
    // A copy of a plot board is another map for the story, not a second board (D90).
    ...(isPlotBoard(source) ? { plotBoard: false } : {}),
  }
  const patches: Patch[] = [{ table: 'maps', id: map.id, before: null, after: map }]
  const nodes = nodesOf(doc, id)
  const ids = new Map(nodes.map((n) => [n.id, ctx.newId()]))
  for (const n of nodes) {
    const copy: MapNode = {
      ...n,
      id: ids.get(n.id)!,
      mapId: map.id,
      parentId: n.parentId ? (ids.get(n.parentId) ?? null) : null,
      createdAt: at,
      updatedAt: at,
    }
    patches.push({ table: 'mapNodes', id: copy.id, before: null, after: copy })
  }
  for (const e of edgesOf(doc, id)) {
    const from = ids.get(e.fromId)
    const to = ids.get(e.toId)
    if (!from || !to) continue
    const copy: MapEdge = {
      ...e,
      id: ctx.newId(),
      mapId: map.id,
      fromId: from,
      toId: to,
      createdAt: at,
      updatedAt: at,
    }
    patches.push({ table: 'mapEdges', id: copy.id, before: null, after: copy })
  }
  // A drawn map's objects (D61); objects grouped together stay grouped in the copy.
  const groups = new Map<ID, ID>()
  for (const m of Object.values(doc.mapItems)) {
    if (m.mapId !== id || m.deletedAt !== undefined) continue
    const groupId = m.groupId
      ? (groups.get(m.groupId) ?? groups.set(m.groupId, ctx.newId()).get(m.groupId)!)
      : null
    const copy = { ...m, id: ctx.newId(), mapId: map.id, groupId, createdAt: at, updatedAt: at }
    patches.push({ table: 'mapItems', id: copy.id, before: null, after: copy })
  }
  return { map, patches }
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/** Where a card goes among its siblings: after `after`, first (`null`), or last. */
export function orderFor(siblings: readonly MapNode[], after?: ID | null): number {
  if (siblings.length === 0) return 0
  if (after === null) return siblings[0]!.order - 1
  if (after) {
    const i = siblings.findIndex((s) => s.id === after)
    if (i >= 0) {
      const next = siblings[i + 1]
      return next ? (siblings[i]!.order + next.order) / 2 : siblings[i]!.order + 1
    }
  }
  return siblings[siblings.length - 1]!.order + 1
}

/** A first-level branch goes on the side with fewer branches (right on a tie). */
export function sideFor(nodes: readonly MapNode[], parent: MapNode | undefined): 'left' | 'right' {
  if (!parent || parent.parentId !== null) return 'right'
  const kids = childrenOf(nodes, parent.id)
  const left = kids.filter((k) => k.side === 'left').length
  return left < kids.length - left ? 'left' : 'right'
}

export function addNode(
  doc: SpaceDoc,
  input: {
    mapId: ID
    parentId?: ID | null
    /** Place after this sibling (otherwise last). */
    after?: ID
    text?: string
    entityId?: ID | null
    x?: number
    y?: number
    side?: 'left' | 'right'
    color?: CatColor | null
    /** Use this id (lets the screen show the card before it exists). */
    id?: ID
  },
  ctx: OpContext,
): { node: MapNode; patches: Patch[] } {
  const map = must(doc.maps[input.mapId], 'Map')
  const nodes = nodesOf(doc, map.id)
  const parentId = map.style === 'branches' ? (input.parentId ?? null) : null
  const parent = parentId ? nodes.find((n) => n.id === parentId) : undefined
  if (parentId && !parent) throw new OpError('Card not found')
  if (input.entityId) {
    must(doc.entities[input.entityId], 'Entry')
    if (nodes.some((n) => n.entityId === input.entityId)) {
      throw new OpError('That entry is already on this map')
    }
  }
  const at = ctx.now()
  const firstLevel = parent !== undefined && parent.parentId === null
  const node: MapNode = {
    id: input.id ?? ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    mapId: map.id,
    text: input.entityId ? '' : (input.text ?? '').trim(),
    ...(input.entityId ? { entityId: input.entityId } : {}),
    parentId,
    order: orderFor(childrenOf(nodes, parentId), input.after),
    x: input.x ?? 0,
    y: input.y ?? 0,
    ...(firstLevel ? { side: input.side ?? sideFor(nodes, parent) } : {}),
    ...(input.color ? { color: input.color } : {}),
  }
  return { node, patches: [{ table: 'mapNodes', id: node.id, before: null, after: node }] }
}

export function updateNode(
  doc: SpaceDoc,
  id: ID,
  changes: Partial<Pick<MapNode, 'text' | 'color' | 'collapsed' | 'x' | 'y' | 'side'>>,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.mapNodes[id], 'Card')
  const after: MapNode = {
    ...before,
    ...changes,
    ...(changes.text !== undefined ? { text: changes.text.replace(/\s+$/, '') } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'mapNodes', id, before, after }]
}

/**
 * Move a card: under another card (branches), or out on its own at (x, y).
 * A card can't move under itself or its own branches.
 */
export function moveNode(
  doc: SpaceDoc,
  id: ID,
  to: {
    parentId: ID | null
    /** Sibling to follow; null = first; omitted = last. */
    after?: ID | null
    x?: number
    y?: number
    side?: 'left' | 'right'
  },
  ctx: OpContext,
): Patch[] {
  const before = must(doc.mapNodes[id], 'Card')
  const nodes = nodesOf(doc, before.mapId)
  if (to.parentId && subtreeIds(nodes, id).has(to.parentId)) {
    throw new OpError('A card can’t move inside its own branches')
  }
  const parent = to.parentId ? nodes.find((n) => n.id === to.parentId) : undefined
  if (to.parentId && !parent) throw new OpError('Card not found')
  const siblings = childrenOf(nodes, to.parentId).filter((n) => n.id !== id)
  const firstLevel = parent !== undefined && parent.parentId === null
  const { side: _s, ...rest } = before
  const after: MapNode = {
    ...rest,
    parentId: to.parentId,
    order: orderFor(siblings, to.after),
    x: to.x ?? before.x,
    y: to.y ?? before.y,
    ...(firstLevel
      ? {
          side:
            to.side ??
            // Reordering under the same centre keeps the branch on its side.
            (before.parentId === to.parentId && before.side
              ? before.side
              : sideFor(
                  nodes.filter((n) => n.id !== id),
                  parent,
                )),
        }
      : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'mapNodes', id, before, after }]
}

/**
 * Remove cards and everything growing from them, with the map lines touching
 * them. Relationships between entries are NOT removed — they're still true.
 */
export function removeNodes(doc: SpaceDoc, ids: readonly ID[], ctx: OpContext): Patch[] {
  const first = ids.map((id) => doc.mapNodes[id]).find(Boolean)
  if (!first) return []
  const nodes = nodesOf(doc, first.mapId)
  const gone = new Set<ID>()
  for (const id of ids) for (const x of subtreeIds(nodes, id)) gone.add(x)
  const at = ctx.now()
  const patches: Patch[] = []
  for (const n of nodes) {
    if (gone.has(n.id)) {
      patches.push({ table: 'mapNodes', id: n.id, before: n, after: { ...n, deletedAt: at } })
    }
  }
  for (const e of edgesOf(doc, first.mapId)) {
    if (gone.has(e.fromId) || gone.has(e.toId)) {
      patches.push({ table: 'mapEdges', id: e.id, before: e, after: { ...e, deletedAt: at } })
    }
  }
  return patches
}

/* ------------------------------------------------------------------ */
/* Lines                                                               */
/* ------------------------------------------------------------------ */

/** Relationships that read the same from both sides (see relations.ts). */
export { isMutualKind } from './relations'
import { isMutualKind } from './relations'

function linkBetween(doc: SpaceDoc, a: ID, b: ID): Link | undefined {
  return Object.values(doc.links).find(
    (l) => isLive(l) && ((l.fromId === a && l.toId === b) || (l.fromId === b && l.toId === a)),
  )
}

export type Connection =
  | { kind: 'link'; link: Link; created: boolean; patches: Patch[] }
  | { kind: 'edge'; edge: MapEdge; created: boolean; patches: Patch[] }

/**
 * Draw a line between two cards. Between two entries it's a relationship
 * (shown on both pages); otherwise it's a line on this map. Drawing a line
 * that already exists just returns it.
 */
export function connectNodes(
  doc: SpaceDoc,
  fromId: ID,
  toId: ID,
  ctx: OpContext,
  label = '',
): Connection {
  if (fromId === toId) throw new OpError('A card can’t connect to itself')
  const from = must(doc.mapNodes[fromId], 'Card')
  const to = must(doc.mapNodes[toId], 'Card')
  if (from.entityId && to.entityId) {
    if (from.entityId === to.entityId) throw new OpError('That’s the same entry')
    const existing = linkBetween(doc, from.entityId, to.entityId)
    if (existing) return { kind: 'link', link: existing, created: false, patches: [] }
    const kind = label.trim() || 'related to'
    const r = addLink(
      doc,
      { fromId: from.entityId, toId: to.entityId, kind, directed: !isMutualKind(kind) },
      ctx,
    )
    return { kind: 'link', link: r.link, created: true, patches: r.patches }
  }
  const existing = edgesOf(doc, from.mapId).find(
    (e) => (e.fromId === fromId && e.toId === toId) || (e.fromId === toId && e.toId === fromId),
  )
  if (existing) return { kind: 'edge', edge: existing, created: false, patches: [] }
  const at = ctx.now()
  const edge: MapEdge = {
    id: ctx.newId(),
    createdAt: at,
    updatedAt: at,
    spaceId: doc.space.id,
    mapId: from.mapId,
    fromId,
    toId,
    label: label.trim(),
  }
  return {
    kind: 'edge',
    edge,
    created: true,
    patches: [{ table: 'mapEdges', id: edge.id, before: null, after: edge }],
  }
}

export function updateMapEdge(
  doc: SpaceDoc,
  id: ID,
  changes: { label: string },
  ctx: OpContext,
): Patch[] {
  const before = must(doc.mapEdges[id], 'Line')
  const after: MapEdge = { ...before, label: changes.label.trim(), updatedAt: ctx.now() }
  return [{ table: 'mapEdges', id, before, after }]
}

export function removeMapEdge(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.mapEdges[id], 'Line')
  return [{ table: 'mapEdges', id, before, after: { ...before, deletedAt: ctx.now() } }]
}

/* ------------------------------------------------------------------ */
/* Cards ⇄ entries                                                     */
/* ------------------------------------------------------------------ */

/**
 * Make a plain card show an entry. Lines from it to other entries become
 * relationships, keeping their labels.
 */
export function linkNodeToEntry(doc: SpaceDoc, nodeId: ID, entityId: ID, ctx: OpContext): Patch[] {
  const node = must(doc.mapNodes[nodeId], 'Card')
  must(doc.entities[entityId], 'Entry')
  const nodes = nodesOf(doc, node.mapId)
  if (nodes.some((n) => n.id !== nodeId && n.entityId === entityId)) {
    throw new OpError('That entry is already on this map')
  }
  const at = ctx.now()
  const after: MapNode = { ...node, entityId, text: '', updatedAt: at }
  const patches: Patch[] = [{ table: 'mapNodes', id: nodeId, before: node, after }]
  let working: SpaceDoc = { ...doc, mapNodes: { ...doc.mapNodes, [nodeId]: after } }
  for (const e of edgesOf(doc, node.mapId)) {
    if (e.fromId !== nodeId && e.toId !== nodeId) continue
    const other = working.mapNodes[e.fromId === nodeId ? e.toId : e.fromId]
    if (!other?.entityId || other.entityId === entityId) continue
    patches.push({ table: 'mapEdges', id: e.id, before: e, after: { ...e, deletedAt: at } })
    const c = connectNodes(working, e.fromId, e.toId, ctx, e.label)
    patches.push(...c.patches)
    if (c.kind === 'link' && c.created) {
      working = { ...working, links: { ...working.links, [c.link.id]: c.link } }
    }
  }
  return patches
}

/** Turn a plain card into a new entry of `typeId`, named after the card. */
export function nodeToEntry(
  doc: SpaceDoc,
  nodeId: ID,
  typeId: ID,
  ctx: OpContext,
): { entity: Entity; patches: Patch[] } {
  const node = must(doc.mapNodes[nodeId], 'Card')
  if (node.entityId) throw new OpError('This card is already an entry')
  const title = readText(node.text).split('\n')[0]!.trim()
  const created = createEntity(doc, { typeId, title }, ctx)
  const withEntity: SpaceDoc = {
    ...doc,
    entities: { ...doc.entities, [created.entity.id]: created.entity },
  }
  return {
    entity: created.entity,
    patches: [...created.patches, ...linkNodeToEntry(withEntity, nodeId, created.entity.id, ctx)],
  }
}
