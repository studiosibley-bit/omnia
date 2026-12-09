import { describe, expect, it } from 'vitest'
import type { RichContent } from './model/types'
import {
  changedLines,
  insertedLabel,
  revisionColour,
  revisionLabel,
  sceneLabels,
  storyLabels,
  withNumbers,
  withoutNumbers,
  withoutRevisionMarks,
} from './production'

const line = (type: string, text: string, attrs?: Record<string, unknown>): RichContent => ({
  type,
  ...(attrs ? { attrs } : {}),
  content: text ? [{ type: 'text', text }] : [],
})
const doc = (...content: RichContent[]): RichContent => ({ type: 'doc', content })
const h = (text: string, number?: string) =>
  line('sceneHeading', text, number ? { number } : undefined)

describe('scene numbers (D125)', () => {
  it('run 1, 2, 3 when not locked, skipping empty headings', () => {
    const c = doc(h('INT. A'), line('action', 'x'), h(''), h('EXT. B'))
    expect(sceneLabels(c, false)).toEqual(['1', null, null, '2'])
  })

  it('keep their stored numbers once locked; new scenes take letters', () => {
    const c = doc(
      h('INT. A', '1'),
      h('INT. NEW'),
      h('INT. NEWER'),
      h('INT. B', '2'),
      h('INT. C', '4'),
    )
    expect(sceneLabels(c, true)).toEqual(['1', '1A', '1B', '2', '4'])
  })

  it('a scene added before scene 1 is A1, then B1', () => {
    const c = doc(h('INT. NEW'), h('INT. NEWER'), h('INT. A', '1'))
    expect(sceneLabels(c, true)).toEqual(['A1', 'B1', '1'])
  })

  it('never repeats a number already in use', () => {
    expect(insertedLabel('12', new Set(['12A']))).toBe('12B')
    expect(insertedLabel('12Z', new Set())).toBe('12AA')
  })

  it('carry on across a story, locked or not', () => {
    const a = doc(h('INT. A'), h('INT. B'))
    const b = doc(h('INT. C'))
    expect(storyLabels([a, b], false)).toEqual([['1', '2'], ['3']])
    const locked = storyLabels([a, b], false).map((l, i) => withNumbers([a, b][i], l))
    const added = doc(h('INT. NEW'), ...(locked[1]!.content ?? []))
    expect(storyLabels([locked[0], added], true)).toEqual([
      ['1', '2'],
      ['2A', '3'],
    ])
  })

  it('lock and unlock store and clear the numbers', () => {
    const c = doc(h('INT. A'), line('action', 'x'))
    const locked = withNumbers(c, sceneLabels(c, false))!
    expect(locked.content![0]!.attrs).toEqual({ number: '1' })
    expect(withoutNumbers(locked)!.content![0]!.attrs).toEqual({})
    expect(withNumbers(locked, ['1', null])).toBe(locked)
  })
})

describe('revisions (D125)', () => {
  it('go through the industry colours', () => {
    expect(revisionColour(1).name).toBe('Blue')
    expect(revisionColour(2).name).toBe('Pink')
    expect(revisionColour(8).name).toBe('Cherry')
    expect(revisionColour(9).name).toBe('Double Blue')
    expect(revisionLabel({ level: 3, date: '12/08/2026' })).toBe('Yellow Revision – 12/08/2026')
  })

  it('mark the lines changed in the current one, and clear', () => {
    const c = doc(
      line('action', 'a', { rev: 1 }),
      line('action', 'b', { rev: 2 }),
      line('action', 'c'),
    )
    expect([...changedLines(c, 2)]).toEqual([1])
    expect([...changedLines(c, 0)]).toEqual([])
    expect(changedLines(withoutRevisionMarks(c), 1).size).toBe(0)
  })
})

describe('production scripts out of the app (D125)', async () => {
  const { fromFountain, scriptPages, toFountain, printHtml } = await import('./documentExport')
  const script = doc(
    h('INT. A', '1'),
    line('action', 'Old.'),
    h('INT. NEW'),
    line('action', 'New.', { rev: 2 }),
    h('INT. B', '2'),
  )
  const s = { sceneNumbers: true, numbersLocked: true, revision: { level: 2, date: '12/08/2026' } }

  it('pages carry each heading’s number and the changed lines', () => {
    const lines = scriptPages(script, s).flat()
    expect(lines.map((l) => l.number)).toEqual(['1', null, '1A', null, '2'])
    expect(lines.map((l) => l.changed)).toEqual([false, false, false, true, false])
    expect(
      scriptPages(script, {})
        .flat()
        .every((l) => !l.number && !l.changed),
    ).toBe(true)
  })

  it('Fountain writes the numbers, and reads them back onto the headings', () => {
    const text = toFountain(script, undefined, undefined, s)
    expect(text).toContain('INT. NEW #1A#')
    const back = fromFountain(text).content
    expect(
      back.content!.filter((n) => n.type === 'sceneHeading').map((n) => n.attrs?.number),
    ).toEqual(['1', '1A', '2'])
  })

  it('the printed pages show numbers, asterisks and the revision', () => {
    const html = printHtml({ kind: 'screenplay', title: 'T', content: script, settings: s })
    expect(html).toContain('<span class="sn-l">1A</span>')
    expect(html).toContain('<span class="sn-r">*</span>')
    expect(html).toContain('Pink Revision – 12/08/2026')
  })
})
