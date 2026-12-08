import { describe, expect, it } from 'vitest'
import { appearancesOf, linkMentions, namesOf } from './appearances'
import { continuityIssues } from './continuity'
import { applyPatches, type SpaceDoc } from './doc'
import { ensureSceneDocument } from './manuscript'
import type { PlanNode, RichContent } from './model/types'
import { createEntity, createProject } from './ops'
import { currentPlan, startPlan, updatePlan } from './plans'
import { fromProse, toPlainText } from './richText'
import { testSpace, typeByKey } from './testing'
import { setContent } from './writing'

const LONG = ' The night was long and the sea was loud against the harbour wall.'.repeat(5)

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = (p: { patches: unknown[] } | unknown[]) => {
    doc = applyPatches(doc, (Array.isArray(p) ? p : p.patches) as never)
  }
  const person = (title: string, aliases?: string[]) => {
    const r = createEntity(doc, { typeId: typeByKey(doc, 'character').id, title }, t.ctx)
    apply(r)
    if (aliases)
      doc = { ...doc, entities: { ...doc.entities, [r.entity.id]: { ...r.entity, aliases } } }
    return r.entity
  }
  const wren = person('Wren Calloway', ['the apprentice'])
  const ferry = person('The Ferryman')
  const will = person('Will Ashby')
  const story = createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)
  apply(story)
  const plan = startPlan(doc, story.project.id, 'blank', t.ctx)
  apply(plan)
  const scene = (id: string, extra: Partial<PlanNode> = {}): PlanNode => ({
    id,
    text: id,
    kind: 'scene',
    children: [],
    ...extra,
  })
  apply(
    updatePlan(
      doc,
      plan.plan.id,
      {
        outline: {
          nodes: [
            {
              id: 'c1',
              text: 'Chapter 1',
              kind: 'chapter',
              children: [scene('s1'), scene('s2', { cast: [wren.id] })],
            },
            {
              id: 'c2',
              text: 'Chapter 2',
              kind: 'chapter',
              children: [scene('s3', { cast: [ferry.id] })],
            },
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
  const d1 = write('s1', {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Wren saw the Ferryman. ' },
          { type: 'mention', attrs: { id: wren.id, label: 'Wren Calloway' } },
          { type: 'text', text: ' ran. You will see, said the apprentice.' },
        ],
      },
    ],
  })
  const d2 = write('s2', fromProse('Will Ashby waited.' + LONG))
  const d3 = write('s3', fromProse('Wren Calloway rowed out.' + LONG))
  return {
    doc: () => doc,
    apply,
    ctx: t.ctx,
    wren,
    ferry,
    will,
    storyId: story.project.id,
    d1,
    d2,
    d3,
  }
}

describe('where an entry turns up in the manuscript (D112)', () => {
  it('goes by its title, other names, an unshared first name, and its title without "The"', () => {
    const s = setup()
    expect(namesOf(s.doc(), s.doc().entities[s.wren.id]!)).toEqual([
      'the apprentice',
      'Wren Calloway',
      'Wren',
    ])
    // "The" is never anyone's first name.
    expect(namesOf(s.doc(), s.ferry)).toEqual(['The Ferryman', 'Ferryman'])
  })

  it('counts mentions and plain names, by chapter, with the last scene it is in', () => {
    const s = setup()
    const [a] = appearancesOf(s.doc(), s.wren.id)
    // Scene 1: "Wren", the mention, "the apprentice". Scene 3: "Wren Calloway" (counted once).
    expect(a!.total).toBe(4)
    expect(a!.plain).toBe(3)
    expect(a!.chapters).toBe(2)
    expect(a!.scenes.map((x) => x.ref.number)).toEqual([1, 3])
    expect(a!.lastSeen!.chapter).toBe('Chapter 2')
    // "will" the word isn't Will Ashby; capitals count.
    expect(appearancesOf(s.doc(), s.will.id)[0]!.scenes.map((x) => x.ref.number)).toEqual([2])
    expect(appearancesOf(s.doc(), s.ferry.id)[0]!.total).toBe(1)
  })

  it('links plain names as mentions that keep the words as written', () => {
    const s = setup()
    const patches = linkMentions(s.doc(), s.wren.id, s.ctx)
    expect(patches).toHaveLength(2)
    s.apply(patches)
    const para = s.doc().documents[s.d1]!.content!.content![0]!.content!
    expect(para[0]).toMatchObject({ type: 'mention', attrs: { id: s.wren.id, shown: 'Wren' } })
    expect(toPlainText(s.doc().documents[s.d1]!.content!)).toBe(
      'Wren saw the Ferryman. Wren Calloway ran. You will see, said the apprentice.',
    )
    // Words stay the same; now they're all mentions.
    expect(s.doc().documents[s.d1]!.words).toBe(13)
    expect(appearancesOf(s.doc(), s.wren.id)[0]!.plain).toBe(0)
    const d3 = s.doc().documents[s.d3]!.content!.content![0]!.content![0]!
    expect(d3).toMatchObject({ type: 'mention', attrs: { shown: null } })
    expect(linkMentions(s.doc(), s.wren.id, s.ctx)).toEqual([])
  })

  it('checks the writing against each scene’s cast', () => {
    const s = setup()
    const plan = currentPlan(s.doc(), s.storyId)!
    const ids = continuityIssues(s.doc(), plan)
      .filter((i) => /unlisted|unnamed/.test(i.id))
      .map((i) => [i.id.split(':')[0], i.text])
    expect(ids).toEqual([
      // Scene 2 has a cast (Wren) but names Will; Wren isn't named there.
      ['unlisted', 'Will Ashby is named in the writing of scene 2, but isn’t in its cast.'],
      ['unlisted', 'Wren Calloway is named in the writing of scene 3, but isn’t in its cast.'],
      ['unnamed', 'Wren Calloway is in the cast of scene 2, but never named in its writing.'],
      ['unnamed', 'The Ferryman is in the cast of scene 3, but never named in its writing.'],
    ])
  })
})
