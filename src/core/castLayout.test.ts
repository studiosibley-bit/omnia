import { describe, expect, it } from 'vitest'
import { focusLayout, networkLayout } from './castLayout'

describe('relationship map layout', () => {
  it('puts the chosen character in the centre with everyone around them', () => {
    const p = focusLayout('me', ['a', 'b', 'c'])
    expect(p.get('me')).toEqual({ x: 0, y: 0 })
    for (const id of ['a', 'b', 'c'])
      expect(Math.hypot(p.get(id)!.x, p.get(id)!.y)).toBeGreaterThan(150)
  })

  it('spreads a network so no two characters overlap, and is repeatable', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const edges: Array<[string, string]> = [
      ['a', 'b'],
      ['b', 'c'],
      ['d', 'e'],
    ]
    const p = networkLayout(ids, edges, 'a')
    expect(p.get('a')).toEqual({ x: 0, y: 0 })
    for (const x of ids)
      for (const y of ids) {
        if (x < y)
          expect(Math.hypot(p.get(x)!.x - p.get(y)!.x, p.get(x)!.y - p.get(y)!.y)).toBeGreaterThan(
            120,
          )
      }
    expect(networkLayout(ids, edges, 'a')).toEqual(p)
  })
})
