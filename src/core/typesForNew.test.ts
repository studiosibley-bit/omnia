import { describe, expect, it } from 'vitest'
import { typesForNew } from './doc'
import { testSpace, typeByKey } from './testing'

describe('kinds offered for a new name', () => {
  it('puts the preferred kind first, then people, then the rest', () => {
    const { doc } = testSpace('planning')
    const project = typeByKey(doc, 'project')
    const keys = typesForNew(doc, project.id).map((t) => t.presetKey)
    expect(keys[0]).toBe('project')
    expect(keys[1]).toBe('person')
    expect(keys).toContain('task')
    expect(typesForNew(doc)[0]!.presetKey).toBe('person')
  })
})
