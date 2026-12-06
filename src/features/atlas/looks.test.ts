/** The library leads with what fits the map's look (M7, D92). */
import { describe, expect, it } from 'vitest'
import { leadWith, libraryOrder } from './looks'

describe('the library for each look', () => {
  it('leads a floor plan with what goes inside, rooms and walls', () => {
    const o = libraryOrder('floorplan')
    expect(o.sections[0]).toBe('interior')
    expect(o.sections).toHaveLength(7)
    expect(leadWith([{ key: 'line:road' }, { key: 'line:wall' }], o.first)[0]!.key).toBe(
      'line:wall',
    )
  })

  it('leads a town with buildings and streets, and keeps the usual order elsewhere', () => {
    expect(libraryOrder('town').sections[0]).toBe('buildings')
    expect(libraryOrder('region').sections[0]).toBe('lines')
    expect(libraryOrder('world').first).toEqual([])
  })
})
