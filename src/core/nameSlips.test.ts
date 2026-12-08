import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import type { RichContent } from './model/types'
import { editDistance, nameSlips } from './nameSlips'
import { createEntity, updateEntity } from './ops'
import { fromProse } from './richText'
import { testSpace, typeByKey } from './testing'

function world() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const add = (key: string, title: string) => {
    const r = createEntity(doc, { typeId: typeByKey(doc, key).id, title }, t.ctx)
    doc = applyPatches(doc, r.patches)
    return r.entity
  }
  const tamsin = add('character', 'Tamsin Reyes')
  const wren = add('character', 'Wren Calloway')
  add('character', 'Bram Hollow')
  add('location', 'Gullhaven')
  add('organization', 'The Harbour Council')
  return { doc: () => doc, tamsin, wren }
}

const writing = (...texts: string[]) =>
  texts.map((t, i) => ({ id: `s${i + 1}`, content: fromProse(t) as RichContent }))

describe('name slips (D118)', () => {
  it('counts a swapped pair of letters as one edit', () => {
    expect(editDistance('Tamsin', 'Tamzin')).toBe(1)
    expect(editDistance('Wren', 'Wern')).toBe(1)
    expect(editDistance('Calloway', 'Callaway')).toBe(1)
    expect(editDistance('Gullhaven', 'Gulhavn')).toBe(2)
    expect(editDistance('Bram', 'Wren', 1)).toBe(2)
  })

  it('finds a name spelled another way, with how often and where', () => {
    const w = world()
    const slips = nameSlips(
      w.doc(),
      writing(
        'Tamsin rowed out. Later Tamzin laughed, and Wren watched.',
        'The boat reached Gulhaven by noon. Tamzin’s oar slipped.',
        'Wren Callaway kept the lamps. Then Wern sighed.',
      ),
    )
    expect(slips.map((s) => [s.slip, s.name, s.count])).toEqual([
      ['Tamzin', 'Tamsin', 2],
      ['Callaway', 'Calloway', 1],
      ['Gulhaven', 'Gullhaven', 1],
      ['Wern', 'Wren', 1],
    ])
    expect(slips[0]).toMatchObject({ entityId: w.tamsin.id, where: ['s1', 's2'] })
    expect(slips[1]!.entityId).toBe(w.wren.id)
  })

  it('leaves ordinary words, plurals, months and other names alone', () => {
    const w = world()
    const slips = nameSlips(
      w.doc(),
      writing(
        // "Harbor" is also written in lower case, so it's a word, not a slip.
        'Harbor lights burned. The harbor was quiet.',
        // Plurals and possessives of a name aren't slips.
        'The two Wrens. Bram’s coat. Brams everywhere.',
        // A short word only at the start of a sentence could be any word.
        'Brag about it. Then nothing.',
        'March came, and Mary with it.',
      ),
    )
    expect(slips).toEqual([])
  })

  it('a name already known in another spelling (an alias) is not a slip', () => {
    const t = testSpace('story')
    const r = createEntity(
      t.doc,
      { typeId: typeByKey(t.doc, 'character').id, title: 'Tamsin Reyes' },
      t.ctx,
    )
    let doc = applyPatches(t.doc, r.patches)
    doc = applyPatches(doc, updateEntity(doc, r.entity.id, { aliases: ['Tamzin'] }, t.ctx))
    expect(nameSlips(doc, writing('And Tamzin laughed.'))).toEqual([])
  })
})
