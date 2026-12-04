import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { manuscriptDocument } from './manuscript'
import { createProject } from './ops'
import type { Patch } from './patch'
import { testSpace } from './testing'
import {
  commonSetup,
  createDocument,
  pageSetupOf,
  setPageSetup,
  setupStoryOf,
  storySetup,
  updateDocument,
} from './writing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  return { ...t, doc: () => doc, apply }
}

describe('one page setup per story (audit R3, D77)', () => {
  it('scenes of a story share paper and type; view and width stay their own', () => {
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Wren', kind: 'novel' }, s.ctx)).project
    const add = (title: string) =>
      s.apply(createDocument(s.doc(), { title, kind: 'novel', projectId: story.id }, s.ctx))
        .document
    const a = add('One')
    const b = add('Two')
    s.apply(setPageSetup(s.doc(), a.id, { font: 'garamond', size: 13, view: 'page' }, s.ctx))

    expect(s.doc().projects[story.id]!.writing).toMatchObject({ font: 'garamond', size: 13 })
    expect(s.doc().projects[story.id]!.writing!.view).toBeUndefined()
    expect(pageSetupOf(s.doc(), s.doc().documents[b.id]!)).toMatchObject({
      font: 'garamond',
      size: 13,
    })
    // The view is only the first scene's.
    expect(pageSetupOf(s.doc(), s.doc().documents[a.id]!).view).toBe('page')
    expect(pageSetupOf(s.doc(), s.doc().documents[b.id]!).view).not.toBe('page')
  })

  it('a story never set up uses what most of its scenes use, without changing them', () => {
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Wren', kind: 'novel' }, s.ctx)).project
    const ids = ['a', 'b', 'c'].map(
      (title) =>
        s.apply(createDocument(s.doc(), { title, kind: 'novel', projectId: story.id }, s.ctx))
          .document.id,
    )
    s.apply(updateDocument(s.doc(), ids[0]!, { settings: { page: 'a5', view: 'page' } }, s.ctx))
    s.apply(updateDocument(s.doc(), ids[1]!, { settings: { page: 'a4' } }, s.ctx))
    s.apply(updateDocument(s.doc(), ids[2]!, { settings: { page: 'a4', width: 'narrow' } }, s.ctx))
    expect(storySetup(s.doc(), s.doc().projects[story.id]!)).toEqual({ page: 'a4' })
    expect(pageSetupOf(s.doc(), s.doc().documents[ids[0]!]!)).toMatchObject({
      page: 'a4',
      view: 'page',
    })
    // The scene's own settings are left as they were.
    expect(s.doc().documents[ids[0]!]!.settings).toEqual({ page: 'a5', view: 'page' })
    // Changing one thing keeps the rest of the story's setup.
    s.apply(setPageSetup(s.doc(), ids[0]!, { header: 'WREN' }, s.ctx))
    expect(s.doc().projects[story.id]!.writing).toEqual({ page: 'a4', header: 'WREN' })
  })

  it('stand-alone writing, planning projects and a different sort of writing keep their own', () => {
    const s = setup()
    const novel = s.apply(createProject(s.doc(), { title: 'Wren', kind: 'novel' }, s.ctx)).project
    const plan = s.apply(createProject(s.doc(), { title: 'Q3', kind: 'plan' }, s.ctx)).project
    const alone = s.apply(createDocument(s.doc(), { title: 'x', kind: 'essay' }, s.ctx)).document
    const memo = s.apply(
      createDocument(s.doc(), { title: 'm', kind: 'custom', projectId: plan.id }, s.ctx),
    ).document
    const script = s.apply(
      createDocument(s.doc(), { title: 's', kind: 'screenplay', projectId: novel.id }, s.ctx),
    ).document
    expect(setupStoryOf(s.doc(), alone)).toBeUndefined()
    expect(setupStoryOf(s.doc(), memo)).toBeUndefined()
    expect(setupStoryOf(s.doc(), script)).toBeUndefined()
    s.apply(setPageSetup(s.doc(), memo.id, { font: 'garamond' }, s.ctx))
    expect(s.doc().documents[memo.id]!.settings).toMatchObject({ font: 'garamond' })
    expect(s.doc().projects[plan.id]!.writing).toBeUndefined()
  })

  it('counts scenes with no settings of their own', () => {
    expect(commonSetup([{}, {}, { settings: { page: 'a4' } }])).toEqual({})
  })

  it('the whole-story export uses the story setup when given', () => {
    const outline = { nodes: [{ id: 'a', kind: 'scene', text: 'a', children: [] }] }
    const docs = new Map([['a', { content: null, settings: { page: 'a5' } }]]) as never
    const whole = manuscriptDocument(
      { outline } as never,
      'Wren',
      'novel',
      { setup: { page: 'a4' } },
      docs,
    )
    expect(whole.settings).toEqual({ page: 'a4' })
  })
})
