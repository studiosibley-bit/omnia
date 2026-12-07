import { describe, expect, it } from 'vitest'
import { fontStack, marginsOf, pageSize } from './pageSetup'
import { kindInfo, settingsOf } from './writing'
import { paginateBlocks } from '../features/writing/editor/paged'

describe('page setup (D71)', () => {
  it('works out the page from paper and orientation', () => {
    expect(pageSize({})).toEqual({ width: 8.5, height: 11 })
    expect(pageSize({ page: 'a4', orientation: 'landscape' })).toEqual({
      width: 11.69,
      height: 8.27,
    })
    expect(pageSize({ page: 'custom', pageWidth: 6, pageHeight: 9 })).toEqual({
      width: 6,
      height: 9,
    })
    expect(pageSize({ page: 'custom', pageWidth: 0.5, pageHeight: 99 })).toEqual({
      width: 2,
      height: 48,
    })
  })

  it('keeps margins on all four sides, never wider than the page allows', () => {
    expect(marginsOf({ margin: 1.25 })).toEqual({
      top: 1.25,
      bottom: 1.25,
      left: 1.25,
      right: 1.25,
    })
    expect(marginsOf({ margins: { top: 1, right: 1, bottom: 1, left: 1.5 } }).left).toBe(1.5)
    expect(
      marginsOf({ page: 'a5', margins: { top: 9, right: 9, bottom: 9, left: 9 } }).left,
    ).toBeCloseTo(5.83 / 2 - 0.5)
  })

  it('gives each kind sensible defaults: a reading column, a real page', () => {
    expect(settingsOf({ kind: 'essay', settings: {} })).toMatchObject({
      width: 'reading',
      page: 'letter',
      font: 'times',
      lineHeight: 2,
      pageNumbers: true,
    })
    expect(kindInfo('journal').settings.page).toBe('a5')
    expect(settingsOf({ kind: 'screenplay', settings: {} }).margins?.left).toBe(1.5)
    expect(fontStack('garamond')).toMatch(/Garamond/)
    expect(fontStack('nonsense')).toMatch(/Georgia/)
  })
})

describe('page layout view (D71)', () => {
  const block = (pos: number, height: number, extra = {}) => ({
    pos,
    height,
    marginTop: 0,
    marginBottom: 10,
    ...extra,
  })

  it('starts a new page when the next block will not fit', () => {
    // 100px of room: 40 + 10 + 40 = 90 fits; the third block (+10 +40) does not.
    const p = paginateBlocks([block(0, 40), block(5, 40), block(9, 40)], 100)
    expect(p.breaks).toEqual([{ pos: 9, rest: 10, pull: 10, push: 0 }])
    expect(p.tail).toBe(60)
  })

  it('lets a heading that starts a page keep its margin, taken back by the gap (W1)', () => {
    // 40 + 30 (the heading's margin) + 40 doesn't fit in 100: the heading starts page 2,
    // and the gap takes its 30px back so it sits at the top margin.
    const p = paginateBlocks([block(0, 40), block(5, 40, { marginTop: 30 })], 100)
    expect(p.breaks).toEqual([{ pos: 5, rest: 60, pull: 10, push: 30 }])
  })

  it('honours page breaks you insert, and lets a very tall block run on', () => {
    const p = paginateBlocks(
      [block(0, 20), block(3, 0, { forced: true }), block(4, 20), block(8, 250)],
      100,
    )
    expect(p.breaks.map((b) => b.pos)).toEqual([4, 8])
    // 250px over 100px pages: it fills two and runs 50px into a third.
    expect(p.tail).toBe(50)
    expect(paginateBlocks([], 100)).toEqual({ breaks: [], tail: 100, tailPull: 0 })
  })
})

describe('parseTextSize', () => {
  it('reads typed sizes, rounds to halves and keeps them sensible', async () => {
    const { parseTextSize } = await import('./pageSetup')
    expect(parseTextSize('13')).toBe(13)
    expect(parseTextSize('10.5pt')).toBe(10.5)
    expect(parseTextSize('10,5')).toBe(10.5)
    expect(parseTextSize('11.3')).toBe(11.5)
    expect(parseTextSize('1')).toBe(4)
    expect(parseTextSize('999')).toBe(200)
    expect(parseTextSize('big')).toBeUndefined()
  })
})
