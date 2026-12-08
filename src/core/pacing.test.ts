import { describe, expect, it } from 'vitest'
import type { PlanNode } from './model/types'
import { pacing } from './pacing'

const node = (
  id: string,
  kind: PlanNode['kind'],
  children: PlanNode[] = [],
  extra: Partial<PlanNode> = {},
): PlanNode => ({
  id,
  text: id,
  kind,
  children,
  ...extra,
})

describe('pacing', () => {
  const outline = {
    nodes: [
      node('act1', 'act', [
        node('ch1', 'chapter', [
          node('s1', 'scene', [], { povId: 'wren' }),
          node('s2', 'scene', [], { povId: 'wren', keyEvent: true }),
        ]),
        node('ch2', 'chapter', [
          node('s3', 'scene', [], { povId: 'mara' }),
          node('s4', 'scene'),
          node('s5', 'scene', [], { povId: 'wren', text: '' }),
        ]),
      ]),
    ],
  }
  const docs = new Map([
    ['s1', { words: 1000 }],
    ['s2', { words: 3000 }],
    ['s3', { words: 500 }],
    ['s5', { words: 1500 }],
  ])
  const p = pacing(outline, docs)

  it('lists scenes in reading order with their words', () => {
    expect(p.scenes.map((s) => [s.id, s.words])).toEqual([
      ['s1', 1000],
      ['s2', 3000],
      ['s3', 500],
      ['s4', 0],
      ['s5', 1500],
    ])
    expect(p.scenes[4]!.title).toBe('Scene 5')
    expect(p.words).toBe(6000)
  })

  it('groups scenes into chapters', () => {
    expect(p.chapters.map((c) => [c.id, c.words, c.scenes.length, c.turn])).toEqual([
      ['ch1', 4000, 2, true],
      ['ch2', 2000, 3, false],
    ])
  })

  it('marks turning points and point-of-view changes', () => {
    expect(p.scenes.filter((s) => s.turn).map((s) => s.id)).toEqual(['s2'])
    // s4 has no POV, so s5 changes from mara (the last one seen) to wren.
    expect(p.scenes.filter((s) => s.povChange).map((s) => s.id)).toEqual(['s3', 's5'])
    expect(p.povs).toEqual(['wren', 'mara'])
  })

  it('averages only what has been written', () => {
    expect(p.sceneAverage).toBe(1500)
    expect(p.chapterAverage).toBe(3000)
  })

  it('handles scenes outside any chapter and an empty plan', () => {
    const loose = pacing({ nodes: [node('a', 'scene'), node('b', 'scene')] }, new Map())
    expect(loose.chapters).toHaveLength(1)
    expect(loose.chapters[0]!.title).toBe('No chapter')
    expect(loose.sceneAverage).toBe(0)
    expect(pacing({ nodes: [] }, new Map()).scenes).toEqual([])
  })
})
