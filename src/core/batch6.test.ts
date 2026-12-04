/** Audit batch 6 (D80): places and drawn maps, pictures you already have. */
import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { createAtlas, ownMapsOf, placeOf, setMapPlace } from './atlas'
import { exportSpace, importFile } from './exchange'
import { sequentialIds } from './ids'
import type { PlanNode } from './model/types'
import { createEntity, trashEntity, updateEntity } from './ops'
import type { Patch } from './patch'
import { entryPictures, scenePictureIdeas, storyPictureIdeas } from './pictures'
import { testSpace, typeByKey } from './testing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const make = (key: string, title: string, imageIds: string[] = []) => {
    const { entity } = apply(createEntity(doc, { typeId: typeByKey(doc, key).id, title }, t.ctx))
    if (imageIds.length) apply(updateEntity(doc, entity.id, { imageIds }, t.ctx))
    return entity
  }
  return { ...t, doc: () => doc, apply, make }
}

describe('a place and its drawn maps (L9)', () => {
  it('draws a map of a place, links an existing one, and unlinks it', () => {
    const s = setup()
    const town = s.make('location', 'Wrenfield')
    const { map } = s.apply(
      createAtlas(s.doc(), { title: 'Wrenfield', look: 'town', placeId: town.id }, s.ctx),
    )
    const { map: old } = s.apply(
      createAtlas(s.doc(), { title: 'Old sketch', look: 'minimal' }, s.ctx),
    )
    expect(ownMapsOf(s.doc(), town.id).map((m) => m.id)).toEqual([map.id])
    s.apply(setMapPlace(s.doc(), old.id, town.id, s.ctx))
    expect(
      ownMapsOf(s.doc(), town.id)
        .map((m) => m.id)
        .sort(),
    ).toEqual([map.id, old.id].sort())
    expect(placeOf(s.doc(), s.doc().maps[old.id]!)!.id).toBe(town.id)
    expect(setMapPlace(s.doc(), old.id, town.id, s.ctx)).toEqual([])
    s.apply(setMapPlace(s.doc(), old.id, null, s.ctx))
    expect(ownMapsOf(s.doc(), town.id).map((m) => m.id)).toEqual([map.id])
  })

  it('forgets a place in the trash, and keeps the link through export and import', () => {
    const s = setup()
    const town = s.make('location', 'Wrenfield')
    const { map } = s.apply(
      createAtlas(s.doc(), { title: 'Town plan', look: 'town', placeId: town.id }, s.ctx),
    )
    const [copy] = importFile(exportSpace(s.doc(), []), sequentialIds('n'))
    const newMap = copy!.maps.find((m) => m.title === 'Town plan')!
    const newTown = copy!.entities.find((e) => e.title === 'Wrenfield')!
    expect(newMap.placeId).toBe(newTown.id)
    s.apply(trashEntity(s.doc(), town.id, s.ctx))
    expect(placeOf(s.doc(), s.doc().maps[map.id]!)).toBeUndefined()
  })
})

describe('pictures you already have (L11)', () => {
  it('offers the pictures of who and what is in a scene, place and point of view first', () => {
    const s = setup()
    const nell = s.make('character', 'Nell', ['img-nell', 'img-nell2'])
    const orchard = s.make('location', 'Orchard', ['img-orchard'])
    const scene: PlanNode = {
      id: 's1',
      text: 'At dusk',
      kind: 'scene',
      children: [],
      povId: nell.id,
      placeId: orchard.id,
      imageIds: ['img-nell2'],
    }
    expect(scenePictureIdeas(s.doc(), scene).map((i) => i.imageId)).toEqual([
      'img-orchard',
      'img-nell',
    ])
  })

  it('offers the story’s most-seen people and places first, leaving out what’s on the board', () => {
    const s = setup()
    const nell = s.make('character', 'Nell', ['img-nell'])
    const jonah = s.make('character', 'Jonah', ['img-jonah'])
    const sc = (id: string, cast: string[]): PlanNode => ({
      id,
      text: id,
      kind: 'scene',
      children: [],
      cast,
    })
    const plan = { outline: { nodes: [sc('a', [jonah.id]), sc('b', [nell.id, jonah.id])] } }
    expect(storyPictureIdeas(s.doc(), plan, []).map((i) => i.entity.title)).toEqual([
      'Jonah',
      'Nell',
    ])
    expect(storyPictureIdeas(s.doc(), plan, ['img-jonah']).map((i) => i.imageId)).toEqual([
      'img-nell',
    ])
  })

  it('skips entries in the trash and stops at the limit', () => {
    const s = setup()
    const a = s.make('character', 'A', ['1', '2', '3'])
    const b = s.make('character', 'B', ['4'])
    s.apply(trashEntity(s.doc(), b.id, s.ctx))
    expect(entryPictures(s.doc(), [b.id, a.id], [], 2).map((i) => i.imageId)).toEqual(['1', '2'])
  })
})
