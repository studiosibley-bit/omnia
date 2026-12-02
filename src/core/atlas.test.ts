import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import {
  addItems,
  boundsOf,
  createAtlas,
  DEFAULT_LAYERS,
  duplicateItems,
  itemsOf,
  removeItems,
  restack,
  updateItems,
  withGroups,
} from './atlas'
import { exportSpace, importFile } from './exchange'
import { sequentialIds } from './ids'
import { duplicateMap, purgeMap } from './maps'
import type { Patch } from './patch'
import { testSpace } from './testing'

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
    expect(s.map.atlas!.layers.map((l) => l.name)).toEqual(DEFAULT_LAYERS)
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
