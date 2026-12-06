/** A map as a picture or PDF (M2, D91). */
import { describe, expect, it } from 'vitest'
import { mapPdfDefinition } from './mapExport'
import { frameFor } from './mapPicture'

describe('framing a map', () => {
  it('draws small maps at twice their size, with room round the edge', () => {
    expect(frameFor({ x: -50, y: 10, w: 400, h: 200 })).toEqual({
      scale: 2,
      width: 960,
      height: 560,
    })
  })

  it('keeps huge maps within a picture the computer can make', () => {
    const f = frameFor({ x: 0, y: 0, w: 20_000, h: 12_000 })
    expect(Math.max(f.width, f.height)).toBeLessThanOrEqual(8000)
    expect(f.width * f.height).toBeLessThanOrEqual(40_000_000)
    expect(f.width / f.height).toBeCloseTo(20_080 / 12_080, 2)
  })
})

describe('a map as a PDF', () => {
  it('turns the page to suit the map and fills it', () => {
    const wide = mapPdfDefinition('World', { width: 3000, height: 1000 }, 'data:,')
    expect(wide.pageOrientation).toBe('landscape')
    expect(wide.content[0]).toMatchObject({ fit: [720, 540], alignment: 'center' })
    const tall = mapPdfDefinition('Town', { width: 800, height: 1200 }, 'data:,')
    expect(tall.pageOrientation).toBe('portrait')
    expect(tall.content[0]).toMatchObject({ fit: [540, 720] })
    expect(tall.info.title).toBe('Town')
  })
})
