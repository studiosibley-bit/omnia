import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import {
  ensureSceneDocument,
  exportManuscript,
  liftDrafts,
  manuscriptSections,
  manuscriptWords,
  markSceneDrafted,
  renameSceneDocument,
  sceneDocuments,
  spaceWords,
  storyWritingKind,
  titleOf,
  wordsPerHour,
} from './manuscript'
import type { PlanNode, StoryPlan, WritingDoc } from './model/types'
import { createProject } from './ops'
import type { Patch } from './patch'
import { currentPlan, findPlanNode, startPlan, updatePlan } from './plans'
import { fromProse, toPlainText } from './richText'
import { testSpace } from './testing'
import { setContent } from './writing'

let n = 0
const id = () => `r${++n}`
const scene = (sid: string, extra: Partial<PlanNode> = {}): PlanNode => ({
  id: sid,
  text: sid,
  kind: 'scene',
  children: [],
  ...extra,
})
const written = (planNodeId: string, text: string, extra: Partial<WritingDoc> = {}): WritingDoc => {
  const content = fromProse(text)
  return {
    id: `d-${planNodeId}`,
    spaceId: 'sp',
    projectId: 'p',
    parentId: null,
    order: 0,
    role: 'document',
    title: planNodeId,
    kind: 'novel',
    content,
    words: text.split(/\s+/).filter(Boolean).length,
    planNodeId,
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  }
}

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const story = apply(createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)).project
  const plan = apply(startPlan(doc, story.id, 'blank', t.ctx)).plan
  apply(
    updatePlan(
      doc,
      plan.id,
      {
        outline: {
          nodes: [
            {
              id: 'c1',
              text: 'Chapter 1',
              kind: 'chapter',
              children: [scene('s1', { text: 'Arrival' }), scene('s2', { text: 'The bell' })],
            },
          ],
        },
      },
      t.ctx,
    ),
  )
  return { ...t, doc: () => doc, apply, story }
}

describe('the manuscript (D55 → D69)', () => {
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
              children: [scene('s1'), scene('s2')],
            },
          ],
        } as PlanNode,
      ],
    },
  }
  const docs = new Map([
    ['s1', written('s1', 'It was cold.\n\nThe lamp hummed.')],
    ['s2', written('s2', 'Morning came.')],
  ])

  it('reads each scene’s document in order with headings, counts words and exports', () => {
    expect(manuscriptSections(plan, docs).map((s) => s.headings.map((h) => h.text))).toEqual([
      ['Act One', 'Chapter 1'],
      [],
    ])
    expect(manuscriptWords(plan, docs)).toBe(8)
    expect(exportManuscript(plan, 'The Light', 'md', {}, docs)).toBe(
      '# The Light\n\n## Act One\n\n### Chapter 1\n\nIt was cold.\n\nThe lamp hummed.\n\n\\* \\* \\*\n\nMorning came.\n',
    )
    const html = exportManuscript(plan, 'The <Light>', 'html', { sceneTitles: true }, docs)
    expect(html).toContain('<h1>The &lt;Light&gt;</h1>')
    expect(html).toContain('<h4>s1</h4>')
    expect(html).toContain('<p>It was cold.</p>')
    expect(exportManuscript(plan, 'T', 'txt', {}, docs)).toContain('ACT ONE')
  })

  it('opens a document for a scene once, named after the scene; renaming renames the scene', () => {
    const s = setup()
    const { document } = s.apply(ensureSceneDocument(s.doc(), s.story.id, 's1', s.ctx))
    expect(document).toMatchObject({ projectId: s.story.id, planNodeId: 's1', kind: 'novel' })
    expect(ensureSceneDocument(s.doc(), s.story.id, 's1', s.ctx).patches).toEqual([])
    expect(sceneDocuments(s.doc()).get('s1')?.id).toBe(document.id)
    s.apply(renameSceneDocument(s.doc(), document.id, 'Coming home', s.ctx))
    const plan = currentPlan(s.doc(), s.story.id)!
    expect(findPlanNode(plan.outline.nodes, 's1')!.text).toBe('Coming home')
    expect(titleOf(s.doc(), s.doc().documents[document.id]!)).toBe('Coming home')
  })

  it('marks an idea scene drafted once its document has words', () => {
    const s = setup()
    const { document } = s.apply(ensureSceneDocument(s.doc(), s.story.id, 's2', s.ctx))
    expect(markSceneDrafted(s.doc(), document.id, 0, s.ctx)).toEqual([])
    s.apply(setContent(s.doc(), document.id, fromProse('The bell rang.'), s.ctx))
    s.apply(markSceneDrafted(s.doc(), document.id, 3, s.ctx))
    expect(findPlanNode(currentPlan(s.doc(), s.story.id)!.outline.nodes, 's2')!.status).toBe(
      'drafted',
    )
  })

  it('moves old drafts and their versions into documents, losing nothing', () => {
    const plans = [
      {
        id: 'v1',
        projectId: 'p',
        outline: {
          nodes: [
            {
              id: 'c1',
              text: 'Ch',
              kind: 'chapter',
              children: [
                scene('s1', {
                  text: 'Arrival',
                  draft: 'One two.\n\nThree.',
                  draftAt: 500,
                  revisions: [
                    { id: 'x', at: 100, text: 'One.' },
                    { id: 'y', at: 200, text: 'One two.', note: 'Better' },
                  ],
                }),
                scene('s2', { draft: '' }),
              ],
            },
          ],
        },
        unplaced: [scene('u1', { draft: 'Later words' })],
      },
    ] as unknown as StoryPlan[]
    const out = liftDrafts('sp', plans, { p: { kind: 'screenplay' } }, [], id, 1000)
    expect(out.documents.map((d) => [d.planNodeId, d.title, d.words, d.kind])).toEqual([
      ['s1', 'Arrival', 3, 'screenplay'],
      ['u1', 'u1', 2, 'screenplay'],
    ])
    expect(toPlainText(out.documents[0]!.content)).toBe('One two.\nThree.')
    expect(out.documents[0]).toMatchObject({ createdAt: 100, updatedAt: 500 })
    expect(out.revisions.map((r) => [toPlainText(r.content), r.label, r.auto])).toEqual([
      ['One.', undefined, true],
      ['One two.', 'Better', undefined],
    ])
    // The drafts are off the plan now; the scenes are untouched otherwise.
    const s1 = findPlanNode(out.plans[0]!.outline.nodes, 's1')!
    expect(s1.draft).toBeUndefined()
    expect(s1.revisions).toBeUndefined()
    expect(s1.text).toBe('Arrival')
    expect(out.plans[0]!.unplaced![0]!.draft).toBeUndefined()
    // Scenes that already have a document keep it; nothing to do the second time.
    const again = liftDrafts('sp', out.plans, { p: { kind: 'novel' } }, out.documents, id, 1000)
    expect(again).toEqual({ plans: [], documents: [], revisions: [] })
    expect(storyWritingKind('series')).toBe('tv')
  })
})

describe('writing sprints (D56 → D69)', () => {
  it('counts every word written in a space’s documents, and the pace', () => {
    expect(
      spaceWords({
        documents: {
          a: written('s1', 'one two three'),
          b: written('s2', 'four'),
          gone: written('s3', 'five six', { deletedAt: 1 }),
          tpl: written('s4', 'seven', { template: true }),
        },
      }),
    ).toBe(4)
    expect(wordsPerHour({ minutes: 15, words: 250 })).toBe(1000)
  })
})
