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
import type { AtlasLook, AtlasSettings, Entity, ID, MapItem, MindMap } from './model/types'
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

/** Districts and zones: drawn see-through, on their own layer on top of everything (D64). */
export const ZONES_LAYER = 'Zones'
export const ZONE_PRESETS: ReadonlySet<string> = new Set(['area:district'])

export function newAtlasSettings(look: AtlasLook, newId: () => ID): AtlasSettings {
  return {
    look,
    labels: true,
    layers: [
      ...DEFAULT_LAYERS.map((name) => ({ id: newId(), name })),
      { id: newId(), name: ZONES_LAYER, role: 'zones' as const },
    ],
  }
}

/** The map's zones layer: the one marked for zones, or (older maps) one called "Zones". */
export function zonesLayerOf(layers: AtlasSettings['layers']) {
  return layers.find((l) => l.role === 'zones') ?? layers.find((l) => l.name === ZONES_LAYER)
}

/**
 * Upgrade (v11) for maps made before zones had their own layer: add a Zones
 * layer on top, and move districts and zones onto it. Null when nothing changes.
 */
export function upgradeAtlasZones(
  map: MindMap,
  items: readonly MapItem[],
  newId: () => ID,
): { map: MindMap; items: MapItem[] } | null {
  if (!map.atlas) return null
  let layers = map.atlas.layers
  let zones = zonesLayerOf(layers)
  let mapChanged = false
  if (!zones) {
    zones = { id: newId(), name: ZONES_LAYER, role: 'zones' }
    layers = [...layers, zones]
    mapChanged = true
  } else if (!zones.role) {
    layers = layers.map((l) => (l.id === zones!.id ? { ...l, role: 'zones' as const } : l))
    mapChanged = true
  }
  const moved = items
    .filter((m) => m.asset && ZONE_PRESETS.has(m.asset) && m.layerId !== zones!.id)
    .map((m) => ({ ...m, layerId: zones!.id }))
  if (!mapChanged && moved.length === 0) return null
  return { map: mapChanged ? { ...map, atlas: { ...map.atlas, layers } } : map, items: moved }
}

/** The zones layer for a new district or zone, made (on top) if the map doesn't have one. */
export function ensureZonesLayer(
  doc: SpaceDoc,
  mapId: ID,
  ctx: OpContext,
): { layerId: ID; patches: Patch[] } {
  const map = must(doc.maps[mapId], 'Map')
  const found = map.atlas && zonesLayerOf(map.atlas.layers)
  if (found) return { layerId: found.id, patches: [] }
  const layerId = ctx.newId()
  const layers = [
    ...(map.atlas?.layers ?? []),
    { id: layerId, name: ZONES_LAYER, role: 'zones' as const },
  ]
  return { layerId, patches: updateAtlas(doc, mapId, { layers }, ctx) }
}

export function createAtlas(
  doc: SpaceDoc,
  input: { title: string; look: AtlasLook; storyId?: ID | null; placeId?: ID | null },
  ctx: OpContext,
): { map: MindMap; patches: Patch[] } {
  const made = createMap(doc, { title: input.title, style: 'atlas' }, ctx)
  const map: MindMap = {
    ...made.map,
    atlas: newAtlasSettings(input.look, ctx.newId),
    ...(input.storyId ? { storyId: input.storyId } : {}),
    ...(input.placeId ? { placeId: input.placeId } : {}),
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
  // New ids up front, so a copied road stays attached to the copied towns.
  const ids2 = new Map(source.map((m) => [m.id, ctx.newId()]))
  const copies: NewItem[] = source.map((m) => {
    const { id: _id, createdAt: _c, updatedAt: _u, spaceId: _s, mapId: _m, z: _z, ...rest } = m
    const groupId = m.groupId
      ? (groups.get(m.groupId) ?? groups.set(m.groupId, ctx.newId()).get(m.groupId)!)
      : null
    return {
      ...rest,
      id: ids2.get(m.id)!,
      groupId,
      x: m.x + offset,
      y: m.y + offset,
      ...(m.points ? { points: m.points.map(([x, y]) => [x + offset, y + offset]) } : {}),
      ...(m.ends
        ? {
            ends: m.ends.map((e) => (e && ids2.get(e)) || null) as [ID | null, ID | null],
          }
        : {}),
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

/** Room for an icon's or entry's name under it (about two words), so new things leave it clear. */
function withName(b: { x1: number; y1: number; x2: number; y2: number }, h: number) {
  const cx = (b.x1 + b.x2) / 2
  const half = Math.max((b.x2 - b.x1) / 2, NAME_HALF_WIDTH)
  return { x1: cx - half, y1: b.y1, x2: cx + half, y2: b.y2 + Math.max(16, h * 0.4) }
}
const NAME_HALF_WIDTH = 48
const named = (m: { kind?: MapItem['kind'] }) => m.kind === 'icon' || m.kind === 'entry'

/**
 * A free spot for a new object near `x, y`: the centre if it's clear, else the
 * nearest clear place on a widening spiral around it — so things added one
 * after another don't pile up on each other. Icons and entries keep room for
 * the name under them, theirs and the new one's (audit M8), so names don't
 * land on their neighbours.
 */
export function freeSpot(
  items: readonly (Pick<MapItem, 'x' | 'y' | 'w' | 'h' | 'points'> & {
    kind?: MapItem['kind']
  })[],
  x: number,
  y: number,
  w: number,
  h: number,
  /** Only places inside this box count (the part of the map in view). */
  within?: { x1: number; y1: number; x2: number; y2: number },
  /** The new object shows a name under it (an icon or an entry). */
  hasName = false,
): [number, number] {
  const boxes = items.map((m) => {
    const b = itemBounds(m)
    return named(m) ? withName(b, m.h) : b
  })
  const own = (cx: number, cy: number) => {
    const b = { x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 }
    return hasName ? withName(b, h) : b
  }
  const inside = (cx: number, cy: number) => {
    if (!within) return true
    const b = own(cx, cy)
    return b.x1 >= within.x1 && b.x2 <= within.x2 && b.y1 >= within.y1 && b.y2 <= within.y2
  }
  const clear = (cx: number, cy: number) => {
    const o = own(cx, cy)
    return !boxes.some(
      (b) => b.x1 < o.x2 + 8 && b.x2 > o.x1 - 8 && b.y1 < o.y2 + 8 && b.y2 > o.y1 - 8,
    )
  }
  if (clear(x, y)) return [x, y]
  const step = Math.max(w, h, hasName ? NAME_HALF_WIDTH : 0) * 1.25
  for (let ring = 1; ring < 12; ring++) {
    const n = ring * 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const cx = x + Math.cos(a) * step * ring
      const cy = y + Math.sin(a) * step * ring
      if (clear(cx, cy) && inside(cx, cy)) return [Math.round(cx), Math.round(cy)]
    }
  }
  return [x, y]
}

/** About how wide a text label of height `h` needs to be to fit its words. */
export function textWidth(label: string, h: number): number {
  return Math.round(Math.max(h * 1.5, (label || 'Label').length * h * 0.45 + h * 0.6))
}

/* ---------- Lines and areas ---------- */

type Pt = [number, number]

/** The centre and size of a line or area, kept beside its points (for fitting and selecting). */
export function withBox(points: Pt[]): Pick<MapItem, 'points' | 'x' | 'y' | 'w' | 'h'> {
  const b = itemBounds({ x: 0, y: 0, w: 0, h: 0, points })
  return {
    points,
    x: (b.x1 + b.x2) / 2,
    y: (b.y1 + b.y2) / 2,
    w: Math.max(1, b.x2 - b.x1),
    h: Math.max(1, b.y2 - b.y1),
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10

/**
 * SVG path data through the points — straight segments, or a smooth curve
 * that passes through every point (Catmull-Rom). `closed` joins the end to the start.
 */
export function pathD(points: readonly Pt[], smooth = false, closed = false): string {
  const n = points.length
  if (n === 0) return ''
  const P = (i: number) =>
    closed ? points[((i % n) + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!
  let d = `M ${r1(points[0]![0])} ${r1(points[0]![1])}`
  if (!smooth || n < 3) {
    for (let i = 1; i < n; i++) d += ` L ${r1(points[i]![0])} ${r1(points[i]![1])}`
    return closed ? d + ' Z' : d
  }
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1)
    const p1 = P(i)
    const p2 = P(i + 1)
    const p3 = P(i + 2)
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C ${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`
  }
  return closed ? d + ' Z' : d
}

/** Fewer points along a freehand stroke, keeping its shape (Ramer–Douglas–Peucker). */
export function simplify(points: readonly Pt[], tolerance: number): Pt[] {
  if (points.length < 3) return [...points]
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = keep[points.length - 1] = true
  const stack: Array<[number, number]> = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = points[a]!
    const [bx, by] = points[b]!
    const len = Math.hypot(bx - ax, by - ay) || 1
    let far = -1
    let farD = tolerance
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i]!
      const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len
      if (d > farD) {
        farD = d
        far = i
      }
    }
    if (far > 0) {
      keep[far] = true
      stack.push([a, far], [far, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

/**
 * Lines whose ends are attached to objects that moved follow them: the
 * changes that move those ends too. Lines that are moving themselves are left alone.
 */
export function followEnds(
  items: readonly MapItem[],
  moved: ReadonlyMap<ID, Pt>,
): Map<ID, Partial<MapItem>> {
  const out = new Map<ID, Partial<MapItem>>()
  for (const m of items) {
    if (!m.ends || !m.points || m.points.length < 2 || moved.has(m.id)) continue
    const [a, b] = m.ends
    const da = a ? moved.get(a) : undefined
    const db = b ? moved.get(b) : undefined
    if (!da && !db) continue
    const pts = m.points.map((p) => [...p] as Pt)
    const last = pts.length - 1
    if (da) pts[0] = [pts[0]![0] + da[0], pts[0]![1] + da[1]]
    if (db) pts[last] = [pts[last]![0] + db[0], pts[last]![1] + db[1]]
    out.set(m.id, withBox(pts))
  }
  return out
}

/** The order things are drawn in: layer by layer (bottom first), then stacking order. */
export function drawOrder(items: readonly MapItem[], layerIds: readonly ID[]): MapItem[] {
  const at = new Map(layerIds.map((id, i) => [id, i]))
  return [...items].sort((a, b) => (at.get(a.layerId) ?? 0) - (at.get(b.layerId) ?? 0) || a.z - b.z)
}

/* ---------- Entries on the map ---------- */

/** The default layer an entry of this kind goes on (layers are renamable; the first is the fallback). */
export function layerNameForType(type: { presetKey?: string; name: string } | undefined): string {
  const k = `${type?.presetKey ?? ''} ${type?.name ?? ''}`.toLowerCase()
  if (/character|person|people|group|faction|family|organi[sz]ation/.test(k)) return 'Characters'
  if (/event|scene|battle/.test(k)) return 'Events'
  if (/location|place|region|city|town|building|realm/.test(k)) return 'Places'
  return 'Notes'
}

/**
 * The order the keyboard steps through a map's objects (M4, D92): as you'd read it, in rows
 * from the top, each row left to right. Objects within `row` map units of height share a row.
 */
export function readingOrder<T extends Pick<MapItem, 'id' | 'x' | 'y'>>(
  items: readonly T[],
  row = 40,
): T[] {
  return [...items].sort(
    (a, b) => Math.floor(a.y / row) - Math.floor(b.y / row) || a.x - b.x || (a.id < b.id ? -1 : 1),
  )
}

/** What an object is called on the map: its own name, or else the entry it's linked to. */
export function itemName(doc: SpaceDoc, m: MapItem): string {
  if (m.label) return m.label
  const e = m.entityId ? doc.entities[m.entityId] : undefined
  return e && isLive(e) ? e.title : ''
}

/* ---------- Layers (D64) ---------- */

function layersOf(doc: SpaceDoc, mapId: ID) {
  const map = must(doc.maps[mapId], 'Map')
  if (!map.atlas) throw new OpError('Not a drawn map')
  return map.atlas.layers
}

/** A new layer on top of the others. */
export function addLayer(
  doc: SpaceDoc,
  mapId: ID,
  name: string,
  ctx: OpContext,
): { layerId: ID; patches: Patch[] } {
  const layerId = ctx.newId()
  const layers = [...layersOf(doc, mapId), { id: layerId, name }]
  return { layerId, patches: updateAtlas(doc, mapId, { layers }, ctx) }
}

/** Rename, show/hide or lock/unlock a layer. */
export function updateLayer(
  doc: SpaceDoc,
  mapId: ID,
  layerId: ID,
  changes: Partial<Pick<AtlasSettings['layers'][number], 'name' | 'hidden' | 'locked'>>,
  ctx: OpContext,
): Patch[] {
  const layers = layersOf(doc, mapId).map((l) => (l.id === layerId ? { ...l, ...changes } : l))
  return updateAtlas(doc, mapId, { layers }, ctx)
}

/** Move a layer up (drawn later, on top) or down (drawn earlier, underneath). */
export function moveLayer(
  doc: SpaceDoc,
  mapId: ID,
  layerId: ID,
  dir: 'up' | 'down',
  ctx: OpContext,
): Patch[] {
  const layers = [...layersOf(doc, mapId)]
  const i = layers.findIndex((l) => l.id === layerId)
  const j = dir === 'up' ? i + 1 : i - 1
  if (i < 0 || j < 0 || j >= layers.length) return []
  ;[layers[i], layers[j]] = [layers[j]!, layers[i]!]
  return updateAtlas(doc, mapId, { layers }, ctx)
}

/**
 * Remove a layer. Its objects aren't lost: they move to the layer beneath it
 * (or above, for the bottom one). The last layer can't be removed.
 */
export function removeLayer(doc: SpaceDoc, mapId: ID, layerId: ID, ctx: OpContext): Patch[] {
  const layers = layersOf(doc, mapId)
  const i = layers.findIndex((l) => l.id === layerId)
  if (i < 0) return []
  if (layers.length === 1) throw new OpError('A map needs at least one layer')
  const into = layers[i > 0 ? i - 1 : 1]!.id
  const moves = itemsOf(doc, mapId)
    .filter((m) => m.layerId === layerId)
    .map((m) => [m.id, { layerId: into }] as const)
  return [
    ...updateItems(doc, new Map(moves), ctx),
    ...updateAtlas(doc, mapId, { layers: layers.filter((l) => l.id !== layerId) }, ctx),
  ]
}

/* ---------- Groups (D64) ---------- */

/** Group objects so they select and move as one (a group inside them is absorbed). */
export function groupItems(
  doc: SpaceDoc,
  ids: readonly ID[],
  ctx: OpContext,
): { groupId: ID; patches: Patch[] } {
  if (ids.length < 2) throw new OpError('Choose at least two objects to group')
  const groupId = ctx.newId()
  return { groupId, patches: updateItems(doc, new Map(ids.map((id) => [id, { groupId }])), ctx) }
}

export function ungroupItems(doc: SpaceDoc, ids: readonly ID[], ctx: OpContext): Patch[] {
  const grouped = ids.filter((id) => doc.mapItems[id]?.groupId)
  return updateItems(doc, new Map(grouped.map((id) => [id, { groupId: null }])), ctx)
}

/* ---------- Maps inside maps (D65) ---------- */

const liveAtlas = (doc: SpaceDoc, id: ID | null | undefined) => {
  const m = id ? doc.maps[id] : undefined
  return m && isLive(m) && m.atlas ? m : undefined
}

/** The map an object opens into, if it still exists. */
export function linkedMapOf(doc: SpaceDoc, m: Pick<MapItem, 'linkMapId'>): MindMap | undefined {
  return liveAtlas(doc, m.linkMapId)
}

/** Objects on other drawn maps that open into this one (a town on the region map). */
export function parentsOf(doc: SpaceDoc, mapId: ID): Array<{ map: MindMap; item: MapItem }> {
  return Object.values(doc.mapItems)
    .filter((m) => m.linkMapId === mapId && isLive(m) && m.mapId !== mapId)
    .flatMap((item) => {
      const map = liveAtlas(doc, item.mapId)
      return map ? [{ map, item }] : []
    })
}

/**
 * Maps grouped by the map they open from (audit M6): the top-level maps, and
 * each map's inner maps. A loop of maps opening each other has no top, so its
 * maps stand at the top level.
 */
export function mapFamilies(doc: SpaceDoc, maps: readonly MindMap[]) {
  const ids = new Set(maps.map((m) => m.id))
  const parent = new Map<ID, ID>()
  for (const m of maps) {
    const up = parentsOf(doc, m.id).find((p) => ids.has(p.map.id))?.map.id
    if (up) parent.set(m.id, up)
  }
  const reachesTop = (id: ID) => {
    const seen = new Set<ID>()
    let at = id
    while (parent.has(at)) {
      if (seen.has(at)) return false
      seen.add(at)
      at = parent.get(at)!
    }
    return true
  }
  const roots: MindMap[] = []
  const children = new Map<ID, MindMap[]>()
  for (const m of maps) {
    const up = parent.get(m.id)
    if (up && reachesTop(m.id)) children.set(up, [...(children.get(up) ?? []), m])
    else roots.push(m)
  }
  return { roots, children, parent }
}

/** The way back up: outermost map first, ending just above this one. Stops at loops. */
export function mapTrail(doc: SpaceDoc, mapId: ID, max = 6): MindMap[] {
  const trail: MindMap[] = []
  const seen = new Set([mapId])
  let at = mapId
  for (let i = 0; i < max; i++) {
    const up = parentsOf(doc, at)[0]?.map
    if (!up || seen.has(up.id)) break
    trail.unshift(up)
    seen.add(up.id)
    at = up.id
  }
  return trail
}

/** One step closer in: a world map's places are regions, a region's are towns, a town's buildings have floor plans. */
export function closerLook(look: AtlasLook, item?: Pick<MapItem, 'kind' | 'asset'>): AtlasLook {
  if (look === 'world') return 'region'
  if (look === 'region') return 'town'
  if (look === 'town') return 'floorplan'
  if (look === 'floorplan') return 'floorplan'
  return item?.kind === 'icon' &&
    item.asset &&
    /house|inn|tower|castle|temple|shop|hall/.test(item.asset)
    ? 'floorplan'
    : look
}

/** A new drawn map for an object (named after it), which the object then opens into. */
export function createMapFor(
  doc: SpaceDoc,
  itemId: ID,
  input: { title: string; look: AtlasLook },
  ctx: OpContext,
): { map: MindMap; patches: Patch[] } {
  const item = must(doc.mapItems[itemId], 'Map object')
  const parent = must(doc.maps[item.mapId], 'Map')
  const made = createAtlas(
    doc,
    { title: input.title, look: input.look, storyId: parent.storyId ?? null },
    ctx,
  )
  return {
    map: made.map,
    patches: [
      ...made.patches,
      ...updateItems(doc, new Map([[itemId, { linkMapId: made.map.id }]]), ctx),
    ],
  }
}

/**
 * Drawn maps of an entry itself: the maps that say they're of this place
 * (L9), and maps opened from an object that stands for it.
 */
export function ownMapsOf(doc: SpaceDoc, entityId: ID): MindMap[] {
  const ids = new Set<ID | null | undefined>(
    Object.values(doc.maps)
      .filter((m) => m.placeId === entityId)
      .map((m) => m.id),
  )
  for (const m of Object.values(doc.mapItems))
    if (m.entityId === entityId && isLive(m) && liveAtlas(doc, m.mapId)) ids.add(m.linkMapId)
  return [...ids].flatMap((id) => {
    const m = liveAtlas(doc, id)
    return m ? [m] : []
  })
}

/** The place a drawn map is of (L9), if it's still there. */
export function placeOf(doc: SpaceDoc, map: MindMap): Entity | undefined {
  const e = map.placeId ? doc.entities[map.placeId] : undefined
  return e && isLive(e) ? e : undefined
}

/** Say which place a drawn map is of (or none). One map can be of one place. */
export function setMapPlace(doc: SpaceDoc, mapId: ID, placeId: ID | null, ctx: OpContext): Patch[] {
  const before = must(doc.maps[mapId], 'Map')
  if (!before.atlas) throw new OpError('Not a drawn map')
  if ((before.placeId ?? null) === placeId) return []
  return [{ table: 'maps', id: mapId, before, after: { ...before, placeId, updatedAt: ctx.now() } }]
}
