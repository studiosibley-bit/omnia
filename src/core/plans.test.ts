import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { mentionToken } from './mentions'
import type { PlanNode, StoryPlan } from './model/types'
import { createEntity, createProject } from './ops'
import type { Patch } from './patch'
import * as plans from './plans'
import { STRUCTURES } from './structures'
import { testSpace, typeByKey } from './testing'

function setup(structure: Parameters<typeof plans.startPlan>[2] = 'three-act') {
  const t = testSpace('story')
  let doc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const story = apply(createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)).project
  const started = apply(plans.startPlan(doc, story.id, structure, t.ctx))
  const plan = () => doc.plans[started.plan.id]!
  const edit = (changes: plans.PlanChanges) =>
    apply(plans.updatePlan(doc, started.plan.id, changes, t.ctx))
  const entry = (title: string, key = 'character') =>
    apply(createEntity(doc, { typeId: typeByKey(doc, key).id, title }, t.ctx)).entity
  return { ...t, doc: () => doc as SpaceDoc, apply, story, plan, edit, entry }
}

const line = (id: string, text: string, extra: Partial<PlanNode> = {}): PlanNode => ({
  id,
  text,
  children: [],
  ...extra,
})

describe('starting a plan', () => {
  it('lays out the chosen structure as acts and beats with hints, and uses it', () => {
    const s = setup('save-the-cat')
    const acts = s.plan().outline.nodes
    expect(acts.map((a) => a.kind)).toEqual(['act', 'act', 'act'])
    const beats = acts.flatMap((a) => a.children)
    expect(beats).toHaveLength(15)
    expect(beats.every((b) => b.kind === 'beat' && b.hint)).toBe(true)
    expect(s.doc().projects[s.story.id]!.planId).toBe(s.plan().id)
    expect(plans.currentPlan(s.doc(), s.story.id)?.id).toBe(s.plan().id)
  })

  it('every structure is well-formed; blank starts empty', () => {
    for (const st of STRUCTURES) {
      const s = setup(st.key)
      expect(s.plan().outline.nodes).toHaveLength(st.acts.length)
      expect(plans.normalizeOutline(s.plan().outline)).toBe(s.plan().outline)
    }
  })
})

describe('kinds stay sensible as you type and move lines', () => {
  it('a new line takes its neighbour’s kind; lines nested under scenes become notes', () => {
    const o = plans.normalizeOutline({
      nodes: [
        line('a', 'Act 1', {
          kind: 'act',
          children: [
            line('s1', 'Wick at dawn', { kind: 'scene', children: [line('n1', 'smell of oil')] }),
            line('s2', 'new line'), // typed after a scene
          ],
        }),
        line('x', 'typed at the top'), // after an act
      ],
    })
    const [act, top] = o.nodes
    expect(act!.children.map((c) => c.kind)).toEqual(['scene', 'scene'])
    expect(act!.children[0]!.children[0]!.kind).toBe('note')
    expect(top!.kind).toBe('act')
  })

  it('units nest freely; one inside its own kind steps down; scenes only hold notes', () => {
    const o = plans.normalizeOutline({
      nodes: [
        line('a', 'Act 1', { kind: 'act', children: [line('a2', 'Act 2', { kind: 'act' })] }),
        line('b', 'Beat', { kind: 'beat', children: [line('c', 'Chapter', { kind: 'chapter' })] }),
        line('p', 'Part', {
          kind: 'part',
          children: [line('q', 'Act', { kind: 'act' }), line('e', 'Ep', { kind: 'episode' })],
        }),
        line('s', 'Scene', { kind: 'scene', children: [line('x', 'Act?', { kind: 'act' })] }),
      ],
    })
    expect(o.nodes[0]!.children[0]!.kind).toBe('beat') // act in act → beat
    expect(o.nodes[1]!.children[0]!.kind).toBe('chapter') // chapter in a beat is fine now
    expect(o.nodes[2]!.children.map((c) => c.kind)).toEqual(['act', 'episode'])
    expect(o.nodes[3]!.children[0]!.kind).toBe('note')
  })

  it('a story can rename units and add its own', () => {
    const plan = {
      units: [
        { key: 'chapter', label: 'Issue' },
        { key: 'episode', label: 'Episode' },
      ],
    }
    expect(plans.unitLabel(plan, 'chapter')).toBe('Issue')
    expect(plans.unitLabel(plan, 'episode')).toBe('Episode')
    expect(plans.allowedKinds(null, plan)).toContain('episode')
    expect(plans.allowedKinds('scene', plan)).toEqual(['note'])
  })

  it('numbers scenes inside parts and custom units', () => {
    const o = plans.normalizeOutline({
      nodes: [
        line('p', 'Part One', {
          kind: 'part',
          children: [
            line('a', 'Act 1', {
              kind: 'act',
              children: [
                line('c', 'Ch 1', {
                  kind: 'chapter',
                  children: [line('s', 'S', { kind: 'scene' })],
                }),
              ],
            }),
          ],
        }),
      ],
    })
    const [ref] = plans.scenesInOrder(o)
    expect([ref!.number, ref!.act?.text, ref!.group?.text]).toEqual([1, 'Act 1', 'Ch 1'])
  })

  it('moves a scene between beats (the corkboard), never inside itself', () => {
    const s = setup()
    const [act1, act2] = s.plan().outline.nodes
    const scene = line('sc', 'The bell goes quiet', { kind: 'scene' })
    let o = plans.appendScene(s.plan().outline, act1!.children[0]!.id, scene)
    expect(plans.findPlanNode(o.nodes[0]!.children[0]!.children, 'sc')).toBeDefined()
    o = plans.moveNodeTo(o, 'sc', act2!.children[1]!.id, 0)
    expect(o.nodes[1]!.children[1]!.children.map((c) => c.id)).toEqual(['sc'])
    expect(o.nodes[0]!.children[0]!.children).toHaveLength(0)
    expect(plans.moveNodeTo(o, act2!.id, act2!.children[0]!.id, 0)).toBe(o)
  })

  it('numbers scenes in reading order with their act and beat', () => {
    const s = setup()
    const beat = s.plan().outline.nodes[0]!.children[1]!
    let o = plans.appendScene(s.plan().outline, beat.id, line('s1', 'One'))
    o = plans.appendScene(o, s.plan().outline.nodes[2]!.id, line('s2', 'Two'))
    const refs = plans.scenesInOrder(o)
    expect(refs.map((r) => [r.number, r.scene.text, r.act?.text, r.group?.text ?? null])).toEqual([
      [1, 'One', 'Act 1 — Setup', 'Inciting incident'],
      [2, 'Two', 'Act 3 — Resolution', null],
    ])
  })
})

describe('threads, clues and arcs', () => {
  it('threads tag scenes; removing one untags them', () => {
    const s = setup()
    const { thread, threads } = plans.addThread(s.plan(), 'The romance', () => 't1')
    const beat = s.plan().outline.nodes[0]!.children[0]!
    const outline = plans.appendScene(
      s.plan().outline,
      beat.id,
      line('sc', 'First meeting', { threads: [thread.id] }),
    )
    s.edit({ threads, outline })
    expect(plans.scenesInThread(s.plan(), 't1').map((r) => r.scene.text)).toEqual(['First meeting'])
    s.edit(plans.removeThread(s.plan(), 't1'))
    expect(s.plan().threads).toHaveLength(0)
    expect(plans.findPlanNode(s.plan().outline.nodes, 'sc')!.threads).toEqual([])
  })

  it('clues know whether they are planted, paid off, or out of order', () => {
    const s = setup('blank')
    s.edit({
      outline: {
        nodes: [line('a', 'Early', { kind: 'scene' }), line('b', 'Late', { kind: 'scene' })],
      },
      clues: [
        { id: 'c1', text: 'The cracked lens', plantedIn: 'a', revealedIn: 'b' },
        { id: 'c2', text: 'Salt on the stairs', plantedIn: 'a', revealedIn: null },
        { id: 'c3', text: 'The letter', plantedIn: 'b', revealedIn: 'a' },
        { id: 'c4', text: 'Unused idea', plantedIn: null, revealedIn: null },
      ],
    })
    expect(plans.clueStatus(s.plan()).map((c) => c.state)).toEqual([
      'paid off',
      'open',
      'out of order',
      'not planted',
    ])
  })

  it('arc moments follow story order and drop out with their scene', () => {
    const s = setup('blank')
    const maren = s.entry('Maren')
    const arc = plans.newArc(maren.id, () => 'arc')
    arc.moments = [
      { id: 'm2', sceneId: 'b', text: 'Lets Ilse in' },
      { id: 'm1', sceneId: 'a', text: 'Refuses help' },
      { id: 'm3', sceneId: 'gone', text: 'Cut scene' },
    ]
    s.edit({
      outline: {
        nodes: [line('a', 'One', { kind: 'scene' }), line('b', 'Two', { kind: 'scene' })],
      },
      arcs: [arc],
    })
    expect(plans.arcMoments(s.plan(), s.plan().arcs[0]!).map((m) => m.moment.text)).toEqual([
      'Refuses help',
      'Lets Ilse in',
    ])
  })
})

describe('versions (try alternatives)', () => {
  it('a copy is fully independent, keeps threads/clues/arcs pointing at its own scenes, and becomes current', () => {
    const s = setup('blank')
    const maren = s.entry('Maren')
    s.edit({
      outline: { nodes: [line('a', 'One', { kind: 'scene', threads: ['t'] })] },
      threads: [{ id: 't', name: 'Romance', color: 'rose' }],
      clues: [{ id: 'c', text: 'Lens', plantedIn: 'a', revealedIn: null }],
      arcs: [
        {
          id: 'r',
          entityId: maren.id,
          start: 'Alone',
          end: '',
          moments: [{ id: 'm', sceneId: 'a', text: 'x' }],
        },
      ],
    })
    const original = s.plan()
    const copy = s.apply(plans.duplicatePlan(s.doc(), original.id, 'Darker ending', s.ctx)).plan
    expect(plans.currentPlan(s.doc(), s.story.id)?.id).toBe(copy.id)
    const scene = copy.outline.nodes[0]!
    expect(scene.id).not.toBe('a')
    expect(scene.threads).toEqual([copy.threads[0]!.id])
    expect(copy.clues[0]!.plantedIn).toBe(scene.id)
    expect(copy.arcs[0]!.moments[0]!.sceneId).toBe(scene.id)
    expect(copy.arcs[0]!.entityId).toBe(maren.id)
    // The original is untouched.
    expect(s.doc().plans[original.id]).toEqual(original)

    s.apply(plans.switchPlan(s.doc(), original.id, s.ctx))
    expect(plans.currentPlan(s.doc(), s.story.id)?.id).toBe(original.id)
    s.apply(plans.trashPlan(s.doc(), original.id, s.ctx))
    expect(plans.currentPlan(s.doc(), s.story.id)?.id).toBe(copy.id)
    expect(plans.plansOf(s.doc(), s.story.id)).toHaveLength(1)
  })
})

describe('entries in scenes', () => {
  it('finds the scenes an entry is in: point of view, place, cast or mentioned', () => {
    const s = setup('blank')
    const maren = s.entry('Maren')
    const ilse = s.entry('Ilse')
    const light = s.entry('The Gullet Light', 'location')
    s.edit({
      outline: {
        nodes: [
          line('a', 'Dawn', { kind: 'scene', povId: maren.id, placeId: light.id }),
          line('b', `${mentionToken(ilse.id, 'Ilse')} arrives`, { kind: 'scene' }),
          line('c', 'Storm', {
            kind: 'scene',
            cast: [maren.id],
            children: [line('n', `ask ${mentionToken(ilse.id, 'Ilse')}`)],
          }),
        ],
      },
    })
    const titles = (id: string) => plans.scenesWithEntity(s.doc(), id).map((x) => x.ref.scene.text)
    expect(titles(maren.id)).toEqual(['Dawn', 'Storm'])
    expect(titles(ilse.id)).toEqual(['@[Ilse](' + ilse.id + ') arrives', 'Storm'])
    expect(titles(light.id)).toEqual(['Dawn'])
  })
})

// Keeps the helper type honest.
void (null as unknown as StoryPlan)

describe('templates saved from a plan', () => {
  it('keep the units, titles, hints and unit names — not scenes — and start new plans', () => {
    const s = setup('three-act')
    // Make it this story's own: rename chapters, add an Episode unit, nest a Part.
    s.edit(
      plans.setUnits([
        { key: 'chapter', label: 'Issue' },
        { key: 'u-ep', label: 'Episode' },
      ]),
    )
    const nodes = s.plan().outline.nodes
    s.edit({
      outline: {
        nodes: [
          line('p', 'Part One', { kind: 'part', children: [nodes[0]!] }),
          ...nodes.slice(1),
          line('sc', 'A scene', { kind: 'scene' }),
        ],
      },
    })
    const f = plans.frameworkFromPlan(s.plan(), 'Our shape', 'For serials', 'saved-1')
    expect(f.nodes.map((n) => n.title)).toEqual([
      'Part One',
      'Act 2 — Confrontation',
      'Act 3 — Resolution',
    ])
    expect(f.nodes.some((n) => n.title === 'A scene')).toBe(false)
    s.apply(plans.saveFramework(s.doc(), f, s.ctx))
    expect(s.doc().space.frameworks?.map((x) => x.name)).toEqual(['Our shape'])

    const other = s.apply(
      createProject(s.doc(), { title: 'Book two', kind: 'novel' }, s.ctx),
    ).project
    const started = s.apply(plans.startPlan(s.doc(), other.id, 'saved-1', s.ctx))
    expect(started.plan.outline.nodes[0]!.kind).toBe('part')
    expect(started.plan.outline.nodes[0]!.children[0]!.text).toBe('Act 1 — Setup')
    expect(plans.unitLabel(started.plan, 'chapter')).toBe('Issue')

    s.apply(plans.removeFramework(s.doc(), 'saved-1', s.ctx))
    expect(s.doc().space.frameworks).toEqual([])
  })

  it('five-act and seven-point are offered', () => {
    expect(STRUCTURES.map((x) => x.key)).toEqual(
      expect.arrayContaining(['five-act', 'seven-point']),
    )
  })
})

describe('the story at a glance', () => {
  it('counts scenes by progress, units, and who/where the scenes involve', () => {
    const s = setup('three-act')
    const maren = s.entry('Maren')
    const light = s.entry('The Light', 'location')
    const [act1] = s.plan().outline.nodes
    const beat = act1!.children[0]!
    let o = plans.appendScene(
      s.plan().outline,
      beat.id,
      line('s1', 'Dawn', { kind: 'scene', povId: maren.id, placeId: light.id, status: 'done' }),
    )
    o = plans.appendScene(
      o,
      beat.id,
      line('s2', `Night with ${mentionToken(maren.id, 'Maren')}`, { kind: 'scene' }),
    )
    s.edit({ outline: o })
    const st = plans.storyStats(s.plan())
    expect(st.scenes).toBe(2)
    expect(st.byStatus).toEqual({ idea: 1, drafted: 0, done: 1 })
    expect(st.units.map((u) => [u.label, u.count])).toEqual([
      ['Act', 3],
      ['Beat', 8],
    ])
    expect(st.entries.find((e) => e.id === maren.id)).toMatchObject({ scenes: 2, pov: 1 })
    expect(st.entries.find((e) => e.id === light.id)).toMatchObject({ scenes: 1, place: 1 })
  })
})

describe('each part’s workspace', () => {
  it('connections read from both ends, and follow a variation’s copies', () => {
    const s = setup('three-act')
    const [act1, act2] = s.plan().outline.nodes
    let o = plans.setNodeFields(s.plan().outline, act1!.id, {
      links: [{ id: 'l1', toId: act2!.id, kind: 'foreshadows' }],
      purpose: 'Set the hook',
      extra: { f1: 'Grim' },
    })
    s.edit({ outline: o, fields: [{ id: 'f1', label: 'Mood' }] })
    expect(plans.elementLinks(s.plan(), act1!.id).map((l) => l.kind)).toEqual(['foreshadows'])
    expect(plans.elementLinks(s.plan(), act2!.id).map((l) => [l.kind, l.other.id])).toEqual([
      ['foreshadowed by', act1!.id],
    ])
    const copy = s.apply(plans.duplicatePlan(s.doc(), s.plan().id, 'Variation', s.ctx)).plan
    const [c1, c2] = copy.outline.nodes
    expect(c1!.links!.map((l) => l.toId)).toEqual([c2!.id])
    expect(c1!.purpose).toBe('Set the hook')
    expect(copy.fields).toEqual([{ id: 'f1', label: 'Mood' }])
    o = plans.removeElementLink(s.plan().outline, act1!.id, 'l1')
    s.edit({ outline: o })
    expect(plans.elementLinks(s.plan(), act2!.id)).toEqual([])
  })

  it('a unit’s scenes, in order', () => {
    const s = setup('three-act')
    const beat = s.plan().outline.nodes[0]!.children[1]!
    const o = plans.appendScene(s.plan().outline, beat.id, line('x', 'X', { kind: 'scene' }))
    s.edit({ outline: o })
    expect(plans.scenesWithin(s.plan().outline.nodes[0]!).map((n) => n.id)).toEqual(['x'])
  })
})

describe('progress and words (D52)', () => {
  it('counts a done scene fully and a drafted one half', () => {
    expect(plans.storyProgress({ scenes: 4, byStatus: { done: 2, drafted: 1, idea: 1 } })).toBe(63)
    expect(plans.storyProgress({ scenes: 0, byStatus: { done: 0, drafted: 0, idea: 0 } })).toBe(0)
  })
  it('counts words, with mentions as their name', () => {
    expect(plans.wordCount('  It was @[Maren Ashvale](e1) again. ')).toBe(5)
    expect(plans.wordCount('')).toBe(0)
    expect(plans.wordCount(undefined)).toBe(0)
  })
})

describe('arcs and subplots (D53)', () => {
  function story() {
    const s = setup('blank')
    const maren = s.entry('Maren')
    const tam = s.entry('Tam')
    s.edit({
      outline: {
        nodes: [
          line('s1', 'Rows out', { kind: 'scene', cast: [maren.id], threads: ['t1'] }),
          line('s2', 'Bell quiet', { kind: 'scene', cast: [tam.id], threads: ['t1', 't2'] }),
          line('s3', 'Storm', { kind: 'scene', povId: maren.id, threads: ['t2'] }),
        ],
      },
      threads: [
        { id: 't1', name: 'Mystery', color: 'blue' },
        { id: 't2', name: 'Romance', color: 'rose' },
      ],
      arcs: [
        {
          id: 'a1',
          entityId: maren.id,
          start: '',
          end: '',
          moments: [
            { id: 'm2', sceneId: 's3', text: 'Gives up', shift: -1 },
            { id: 'm1', sceneId: 's1', text: 'Leaves' },
          ],
        },
      ],
    })
    return { ...s, maren, tam }
  }

  it('walks a journey in story order, levelling up or down', () => {
    const s = story()
    const j = plans.arcJourney(s.plan(), s.plan().arcs[0]!)
    expect(j.map((m) => [m.moment.text, m.level])).toEqual([
      ['Leaves', 1],
      ['Gives up', 0],
    ])
  })

  it('knows where someone appears', () => {
    const s = story()
    expect(plans.presence(s.plan(), s.maren.id).map((r) => r.number)).toEqual([1, 3])
  })

  it('weaves subplots against scenes and finds where they cross', () => {
    const s = story()
    const weave = plans.threadWeave(s.plan())
    expect(weave.rows.map((r) => r.cells)).toEqual([
      [true, true, false],
      [false, true, true],
    ])
    const crossings = plans.threadCrossings(s.plan())
    expect(crossings).toHaveLength(1)
    expect(crossings[0]!.scenes.map((r) => r.number)).toEqual([2])
    expect(
      plans
        .threadCast(s.plan(), 't2')
        .map((c) => c.id)
        .sort(),
    ).toEqual([s.maren.id, s.tam.id].sort())
    const next = plans.toggleThreadScene(s.plan().outline, 's3', 't1')
    expect(plans.findPlanNode(next.nodes, 's3')!.threads).toEqual(['t2', 't1'])
  })
})

describe('not placed yet (D66)', () => {
  it('notes things down, edits and reorders them, and places one as a scene with its notes', () => {
    const s = setup()
    s.edit(plans.addUnplaced(s.plan(), 'Maren learns the truth\n', 'u1'))
    s.edit(plans.addUnplaced(s.plan(), 'The bridge falls', 'u2'))
    expect(plans.unplacedOf(s.plan()).map((n) => n.text)).toEqual([
      'Maren learns the truth',
      'The bridge falls',
    ])
    s.edit(plans.setPlanNodeFields(s.plan(), 'u1', { summary: 'Before the storm' }))
    s.edit(plans.moveUnplaced(s.plan(), 'u2', -1))
    expect(plans.unplacedOf(s.plan()).map((n) => n.id)).toEqual(['u2', 'u1'])
    // Not in the story yet: no scene numbers, no stats.
    expect(plans.scenesInOrder(s.plan().outline).some((r) => r.scene.id === 'u1')).toBe(false)
    expect(plans.findInPlan(s.plan(), 'u1')?.summary).toBe('Before the storm')

    const act2 = s.plan().outline.nodes[1]!
    s.edit(plans.placeUnplaced(s.plan(), 'u1', act2.id))
    const placed = plans.findPlanNode(s.plan().outline.nodes, 'u1')!
    expect(placed).toMatchObject({ kind: 'scene', summary: 'Before the storm' })
    expect(s.plan().outline.nodes[1]!.children.at(-1)!.id).toBe('u1')
    expect(plans.unplacedOf(s.plan()).map((n) => n.id)).toEqual(['u2'])

    // Not sure after all: back to the list, nothing lost.
    s.edit(plans.unplaceScene(s.plan(), 'u1'))
    expect(plans.findPlanNode(s.plan().outline.nodes, 'u1')).toBeUndefined()
    expect(plans.unplacedOf(s.plan()).at(-1)).toMatchObject({
      id: 'u1',
      summary: 'Before the storm',
    })
    expect(() => plans.unplaceScene(s.plan(), act2.id)).toThrow()

    s.edit(plans.removeUnplaced(s.plan(), 'u2'))
    expect(plans.unplacedOf(s.plan()).map((n) => n.id)).toEqual(['u1'])
  })

  it('a variation keeps its own copy of the list', () => {
    const s = setup()
    s.edit(plans.addUnplaced(s.plan(), 'A wedding', 'u1'))
    const copy = s.apply(plans.duplicatePlan(s.doc(), s.plan().id, 'Variation', s.ctx)).plan
    expect(copy.unplaced).toHaveLength(1)
    expect(copy.unplaced![0]!.id).not.toBe('u1')
    expect(copy.unplaced![0]!.text).toBe('A wedding')
  })
})
