import { describe, expect, it } from 'vitest'
import { searchWriting, snippetAround } from './writingSearch'

const para = (text: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})
const d = (id: string, title: string, text: string, updatedAt = 1) => ({
  id,
  title,
  role: 'document',
  projectId: null,
  parentId: null,
  kind: 'custom',
  content: para(text),
  updatedAt,
  createdAt: 1,
  order: 0,
})

describe('searchWriting (audit L3)', () => {
  const doc = {
    projects: {},
    plans: {},
    documents: {
      a: d('a', 'The orchard at dusk', 'Three of them are stumps, cut clean.'),
      b: d('b', 'Letters', 'Dear Nell, the orchard misses you.', 2),
      c: { ...d('c', 'Gone', 'stumps'), deletedAt: 5 },
      t: { ...d('t', 'Template', 'stumps'), template: true },
    },
  } as never

  it('finds titles first, then words inside, with the words around them', () => {
    const hits = searchWriting(doc, 'orchard')
    expect(hits.map((h) => h.document.id)).toEqual(['a', 'b'])
    expect(hits[0]!.snippet).toBeUndefined()
    expect(hits[1]!.snippet).toContain('orchard misses')
  })

  it('skips deleted documents and templates, and very short searches', () => {
    expect(searchWriting(doc, 'stumps').map((h) => h.document.id)).toEqual(['a'])
    expect(searchWriting(doc, 's')).toEqual([])
  })

  it('cuts the snippet at whole words', () => {
    const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen'
    const s = snippetAround(text, 'seven', 12)!
    expect(s).toBe('…five six seven eight nine…')
  })
})
