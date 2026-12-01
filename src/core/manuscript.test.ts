import { describe, expect, it } from 'vitest'
import type { PlanNode } from './model/types'
import {
  exportManuscript,
  keepVersion,
  manuscriptSections,
  manuscriptWords,
  restoreVersion,
  SESSION_GAP,
  writeDraft,
} from './manuscript'

let n = 0
const id = () => `r${++n}`
const scene = (sid: string, extra: Partial<PlanNode> = {}): PlanNode => ({
  id: sid,
  text: sid,
  kind: 'scene',
  children: [],
  ...extra,
})

describe('the manuscript (D55)', () => {
  it('keeps a version when a new writing session starts, and marks ideas drafted', () => {
    let s = scene('s1')
    const t0 = 1_000_000
    s = { ...s, ...writeDraft(s, 'First words', t0, id) }
    expect(s.status).toBe('drafted')
    expect(s.revisions).toBeUndefined()
    s = { ...s, ...writeDraft(s, 'First words, more', t0 + 1000, id) }
    expect(s.revisions).toBeUndefined()
    s = { ...s, ...writeDraft(s, 'Rewritten', t0 + 1000 + SESSION_GAP + 1, id) }
    expect(s.revisions?.map((r) => r.text)).toEqual(['First words, more'])
  })

  it('keeps versions by hand and restores without losing anything', () => {
    let s = scene('s1', { draft: 'One' })
    s = { ...s, ...keepVersion(s, 1, id) }
    s = { ...s, draft: 'Two' }
    const first = s.revisions![0]!.id
    s = { ...s, ...restoreVersion(s, first, 2, id) }
    expect(s.draft).toBe('One')
    expect(s.revisions!.map((r) => [r.text, r.note])).toEqual([
      ['One', undefined],
      ['Two', 'Before restoring'],
    ])
  })

  it('reads in order with headings, counts words and exports', () => {
    const plan = {
      title: 'v1',
      outline: {
        nodes: [
          {
            id: 'a1',
            text: 'Act One',
            kind: 'act',
            children: [
              {
                id: 'c1',
                text: 'Chapter 1',
                kind: 'chapter',
                children: [
                  scene('s1', { draft: 'It was cold.\n\nThe lamp hummed.' }),
                  scene('s2', { draft: 'Morning came.' }),
                ],
              },
            ],
          } as PlanNode,
        ],
      },
    }
    expect(manuscriptSections(plan).map((s) => s.headings.map((h) => h.text))).toEqual([
      ['Act One', 'Chapter 1'],
      [],
    ])
    expect(manuscriptWords(plan)).toBe(8)
    const md = exportManuscript(plan, 'The Light', 'md')
    expect(md).toBe(
      '# The Light\n\n## Act One\n\n### Chapter 1\n\nIt was cold.\n\nThe lamp hummed.\n\n\\* \\* \\*\n\nMorning came.\n',
    )
    const html = exportManuscript(plan, 'The <Light>', 'html', { sceneTitles: true })
    expect(html).toContain('<h1>The &lt;Light&gt;</h1>')
    expect(html).toContain('<h4>s1</h4>')
    expect(exportManuscript(plan, 'T', 'txt')).toContain('ACT ONE')
  })
})

describe('writing sprints (D56)', () => {
  it('counts every drafted word in a space’s current plans, and the pace', async () => {
    const { spaceWords, wordsPerHour } = await import('./manuscript')
    const plan = {
      outline: { nodes: [scene('s1', { draft: 'one two three' }), scene('s2', { draft: 'four' })] },
    } as never
    expect(
      spaceWords({
        projects: { p: { planId: 'v1' }, gone: { planId: 'v2', deletedAt: 1 } },
        plans: { v1: plan, v2: plan },
      }),
    ).toBe(4)
    expect(wordsPerHour({ minutes: 15, words: 250 })).toBe(1000)
  })
})
