/** Window titles (K2, D95). */
import { describe, expect, it } from 'vitest'
import { emptyDoc, type SpaceDoc } from '../core/doc'
import type { Space } from '../core/model/types'
import { pageTitle } from './pageTitle'

const space = { id: 's1', title: 'Spring Fair', kind: 'planning' } as Space
const doc = {
  ...emptyDoc(space),
  entities: { e1: { id: 'e1', title: 'Dana Ortiz' } },
  entityTypes: { t1: { id: 't1', pluralName: 'People' } },
} as unknown as SpaceDoc

describe('window titles', () => {
  it('names the page, then the space, then the app', () => {
    expect(pageTitle('/space/s1/entry/e1', doc)).toBe('Dana Ortiz — Spring Fair — Omnia')
    expect(pageTitle('/space/s1/type/t1', doc)).toBe('People — Spring Fair — Omnia')
    expect(pageTitle('/space/s1', doc)).toBe('Overview — Spring Fair — Omnia')
    expect(pageTitle('/space/s1/write', doc)).toBe('Writing — Spring Fair — Omnia')
  })

  it('copes with the app pages, untitled things and a space still loading', () => {
    expect(pageTitle('/', doc)).toBe('Spaces — Omnia')
    expect(pageTitle('/settings', null)).toBe('Settings — Omnia')
    expect(pageTitle('/space/s1/map/missing', doc)).toBe('Untitled map — Spring Fair — Omnia')
    expect(pageTitle('/space/other', doc)).toBe('Omnia')
  })
})
