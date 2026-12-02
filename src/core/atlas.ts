/**
 * Drawn maps (D61): an original map built on a canvas — icons (houses,
 * mountains…), drawn lines (roads, rivers, borders) and areas (lakes,
 * forests), text labels, and entries from the space shown by reference.
 *
 * Each object is its own record (`mapItems`), so a map with hundreds of
 * objects saves and undoes one change at a time. Every change here is one
 * undo step; dragging many objects at once is one change.
 */
import type { SpaceDoc } from './doc'
import { isLive } from './doc'
import { createMap } from './maps'
import type { AtlasLook, AtlasSettings, ID, MapItem, MindMap } from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'

export const ATLAS_LOOKS: Array<{ key: AtlasLook; label: string; description: string }> = [
  { key: 'illustrated', label: 'Illustrated', description: 'A storybook map on warm paper.' },
  { key: 'minimal', label: 'Minimal', description: 'Clean lines on a plain ground.' },
  { key: 'town', label: 'Town plan', description: 'Streets and buildings from above.' },
  { key: 'region', label: 'Region', description: 'Towns, roads and countryside.' },
  { key: 'floorplan', label: 'Floor plan', description: 'Rooms of a building, on a grid.' },
  { key: 'world', label: 'World', description: 'Continents, seas and borders.' },
]

/** The layers a new map starts with, bottom first (rename, add or remove them). */
export const DEFAULT_LAYERS = [
  'Geography',
  'Roads & paths',
  'Buildings',
  'Places',
  'Characters',
  'Events',
  'Notes',
]

export function newAtlasSettings(look: AtlasLook, newId: () => ID): AtlasSettings {
  return { look, labels: true, layers: DEFAULT_LAYERS.map((name) => ({ id: newId(), name })) }
}

export function createAtlas(
  doc: SpaceDoc,
  input: { title: string; look: AtlasLook; storyId?: ID | null },
  ctx: OpContext,
): { map: MindMap; patches: Patch[] } {
  const made = createMap(doc, { title: input.title, style: 'atlas' }, ctx)
  const map: MindMap = {
    ...made.map,
    atlas: newAtlasSettings(input.look, ctx.newId),
    ...(input.storyId ? { storyId: input.storyId } : {}),
  }
  return { map, patches: [{ table: 'maps', id: map.id, before: null, after: map }] }
}

export function itemsOf(doc: SpaceDoc, mapId: ID): MapItem[] {
  return Object.values(doc.mapItems)
    .filter((m) => m.mapId === mapId && isLive(m))
    .sort((a, b) => a.z - b.z)
}

const must = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new OpError(`${what} not found`)
  return v
}

export function updateAtlas(
  doc: SpaceDoc,
  mapId: ID,
  changes: Partial<AtlasSettings>,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.maps[mapId], 'Map')
  if (!before.atlas) throw new OpError('Not a drawn map')
  const after: MindMap = {
    ...before,
    atlas: { ...before.atlas, ...changes },
    updatedAt: ctx.now(),
  }
  return [{ table: 'maps', id: mapId, before, after }]
}

export type NewItem = Omit<
  MapItem,
  'id' | 'createdAt' | 'updatedAt' | 'spaceId' | 'mapId' | 'z'
> & {
  id?: ID
}

/** Put new objects on the map, on top of everything else. */
export function addItems(
  doc: SpaceDoc,
  mapId: ID,
  items: NewItem[],
  ctx: OpContext,
): { items: MapItem[]; patches: Patch[] } {
  const map = must(doc.maps[mapId], 'Map')
  if (!map.atlas) throw new OpError('Not a drawn map')
  const top = itemsOf(doc, mapId).reduce((z, m) => Math.max(z, m.z), 0)
  const at = ctx.now()
  const made = items.map((it, i): MapItem => ({
    ...it,
    id: it.id ?? ctx.newId(),
    spaceId: doc.space.id,
    mapId,
    z: top + i + 1,
    createdAt: at,
    updatedAt: at,
  }))
  return {
    items: made,
    patches: made.map((m) => ({ table: 'mapItems' as const, id: m.id, before: null, after: m })),
  }
}

/** Change several objects at once (a drag of a selection is one change). */
export function updateItems(
  doc: SpaceDoc,
  changes: ReadonlyMap<ID, Partial<MapItem>> | Record<ID, Partial<MapItem>>,
  ctx: OpContext,
): Patch[] {
  const entries = changes instanceof Map ? [...changes] : Object.entries(changes)
  const at = ctx.now()
  return entries.map(([id, c]) => {
    const before = must(doc.mapItems[id], 'Map object')
    return { table: 'mapItems', id, before, after: { ...before, ...c, updatedAt: at } }
  })
}

export function removeItems(doc: SpaceDoc, ids: readonly ID[], ctx: OpContext): Patch[] {
  const at = ctx.now()
  return ids
    .map((id) => doc.mapItems[id])
    .filter((m): m is MapItem => !!m && isLive(m))
    .map((m) => ({
      table: 'mapItems' as const,
      id: m.id,
      before: m,
      after: { ...m, deletedAt: at },
    }))
}

/** Copies of the objects, a little down and to the right; groups stay groups. */
export function duplicateItems(
  doc: SpaceDoc,
  ids: readonly ID[],
  ctx: OpContext,
  offset = 24,
): { items: MapItem[]; patches: Patch[] } {
  const source = ids.map((id) => must(doc.mapItems[id], 'Map object'))
  if (source.length === 0) return { items: [], patches: [] }
  const mapId = source[0]!.mapId
  const groups = new Map<ID, ID>()
  const copies: NewItem[] = source.map((m) => {
    const { id: _id, createdAt: _c, updatedAt: _u, spaceId: _s, mapId: _m, z: _z, ...rest } = m
    const groupId = m.groupId
      ? (groups.get(m.groupId) ?? groups.set(m.groupId, ctx.newId()).get(m.groupId)!)
      : null
    return {
      ...rest,
      groupId,
      x: m.x + offset,
      y: m.y + offset,
      ...(m.points ? { points: m.points.map(([x, y]) => [x + offset, y + offset]) } : {}),
    }
  })
  return addItems(doc, mapId, copies, ctx)
}

/** Bring to the front / send to the back (keeps their order among themselves). */
export function restack(
  doc: SpaceDoc,
  ids: readonly ID[],
  to: 'front' | 'back',
  ctx: OpContext,
): Patch[] {
  if (ids.length === 0) return []
  const all = itemsOf(doc, doc.mapItems[ids[0]!]!.mapId)
  const moving = new Set(ids)
  const chosen = all.filter((m) => moving.has(m.id))
  const changes = new Map<ID, Partial<MapItem>>()
  if (to === 'front') {
    const top = all.reduce((z, m) => Math.max(z, m.z), 0)
    chosen.forEach((m, i) => changes.set(m.id, { z: top + i + 1 }))
  } else {
    const bottom = all.reduce((z, m) => Math.min(z, m.z), 0)
    chosen.forEach((m, i) => changes.set(m.id, { z: bottom - chosen.length + i }))
  }
  return updateItems(doc, changes, ctx)
}

/** Everything in the same group as any of these objects. */
export function withGroups(items: readonly MapItem[], ids: ReadonlySet<ID>): Set<ID> {
  const groups = new Set(items.filter((m) => ids.has(m.id) && m.groupId).map((m) => m.groupId!))
  const out = new Set(ids)
  for (const m of items) if (m.groupId && groups.has(m.groupId)) out.add(m.id)
  return out
}

/** The box around an object, for selection and fitting the view. */
export function itemBounds(m: Pick<MapItem, 'x' | 'y' | 'w' | 'h' | 'points'>) {
  if (m.points && m.points.length) {
    const xs = m.points.map((p) => p[0])
    const ys = m.points.map((p) => p[1])
    return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }
  }
  return { x1: m.x - m.w / 2, y1: m.y - m.h / 2, x2: m.x + m.w / 2, y2: m.y + m.h / 2 }
}

export function boundsOf(items: readonly MapItem[]) {
  if (items.length === 0) return null
  const b = items.map(itemBounds)
  return {
    x1: Math.min(...b.map((r) => r.x1)),
    y1: Math.min(...b.map((r) => r.y1)),
    x2: Math.max(...b.map((r) => r.x2)),
    y2: Math.max(...b.map((r) => r.y2)),
  }
}

/**
 * A free spot for a new object near `x, y`: the centre if it's clear, else the
 * nearest clear place on a widening spiral around it — so things added one
 * after another don't pile up on each other.
 */
export function freeSpot(
  items: readonly Pick<MapItem, 'x' | 'y' | 'w' | 'h' | 'points'>[],
  x: number,
  y: number,
  w: number,
  h: number,
): [number, number] {
  const boxes = items.map(itemBounds)
  const clear = (cx: number, cy: number) =>
    !boxes.some(
      (b) =>
        b.x1 < cx + w / 2 + 8 &&
        b.x2 > cx - w / 2 - 8 &&
        b.y1 < cy + h / 2 + 8 &&
        b.y2 > cy - h / 2 - 8,
    )
  if (clear(x, y)) return [x, y]
  const step = Math.max(w, h) * 1.25
  for (let ring = 1; ring < 12; ring++) {
    const n = ring * 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const cx = x + Math.cos(a) * step * ring
      const cy = y + Math.sin(a) * step * ring
      if (clear(cx, cy)) return [Math.round(cx), Math.round(cy)]
    }
  }
  return [x, y]
}

/** About how wide a text label of height `h` needs to be to fit its words. */
export function textWidth(label: string, h: number): number {
  return Math.round(Math.max(h * 1.5, (label || 'Label').length * h * 0.45 + h * 0.6))
}
