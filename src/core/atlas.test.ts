import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import {
  addLayer,
  groupItems,
  moveLayer,
  removeLayer,
  ungroupItems,
  updateLayer,
  addItems,
  boundsOf,
  createAtlas,
  DEFAULT_LAYERS,
  drawOrder,
  duplicateItems,
  followEnds,
  itemName,
  layerNameForType,
  itemsOf,
  pathD,
  removeItems,
  restack,
  simplify,
  updateAtlas,
  updateItems,
  withBox,
  readingOrder,
  withGroups,
} from './atlas'
import { exportSpace, importFile } from './exchange'
import { sequentialIds } from './ids'
import { duplicateMap, mapsWithEntity, purgeMap } from './maps'
import { createEntity, trashEntity } from './ops'
import type { Patch } from './patch'
import { testSpace, typeByKey } from './testing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const { map } = apply(createAtlas(doc, { title: 'Saltmere', look: 'town' }, t.ctx))
  const layer = map.atlas!.layers[2]!.id
  const icon = (x: number, extra = {}) => ({
    kind: 'icon' as const,
    asset: 'house',
    layerId: layer,
    x,
    y: 0,
    w: 40,
    h: 40,
    rotation: 0,
    ...extra,
  })
  return { ...t, doc: () => doc, apply, map, icon }
}

describe('drawn maps (D61)', () => {
  it('starts with the usual layers and its chosen look', () => {
    const s = setup()
    expect(s.map.style).toBe('atlas')
    expect(s.map.atlas!.look).toBe('town')
    // …with districts and zones on their own layer on top (D64).
    expect(s.map.atlas!.layers.map((l) => l.name)).toEqual([...DEFAULT_LAYERS, 'Zones'])
    expect(s.map.atlas!.layers.at(-1)!.role).toBe('zones')
  })

  it('adds objects on top, moves several as one change, and removes them', () => {
    const s = setup()
    const { items } = s.apply(addItems(s.doc(), s.map.id, [s.icon(0), s.icon(100)], s.ctx))
    expect(itemsOf(s.doc(), s.map.id).map((m) => m.z)).toEqual([1, 2])
    const patches = s.apply(
      updateItems(s.doc(), new Map(items.map((m) => [m.id, { x: m.x + 10 }])), s.ctx),
    )
    expect(patches).toHaveLength(2)
    expect(itemsOf(s.doc(), s.map.id).map((m) => m.x)).toEqual([10, 110])
    s.apply(restack(s.doc(), [items[1]!.id], 'back', s.ctx))
    expect(itemsOf(s.doc(), s.map.id)[0]!.id).toBe(items[1]!.id)
    s.apply(removeItems(s.doc(), [items[0]!.id], s.ctx))
    expect(itemsOf(s.doc(), s.map.id)).toHaveLength(1)
    expect(boundsOf(itemsOf(s.doc(), s.map.id))).toEqual({ x1: 90, y1: -20, x2: 130, y2: 20 })
  })

  it('duplicates with an offset and keeps groups together, in the copy too', () => {
    const s = setup()
    const { items } = s.apply(
      addItems(
        s.doc(),
        s.map.id,
        [s.icon(0, { groupId: 'g1' }), s.icon(50, { groupId: 'g1' }), s.icon(200)],
        s.ctx,
      ),
    )
    expect([...withGroups(itemsOf(s.doc(), s.map.id), new Set([items[0]!.id]))].sort()).toEqual(
      [items[0]!.id, items[1]!.id].sort(),
    )
    const copy = s.apply(duplicateItems(s.doc(), [items[0]!.id, items[1]!.id], s.ctx))
    expect(copy.items.map((m) => m.x)).toEqual([24, 74])
    expect(copy.items[0]!.groupId).toBe(copy.items[1]!.groupId)
    expect(copy.items[0]!.groupId).not.toBe('g1')
  })

  it('travels with duplicates, purges and exports of the map', () => {
    const s = setup()
    s.apply(addItems(s.doc(), s.map.id, [s.icon(0), s.icon(1)], s.ctx))
    const dup = s.apply(duplicateMap(s.doc(), s.map.id, s.ctx))
    expect(itemsOf(s.doc(), dup.map.id)).toHaveLength(2)
    const [copy] = importFile(exportSpace(s.doc(), []), sequentialIds('n'))
    expect(copy!.mapItems).toHaveLength(4)
    const newMap = copy!.maps.find((m) => m.title === 'Saltmere')!
    expect(copy!.mapItems.filter((m) => m.mapId === newMap.id)).toHaveLength(2)
    s.apply(purgeMap(s.doc(), s.map.id))
    expect(Object.values(s.doc().mapItems).filter((m) => m.mapId === s.map.id)).toHaveLength(0)
  })
})

describe('lines and areas on drawn maps (D62)', () => {
  const line = (layerId: string, points: Array<[number, number]>, extra = {}) => ({
    kind: 'path' as const,
    asset: 'line:road',
    layerId,
    rotation: 0,
    ...withBox(points),
    ...extra,
  })

  it('draws straight or smooth paths through every point, closed for areas', () => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [10, 0],
      [10, 10],
    ]
    expect(pathD(pts)).toBe('M 0 0 L 10 0 L 10 10')
    expect(pathD(pts, false, true)).toBe('M 0 0 L 10 0 L 10 10 Z')
    const smooth = pathD(pts, true)
    expect(smooth.match(/C/g)).toHaveLength(2)
    expect(smooth.endsWith('10 10')).toBe(true)
  })

  it('keeps the box of a line beside its points', () => {
    expect(
      withBox([
        [0, 0],
        [40, 20],
      ]),
    ).toMatchObject({ x: 20, y: 10, w: 40, h: 20 })
  })

  it('thins a freehand stroke but keeps its corners', () => {
    const wobbly: Array<[number, number]> = []
    for (let x = 0; x <= 100; x += 2) wobbly.push([x, x % 4 === 0 ? 0.3 : -0.3])
    for (let y = 2; y <= 100; y += 2) wobbly.push([100, y])
    const out = simplify(wobbly, 1)
    expect(out).toEqual([
      [0, 0.3],
      [100, 0.3],
      [100, 100],
    ])
  })

  it('moves the ends of a road with the towns it joins, in one change', () => {
    const s = setup()
    const { items } = s.apply(addItems(s.doc(), s.map.id, [s.icon(0), s.icon(200)], s.ctx))
    const [a, b] = items
    const { items: roads } = s.apply(
      addItems(
        s.doc(),
        s.map.id,
        [
          line(
            s.map.atlas!.layers[1]!.id,
            [
              [0, 0],
              [100, 50],
              [200, 0],
            ],
            { ends: [a!.id, b!.id] },
          ),
        ],
        s.ctx,
      ),
    )
    const follow = followEnds(itemsOf(s.doc(), s.map.id), new Map([[b!.id, [0, 100]]]))
    expect(follow.get(roads[0]!.id)!.points).toEqual([
      [0, 0],
      [100, 50],
      [200, 100],
    ])
    // A road that is moving itself isn't pulled about.
    expect(
      followEnds(
        itemsOf(s.doc(), s.map.id),
        new Map([
          [b!.id, [0, 100]],
          [roads[0]!.id, [5, 5]],
        ]),
      ).size,
    ).toBe(0)
  })

  it('copies keep their roads joined to the copied towns', () => {
    const s = setup()
    const { items } = s.apply(addItems(s.doc(), s.map.id, [s.icon(0), s.icon(200)], s.ctx))
    const { items: roads } = s.apply(
      addItems(
        s.doc(),
        s.map.id,
        [
          line(
            s.map.atlas!.layers[1]!.id,
            [
              [0, 0],
              [200, 0],
            ],
            { ends: [items[0]!.id, items[1]!.id] },
          ),
        ],
        s.ctx,
      ),
    )
    // Copy the road and one town: the copied road holds on to the copied town only.
    const { items: copies } = s.apply(duplicateItems(s.doc(), [items[0]!.id, roads[0]!.id], s.ctx))
    const road2 = copies.find((m) => m.kind === 'path')!
    const town2 = copies.find((m) => m.kind === 'icon')!
    expect(road2.ends).toEqual([town2.id, null])
    expect(road2.points).toEqual([
      [24, 24],
      [224, 24],
    ])
  })

  it('draws layer by layer, so a lake sits under the houses', () => {
    const s = setup()
    const [geo, , buildings] = s.map.atlas!.layers
    const { items } = s.apply(
      addItems(
        s.doc(),
        s.map.id,
        [
          s.icon(0, { layerId: buildings!.id }),
          line(
            geo!.id,
            [
              [0, 0],
              [10, 0],
              [5, 9],
            ],
            { kind: 'area' },
          ),
        ],
        s.ctx,
      ),
    )
    const order = drawOrder(
      itemsOf(s.doc(), s.map.id),
      s.map.atlas!.layers.map((l) => l.id),
    )
    expect(order.map((m) => m.id)).toEqual([items[1]!.id, items[0]!.id])
  })
})

describe('entries on drawn maps (D63)', () => {
  it('puts each kind of entry on a fitting layer', () => {
    expect(layerNameForType({ presetKey: 'character', name: 'Character' })).toBe('Characters')
    expect(layerNameForType({ presetKey: 'organization', name: 'Group' })).toBe('Characters')
    expect(layerNameForType({ presetKey: 'location', name: 'Location' })).toBe('Places')
    expect(layerNameForType({ presetKey: 'event', name: 'Event' })).toBe('Events')
    expect(layerNameForType({ name: 'Spell' })).toBe('Notes')
  })

  it('shows an entry by reference: renamed with it, listed on its page, gone when deleted', () => {
    const s = setup()
    const { entity } = s.apply(
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'character').id, title: 'Maren' }, s.ctx),
    )
    const { entity: castle } = s.apply(
      createEntity(
        s.doc(),
        { typeId: typeByKey(s.doc(), 'location').id, title: 'Isendore' },
        s.ctx,
      ),
    )
    const layer = s.map.atlas!.layers[4]!.id
    const { items } = s.apply(
      addItems(
        s.doc(),
        s.map.id,
        [
          {
            kind: 'entry',
            entityId: entity.id,
            layerId: layer,
            x: 0,
            y: 0,
            w: 44,
            h: 44,
            rotation: 0,
          },
          // A castle icon that stands for a place, with no name of its own…
          s.icon(100, { entityId: castle.id }),
        ],
        s.ctx,
      ),
    )
    // …is called by the place's name.
    expect(itemName(s.doc(), items[1]!)).toBe('Isendore')
    expect(mapsWithEntity(s.doc(), entity.id).map((m) => m.id)).toEqual([s.map.id])
    expect(mapsWithEntity(s.doc(), castle.id).map((m) => m.id)).toEqual([s.map.id])
    s.apply(trashEntity(s.doc(), castle.id, s.ctx))
    expect(itemName(s.doc(), items[1]!)).toBe('')
  })

  it('counts related entries as being on the map', () => {
    const s = setup()
    const { entity } = s.apply(
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'event').id, title: 'The flood' }, s.ctx),
    )
    s.apply(addItems(s.doc(), s.map.id, [s.icon(0, { related: [entity.id] })], s.ctx))
    expect(mapsWithEntity(s.doc(), entity.id)).toHaveLength(1)
  })
})

describe('placing new objects (D63)', () => {
  it('finds a clear spot that is still in view', async () => {
    const { freeSpot } = await import('./atlas')
    const taken = [{ x: 0, y: 0, w: 40, h: 40 }]
    const [x, y] = freeSpot(taken, 0, 0, 40, 40, { x1: -10, y1: -200, x2: 200, y2: 200 })
    expect(Math.abs(x) > 40 || Math.abs(y) > 40).toBe(true)
    expect(x - 20).toBeGreaterThanOrEqual(-10)
  })

  it('keeps clear of the names under icons and entries (M8)', async () => {
    const { freeSpot } = await import('./atlas')
    const house = { kind: 'icon' as const, x: 0, y: 0, w: 40, h: 40 }
    const [x, y] = freeSpot([house], 0, 0, 40, 40, undefined, true)
    // Not touching the house's name (under it, about 48px either side of its centre),
    // and its own name keeps clear of the house.
    const apart = Math.abs(x) >= 48 * 2 + 8 || y - 20 >= 20 + 16 + 8 || y + 20 + 16 <= -20 - 8
    expect(apart).toBe(true)
    // Plain shapes (no names) still pack as before.
    const [px] = freeSpot([{ x: 0, y: 0, w: 40, h: 40 }], 0, 0, 40, 40)
    expect(Math.abs(px)).toBeLessThan(96)
  })
})

describe('layers and groups (D64)', () => {
  it('adds, renames, hides, locks and reorders layers, each one undo step', () => {
    const s = setup()
    const { layerId } = s.apply(addLayer(s.doc(), s.map.id, 'Secrets', s.ctx))
    const names = () => s.doc().maps[s.map.id]!.atlas!.layers.map((l) => l.name)
    expect(names().at(-1)).toBe('Secrets')
    s.apply(
      updateLayer(
        s.doc(),
        s.map.id,
        layerId,
        { name: 'Hidden paths', hidden: true, locked: true },
        s.ctx,
      ),
    )
    expect(s.doc().maps[s.map.id]!.atlas!.layers.at(-1)).toMatchObject({
      name: 'Hidden paths',
      hidden: true,
      locked: true,
    })
    s.apply(moveLayer(s.doc(), s.map.id, layerId, 'down', s.ctx))
    expect(names().at(-2)).toBe('Hidden paths')
    // Already at the top: nothing to do.
    const top = s.doc().maps[s.map.id]!.atlas!.layers.at(-1)!.id
    expect(moveLayer(s.doc(), s.map.id, top, 'up', s.ctx)).toEqual([])
  })

  it('removing a layer keeps its objects, on the layer beneath', () => {
    const s = setup()
    const layers = s.map.atlas!.layers
    const { items } = s.apply(
      addItems(s.doc(), s.map.id, [s.icon(0, { layerId: layers[2]!.id })], s.ctx),
    )
    s.apply(removeLayer(s.doc(), s.map.id, layers[2]!.id, s.ctx))
    expect(s.doc().maps[s.map.id]!.atlas!.layers).toHaveLength(layers.length - 1)
    expect(s.doc().mapItems[items[0]!.id]!.layerId).toBe(layers[1]!.id)
    // The bottom layer's objects go up instead.
    const { items: low } = s.apply(
      addItems(s.doc(), s.map.id, [s.icon(0, { layerId: layers[0]!.id })], s.ctx),
    )
    s.apply(removeLayer(s.doc(), s.map.id, layers[0]!.id, s.ctx))
    expect(s.doc().mapItems[low[0]!.id]!.layerId).toBe(layers[1]!.id)
  })

  it('groups and ungroups objects', () => {
    const s = setup()
    const { items } = s.apply(
      addItems(s.doc(), s.map.id, [s.icon(0), s.icon(100), s.icon(200)], s.ctx),
    )
    const { groupId } = s.apply(groupItems(s.doc(), [items[0]!.id, items[1]!.id], s.ctx))
    expect(withGroups(itemsOf(s.doc(), s.map.id), new Set([items[0]!.id]))).toEqual(
      new Set([items[0]!.id, items[1]!.id]),
    )
    expect(s.doc().mapItems[items[1]!.id]!.groupId).toBe(groupId)
    s.apply(ungroupItems(s.doc(), [items[0]!.id, items[1]!.id, items[2]!.id], s.ctx))
    expect(itemsOf(s.doc(), s.map.id).every((m) => !m.groupId)).toBe(true)
    expect(() => groupItems(s.doc(), [items[0]!.id], s.ctx)).toThrow()
  })
})

describe('zones layer (D64)', () => {
  it('is found by its role even when renamed, and made on top when missing', async () => {
    const { ensureZonesLayer, updateLayer: rename, zonesLayerOf } = await import('./atlas')
    const s = setup()
    const zones = zonesLayerOf(s.map.atlas!.layers)!
    s.apply(rename(s.doc(), s.map.id, zones.id, { name: 'Districts' }, s.ctx))
    expect(ensureZonesLayer(s.doc(), s.map.id, s.ctx)).toEqual({ layerId: zones.id, patches: [] })
    // A map without one (made before zones had a layer) gets it on top.
    const layers = s.doc().maps[s.map.id]!.atlas!.layers.filter((l) => l.id !== zones.id)
    s.apply(updateAtlas(s.doc(), s.map.id, { layers }, s.ctx))
    const made = s.apply(ensureZonesLayer(s.doc(), s.map.id, s.ctx))
    expect(s.doc().maps[s.map.id]!.atlas!.layers.at(-1)).toMatchObject({
      id: made.layerId,
      role: 'zones',
    })
  })
})

describe('maps inside maps (D65)', () => {
  it('makes a map for an object, finds the way back, and lists it as the place’s own map', async () => {
    const { closerLook, createMapFor, linkedMapOf, mapTrail, ownMapsOf, parentsOf } =
      await import('./atlas')
    const s = setup()
    const { entity } = s.apply(
      createEntity(
        s.doc(),
        { typeId: typeByKey(s.doc(), 'location').id, title: 'Isendore' },
        s.ctx,
      ),
    )
    const { items } = s.apply(
      addItems(s.doc(), s.map.id, [s.icon(0, { asset: 'castle', entityId: entity.id })], s.ctx),
    )
    // The region map is a town plan here, so the castle's map is a floor plan.
    const look = closerLook(s.map.atlas!.look, items[0])
    expect(look).toBe('floorplan')
    const { map: inner } = s.apply(
      createMapFor(s.doc(), items[0]!.id, { title: 'Isendore', look }, s.ctx),
    )
    expect(linkedMapOf(s.doc(), s.doc().mapItems[items[0]!.id]!)!.id).toBe(inner.id)
    expect(parentsOf(s.doc(), inner.id).map((p) => p.map.id)).toEqual([s.map.id])
    expect(mapTrail(s.doc(), inner.id).map((m) => m.id)).toEqual([s.map.id])
    expect(ownMapsOf(s.doc(), entity.id).map((m) => m.id)).toEqual([inner.id])
    // A loop (the inner map opening the outer one) doesn't trap the trail.
    const { items: back } = s.apply(
      addItems(s.doc(), inner.id, [s.icon(0, { linkMapId: s.map.id })], s.ctx),
    )
    expect(back).toHaveLength(1)
    expect(mapTrail(s.doc(), inner.id).map((m) => m.id)).toEqual([s.map.id])
    expect(mapTrail(s.doc(), s.map.id).map((m) => m.id)).toEqual([inner.id])
  })

  it('steps one level closer: world → region → town → floor plan', async () => {
    const { closerLook } = await import('./atlas')
    expect(closerLook('world')).toBe('region')
    expect(closerLook('region')).toBe('town')
    expect(closerLook('town')).toBe('floorplan')
    expect(closerLook('illustrated', { kind: 'icon', asset: 'tree' })).toBe('illustrated')
  })
})

describe('stepping through a map with the keyboard (M4, D92)', () => {
  it('goes in reading order: rows from the top, each left to right', () => {
    const at = (id: string, x: number, y: number) => ({ id, x, y })
    const order = readingOrder([
      at('c', 300, 10),
      at('d', 50, 200),
      at('a', 20, 0),
      at('b', 120, 30),
    ]).map((m) => m.id)
    expect(order).toEqual(['a', 'b', 'c', 'd'])
  })
})
