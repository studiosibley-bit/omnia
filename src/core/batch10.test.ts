/** Audit batch 10 (D85): copies and names. */
import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { addLink, createEntity, duplicateEntity } from './ops'
import type { Patch } from './patch'
import { uniqueSpaceTitle } from './spaceNames'
import { testSpace, typeByKey } from './testing'

describe('space names (S7)', () => {
  it('keeps a free name, else adds (copy), (copy 2)…', () => {
    expect(uniqueSpaceTitle(['Wrenfield'], 'Glass')).toBe('Glass')
    expect(uniqueSpaceTitle(['Wrenfield'], 'wrenfield')).toBe('wrenfield (copy)')
    expect(uniqueSpaceTitle(['Wrenfield', 'Wrenfield (copy)'], 'Wrenfield')).toBe(
      'Wrenfield (copy 2)',
    )
    // A copy of a copy doesn't stack.
    expect(
      uniqueSpaceTitle(['Wrenfield', 'Wrenfield (copy)', 'Wrenfield (copy 2)'], 'Wrenfield (copy)'),
    ).toBe('Wrenfield (copy 3)')
  })
})

describe('duplicating an entry (S9)', () => {
  it('copies fields and connections both ways, named (copy)', () => {
    const t = testSpace('story')
    let doc: SpaceDoc = t.doc
    const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
      doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
      return r
    }
    const type = typeByKey(doc, 'character').id
    const nell = apply(createEntity(doc, { typeId: type, title: 'Nell' }, t.ctx)).entity
    const pip = apply(createEntity(doc, { typeId: type, title: 'Pip' }, t.ctx)).entity
    apply(addLink(doc, { fromId: nell.id, toId: pip.id, kind: 'sister of' }, t.ctx))
    apply(addLink(doc, { fromId: pip.id, toId: nell.id, kind: 'trusts' }, t.ctx))

    const copy = apply(duplicateEntity(doc, nell.id, t.ctx)).entity
    expect(copy.title).toBe('Nell (copy)')
    expect(copy.fields.map((f) => f.label)).toEqual(nell.fields.map((f) => f.label))
    const links = Object.values(doc.links).filter((l) => l.fromId === copy.id || l.toId === copy.id)
    expect(links.map((l) => `${l.fromId === copy.id ? 'copy' : 'pip'} ${l.kind}`).sort()).toEqual([
      'copy sister of',
      'pip trusts',
    ])
    // The original is untouched.
    expect(doc.entities[nell.id]!.title).toBe('Nell')
  })
})
