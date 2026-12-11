import { describe, expect, it } from 'vitest'
import { compareContents, compareText, paragraphsOf, sameWriting } from './compare'
import type { RichContent } from './model/types'

const p = (text: string, type = 'paragraph'): RichContent => ({
  type,
  content: [{ type: 'text', text }],
})
const doc = (...content: RichContent[]): RichContent => ({ type: 'doc', content })

describe('comparing versions (D127)', () => {
  it('marks the words taken out and put in', () => {
    expect(compareText('The old lamp burned.', 'The new lamp burned bright.')).toEqual([
      { op: 'same', text: 'The ' },
      { op: 'del', text: 'old' },
      { op: 'add', text: 'new' },
      { op: 'same', text: ' lamp burned' },
      { op: 'add', text: ' bright' },
      { op: 'same', text: '.' },
    ])
  })

  it('lines paragraphs up, so an edit shows within its paragraph', () => {
    const before = doc(p('One.'), p('Mara rows toward the light.'), p('Three.'))
    const after = doc(p('One.'), p('Mara rows hard toward the light.'), p('New one.'), p('Three.'))
    const c = compareContents(before, after)
    expect(c.blocks.map((b) => b.kind)).toEqual(['same', 'changed', 'added', 'same'])
    expect(c.blocks[1]!.parts.filter((x) => x.op === 'add').map((x) => x.text)).toEqual(['hard '])
    expect(c).toMatchObject({ added: 3, removed: 0, changed: 2 })
  })

  it('shows a paragraph cut, and keeps unrelated rewrites apart', () => {
    const c = compareContents(
      doc(p('Alpha beta.'), p('Gamma.')),
      doc(p('Something else entirely.'), p('Gamma.')),
    )
    expect(c.blocks.map((b) => b.kind)).toEqual(['removed', 'added', 'same'])
    expect(c.removed).toBe(2)
  })

  it('knows a script line that became another element', () => {
    const c = compareContents(doc(p('CUT TO:', 'action')), doc(p('CUT TO:', 'transition')))
    expect(c.blocks).toEqual([
      {
        kind: 'changed',
        type: 'transition',
        wasType: 'action',
        parts: [{ op: 'same', text: 'CUT TO:' }],
      },
    ])
  })

  it('reads lists and quotes item by item, and skips empty lines', () => {
    const list: RichContent = {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [p('First')] },
        { type: 'listItem', content: [p('Second')] },
      ],
    }
    expect(paragraphsOf(doc(list, p(' '), { type: 'pageBreak' })).map((x) => x.text)).toEqual([
      'First',
      'Second',
    ])
  })

  it('says when nothing changed', () => {
    expect(sameWriting(doc(p('A')), doc(p('A')))).toBe(true)
    expect(sameWriting(doc(p('A')), doc(p('B')))).toBe(false)
    expect(compareContents(null, doc(p('A b')))).toMatchObject({ added: 2, changed: 1 })
  })
})

describe('a version of the whole book (D127)', async () => {
  const { bookChanges, bookVersions } = await import('./compare')
  const rev = (documentId: string, text: string, batch?: string, createdAt = 1) => ({
    id: `${documentId}-${batch}`,
    spaceId: 's',
    documentId,
    content: doc(p(text)),
    words: 1,
    createdAt,
    label: 'Before draft 2',
    ...(batch ? { batch } : {}),
  })

  it('groups versions kept together, newest first', () => {
    const v = bookVersions([
      rev('a', 'x', 'b1', 5),
      rev('b', 'y', 'b1', 6),
      rev('a', 'z', 'b2', 9),
      rev('a', 'solo'),
    ])
    expect(v.map((x) => [x.batch, x.revisions.size, x.createdAt])).toEqual([
      ['b2', 1, 9],
      ['b1', 2, 5],
    ])
  })

  it('says which scenes changed, were written since, or were cut', () => {
    const [v] = bookVersions([
      rev('a', 'Same words.', 'b'),
      rev('b', 'Old words here.', 'b'),
      rev('gone', 'Cut scene.', 'b'),
    ])
    const got = bookChanges(
      [
        { title: 'One', docId: 'a', content: doc(p('Same words.')) },
        { title: 'Two', docId: 'b', content: doc(p('New words here.')) },
        { title: 'Three', docId: 'c', content: doc(p('Fresh scene.')) },
        { title: 'Four', content: null },
      ],
      v!,
      () => 'The cut one',
    )
    expect(got.map((g) => [g.title, g.status, g.added, g.removed])).toEqual([
      ['One', 'same', 0, 0],
      ['Two', 'changed', 1, 1],
      ['Three', 'new', 2, 0],
      ['Four', 'same', 0, 0],
      ['The cut one', 'cut', 0, 2],
    ])
  })
})
