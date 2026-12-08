import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { ensureSceneDocument } from './manuscript'
import type { PlanNode, RichContent } from './model/types'
import { createProject } from './ops'
import { startPlan, updatePlan } from './plans'
import { findInWriting, findPattern, firstMatches, matchCount, replaceInWriting } from './replace'
import { fromProse, toPlainText } from './richText'
import { testSpace } from './testing'
import { createDocument, setContent } from './writing'

const scene = (id: string, text: string): PlanNode => ({ id, text, kind: 'scene', children: [] })

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = (p: { patches: unknown[] } | unknown[]) => {
    doc = applyPatches(doc, (Array.isArray(p) ? p : p.patches) as never)
  }
  const story = createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)
  apply(story)
  const plan = startPlan(doc, story.project.id, 'blank', t.ctx)
  apply(plan)
  apply(
    updatePlan(
      doc,
      plan.plan.id,
      {
        outline: {
          nodes: [
            {
              id: 'c1',
              text: 'Chapter 1 — Dusk',
              kind: 'chapter',
              children: [scene('s1', 'Arrival'), scene('s2', 'The bell')],
            },
            { id: 'c2', text: 'Chapter 2 — Dawn', kind: 'chapter', children: [scene('s3', 'Fog')] },
          ],
        },
      },
      t.ctx,
    ),
  )
  const write = (sceneId: string, content: RichContent) => {
    const r = ensureSceneDocument(doc, story.project.id, sceneId, t.ctx)
    apply(r)
    apply(setContent(doc, r.document.id, content, t.ctx))
    return r.document.id
  }
  // Written out of order on purpose: results still follow the outline.
  const d3 = write('s3', fromProse('Wren woke. Wrenfield was quiet.'))
  const d1 = write('s1', fromProse('Wren lit the lamp.\n\nWREN ran.'))
  const d2 = write('s2', {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Then ' },
          { type: 'text', text: 'Wren', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' rang it.' },
          { type: 'mention', attrs: { id: 'e1', label: 'Wren' } },
        ],
      },
    ],
  })
  // A document outside the story.
  const notes = createDocument(doc, { title: 'Notes', kind: 'notes' }, t.ctx)
  apply(notes)
  apply(setContent(doc, notes.document.id, fromProse('Ask about Wren.'), t.ctx))
  return {
    doc: () => doc,
    apply,
    ctx: t.ctx,
    storyId: story.project.id,
    d1,
    d2,
    d3,
    notes: notes.document.id,
  }
}

const text = (doc: SpaceDoc, id: string) => toPlainText(doc.documents[id]!.content!)

describe('find and replace across the writing (D111)', () => {
  it('escapes the search, and whole words skip longer words', () => {
    expect(findPattern('a.b')!.test('axb')).toBe(false)
    expect('Wren Wrenfield'.match(findPattern('Wren', { wholeWord: true })!)).toHaveLength(1)
    expect(findPattern('')).toBeNull()
  })

  it('finds every match, grouped by chapter in reading order, with words around it', () => {
    const s = setup()
    const groups = findInWriting(s.doc(), 'wren', { storyId: s.storyId })
    expect(groups.map((g) => g.label)).toEqual(['Chapter 1 — Dusk', 'Chapter 2 — Dawn'])
    expect(groups[0]!.documents.map((d) => d.title)).toEqual(['1. Arrival', '2. The bell'])
    // Ignoring case: "Wren", "WREN" and the bold "Wren"; never the mention.
    expect(groups[0]!.documents[0]!.matches).toHaveLength(2)
    expect(groups[0]!.documents[1]!.matches).toHaveLength(1)
    expect(groups[0]!.documents[0]!.matches[0]).toMatchObject({
      before: '',
      text: 'Wren',
      after: ' lit the lamp.',
    })
    // "Wren" and the start of "Wrenfield"; the notes outside the story aren't searched.
    expect(matchCount(groups)).toBe(5)
    expect(
      matchCount(findInWriting(s.doc(), 'Wren', { storyId: s.storyId, matchCase: true })),
    ).toBe(4)
    expect(
      matchCount(findInWriting(s.doc(), 'wren', { storyId: s.storyId, wholeWord: true })),
    ).toBe(4)
    // The whole space includes the notes.
    expect(findInWriting(s.doc(), 'wren', { wholeWord: true }).at(-1)!.label).toBe('Other writing')
  })

  it('replaces all in one set of patches, keeping formatting and mentions', () => {
    const s = setup()
    const patches = replaceInWriting(
      s.doc(),
      'Wren',
      'Mara',
      { storyId: s.storyId, wholeWord: true },
      s.ctx,
    )
    expect(patches).toHaveLength(3)
    s.apply(patches)
    expect(text(s.doc(), s.d1)).toBe('Mara lit the lamp.\nMara ran.')
    expect(text(s.doc(), s.d3)).toBe('Mara woke. Wrenfield was quiet.')
    const para = s.doc().documents[s.d2]!.content!.content![0]!.content!
    expect(para[1]).toEqual({ type: 'text', text: 'Mara', marks: [{ type: 'bold' }] })
    expect(para[3]!.type).toBe('mention')
    // Word counts follow.
    expect(s.doc().documents[s.d1]!.words).toBe(6)
    // Outside the story, untouched.
    expect(text(s.doc(), s.notes)).toBe('Ask about Wren.')
  })

  it('replaces only the chosen matches', () => {
    const s = setup()
    const groups = findInWriting(s.doc(), 'wren', { storyId: s.storyId })
    const second = groups[0]!.documents[0]!.matches[1]!
    s.apply(
      replaceInWriting(
        s.doc(),
        'wren',
        'Mara',
        { storyId: s.storyId },
        s.ctx,
        new Set([second.id]),
      ),
    )
    expect(text(s.doc(), s.d1)).toBe('Wren lit the lamp.\nMara ran.')
    expect(text(s.doc(), s.d3)).toBe('Wren woke. Wrenfield was quiet.')
  })

  it('can replace with nothing, and finds nothing to do when there is no match', () => {
    const s = setup()
    s.apply(replaceInWriting(s.doc(), 'Then ', '', { storyId: s.storyId, matchCase: true }, s.ctx))
    expect(text(s.doc(), s.d2)).toBe('Wren rang it.Wren')
    const para = s.doc().documents[s.d2]!.content!.content![0]!.content!
    expect(para.every((c) => c.type !== 'text' || c.text)).toBe(true)
    expect(replaceInWriting(s.doc(), 'zzz', 'y', {}, s.ctx)).toEqual([])
  })

  it('lists just the first matches when there are very many', () => {
    const s = setup()
    const groups = findInWriting(s.doc(), 'wren', { storyId: s.storyId })
    const two = firstMatches(groups, 2)
    expect(matchCount(two)).toBe(2)
    expect(two).toHaveLength(1)
    expect(matchCount(firstMatches(groups, 99))).toBe(5)
  })
})
