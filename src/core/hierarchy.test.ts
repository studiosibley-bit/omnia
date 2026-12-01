import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { ancestors, childrenOfEntry, parentOf } from './fields'
import { addLink, createEntity } from './ops'
import { hierarchyLabel, hierarchyRole, isHierarchy } from './relations'
import { testSpace, typeByKey } from './testing'

describe('sub-topics', () => {
  it('a plain “part of” connection between topics counts as the hierarchy', () => {
    let { doc, ctx } = testSpace('research')
    const topic = typeByKey(doc, 'topic')
    const zoo = createEntity(doc, { typeId: topic.id, title: 'Zoo' }, ctx)
    doc = applyPatches(doc, zoo.patches)
    const zebras = createEntity(doc, { typeId: topic.id, title: 'Zebras' }, ctx)
    doc = applyPatches(doc, zebras.patches)
    doc = applyPatches(
      doc,
      addLink(doc, { fromId: zebras.entity.id, toId: zoo.entity.id, kind: 'part of' }, ctx).patches,
    )
    expect(parentOf(doc, zebras.entity.id)?.title).toBe('Zoo')
    expect(ancestors(doc, zebras.entity.id).map((e) => e.title)).toEqual(['Zoo'])
    expect(childrenOfEntry(doc, zoo.entity.id).map((e) => e.title)).toEqual(['Zebras'])
  })

  it('names each side', () => {
    expect(isHierarchy('Part of', true)).toBe(true)
    expect(isHierarchy('part of', false)).toBe(false)
    expect(hierarchyRole('in', 'Topic')).toBe('sub-topic')
    expect(hierarchyRole('out', 'Topic')).toBe('parent topic')
    expect(hierarchyLabel('Topic')).toBe('sub-topic of')
    expect(hierarchyLabel('Topic', true)).toBe('parent topic of')
  })
})
