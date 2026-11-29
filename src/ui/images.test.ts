import { describe, expect, it } from 'vitest'
import { checkImageFile, fitWithin, ImageError } from './images'

describe('fitWithin', () => {
  it('shrinks the longest side to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 900)).toEqual({ width: 675, height: 900 })
  })
  it('never enlarges small pictures', () => {
    expect(fitWithin(640, 480, 1600)).toEqual({ width: 640, height: 480 })
  })
})

describe('checkImageFile', () => {
  const file = (type: string, size = 10) => new File([new Uint8Array(size)], 'x', { type })
  it('accepts common photo formats', () => {
    expect(() => checkImageFile(file('image/jpeg'))).not.toThrow()
    expect(() => checkImageFile(file('image/webp'))).not.toThrow()
  })
  it('refuses SVG and non-images, and huge files', () => {
    expect(() => checkImageFile(file('image/svg+xml'))).toThrow(ImageError)
    expect(() => checkImageFile(file('application/pdf'))).toThrow(ImageError)
    expect(() => checkImageFile(file('image/png', 31 * 1024 * 1024))).toThrow(/30 MB/)
  })
})
