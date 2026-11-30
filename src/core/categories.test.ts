import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { categoryOf, setCategories, typeCategories } from './categories'
import { createEntity, setFieldByKey } from './ops'
import { testSpace, typeByKey } from './testing'

describe('character categories', () => {
  it('are the Role choices, edited once for the whole type; renames move characters', () => {
    let { doc, ctx } = testSpace('story')
    const type = typeByKey(doc, 'character')
    const r = createEntity(doc, { typeId: type.id, title: 'Maren' }, ctx)
    doc = applyPatches(doc, r.patches)
    const role = r.entity.fields.find((f) => f.key === 'role')!
    doc = applyPatches(
      doc,
      setFieldByKey(
        doc,
        r.entity.id,
        { key: 'role', label: role.label, kind: 'select' },
        'Protagonist',
        ctx,
      ),
    )
    doc = applyPatches(
      doc,
      setCategories(
        doc,
        type.id,
        ['Main character', 'Supporting', 'Antagonist', 'Minor', 'Narrator'],
        { Protagonist: 'Main character' },
        ctx,
      ),
    )
    expect(typeCategories(doc.entityTypes[type.id])).toContain('Narrator')
    const maren = doc.entities[r.entity.id]!
    expect(categoryOf(maren)).toBe('Main character')
    expect(maren.fields.find((f) => f.key === 'role')!.options).toContain('Narrator')
  })
})
