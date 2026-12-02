import { describe, expect, it } from 'vitest'
import type { MapItem } from '../../core/model/types'
import { planLabels } from './labels'

const base = {
  spaceId: 's',
  mapId: 'm',
  layerId: 'l',
  z: 0,
  rotation: 0,
  createdAt: 0,
  updatedAt: 0,
}
const icon = (id: string, x: number, y: number, label: string): MapItem => ({
  ...base,
  id,
  kind: 'icon',
  x,
  y,
  w: 40,
  h: 40,
  label,
})

describe('placing names (D65)', () => {
  it('leaves names below when there is room', () => {
    const plan = planLabels(
      [icon('a', 0, 0, 'Inn'), icon('b', 300, 0, 'Mill')],
      (m) => m.label!,
      () => 3,
    )
    expect(plan.size).toBe(0)
  })

  it('moves a name above its icon when the spot below is taken', () => {
    // Side by side: a's long name below runs under b, so b's name goes above b.
    const items = [icon('a', 0, 0, 'The Old Lighthouse'), icon('b', 60, 0, 'Harbour Inn')]
    const plan = planLabels(
      items,
      (m) => m.label!,
      () => 3,
    )
    expect(plan.get('b')).toEqual({ above: true })
    expect(plan.get('a')).toBeUndefined()
  })

  it('slides a line’s name along the line away from an area’s name', () => {
    const area: MapItem = {
      ...base,
      id: 'z',
      kind: 'area',
      x: 200,
      y: 0,
      w: 200,
      h: 200,
      label: 'Old Town',
      points: [
        [100, -100],
        [300, -100],
        [300, 100],
        [100, 100],
      ],
    }
    const river: MapItem = {
      ...base,
      id: 'r',
      kind: 'path',
      x: 200,
      y: 0,
      w: 400,
      h: 1,
      label: 'River Salt',
      points: [
        [0, 0],
        [400, 0],
      ],
    }
    const plan = planLabels(
      [river, area],
      (m) => m.label!,
      () => 6,
    )
    const offset = plan.get('r')?.offset
    expect(offset).toBeDefined()
    expect(offset).not.toBe(50)
  })
})
