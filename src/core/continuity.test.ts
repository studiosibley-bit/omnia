import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import type { PlanNode } from './model/types'
import { continuityIssues } from './continuity'
import { createEntity, createProject, trashEntity } from './ops'
import type { Patch } from './patch'
import { startPlan, updatePlan } from './plans'
import { testSpace, typeByKey } from './testing'

const scene = (id: string, extra: Partial<PlanNode> = {}): PlanNode => ({
  id,
  text: id,
  kind: 'scene',
  children: [],
  ...extra,
})

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const story = apply(createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)).project
  const plan = apply(startPlan(doc, story.id, 'blank', t.ctx)).plan
  const person = (title: string) =>
    apply(createEntity(doc, { typeId: typeByKey(doc, 'character').id, title }, t.ctx)).entity
  const place = (title: string) =>
    apply(createEntity(doc, { typeId: typeByKey(doc, 'location').id, title }, t.ctx)).entity
  return { ...t, doc: () => doc, apply, plan, person, place }
}

describe('continuity checks (D55)', () => {
  it('finds clue, time, people, subplot and structure issues', () => {
    const s = setup()
    const maren = s.person('Maren')
    const tam = s.person('Tam')
    const light = s.place('The Light')
    const town = s.place('Saltmere')
    s.apply(
      updatePlan(
        s.doc(),
        s.plan.id,
        {
          outline: {
            nodes: [
              {
                id: 'a1',
                text: 'Act 1',
                kind: 'act',
                children: [
                  scene('s1', {
                    when: 'Day 2',
                    placeId: light.id,
                    cast: [maren.id],
                    povId: maren.id,
                    threads: ['t1'],
                  }),
                  scene('s2', { when: 'Day 2', placeId: town.id, cast: [maren.id], povId: tam.id }),
                  scene('s3', { when: 'Long ago', placeId: town.id, povId: tam.id }),
                  scene('s4', { placeId: town.id, cast: [tam.id], povId: tam.id }),
                  scene('s5', { povId: tam.id }),
                ],
              },
              { id: 'a2', text: 'Act 2', kind: 'act', children: [] },
            ],
          },
          threads: [
            { id: 't1', name: 'Romance', color: 'rose' },
            { id: 't2', name: 'Feud', color: 'blue' },
          ],
          clues: [
            { id: 'c1', text: 'Cut chain', plantedIn: 's4', revealedIn: 's2' },
            { id: 'c2', text: 'Old names', plantedIn: 's1', revealedIn: null },
            { id: 'c3', text: 'The key', plantedIn: null, revealedIn: 's5' },
          ],
          arcs: [
            {
              id: 'arc',
              entityId: maren.id,
              start: '',
              end: '',
              moments: [{ id: 'm1', sceneId: 's4', text: 'Breaks' }],
            },
          ],
        },
        s.ctx,
      ),
    )
    s.apply(trashEntity(s.doc(), tam.id, s.ctx))
    const ids = continuityIssues(s.doc(), s.doc().plans[s.plan.id]!).map((i) => i.id.split(':')[0])
    expect(ids).toEqual(
      expect.arrayContaining([
        'clue-order',
        'clue-open',
        'clue-unplanted',
        'two-places',
        'time-unordered',
        'arc-absent',
        'missing',
        'thread-fades',
        'thread-empty',
        'empty-parts',
      ]),
    )
    const issues = continuityIssues(s.doc(), s.doc().plans[s.plan.id]!)
    // Problems come first.
    expect(issues[0]!.level).toBe('problem')
    const two = issues.find((i) => i.id.startsWith('two-places'))!
    expect(two.text).toContain('Maren is in two places at once')
    expect(two.scenes.map((r) => r.number)).toEqual([1, 2])
  })

  it('a tidy plan has nothing to report', () => {
    const s = setup()
    s.apply(
      updatePlan(
        s.doc(),
        s.plan.id,
        { outline: { nodes: [scene('s1', { when: 'Day 1' })] } },
        s.ctx,
      ),
    )
    expect(continuityIssues(s.doc(), s.doc().plans[s.plan.id]!)).toEqual([])
  })
})

describe('entries in the Trash (S4, D85)', () => {
  it('names the entry once, with every scene it is still in, and offers to restore it', () => {
    const s = setup()
    const nell = s.person('Nell')
    s.apply(
      updatePlan(
        s.doc(),
        s.plan.id,
        {
          outline: {
            nodes: [
              scene('a', { povId: nell.id, cast: [nell.id] }),
              scene('b', { cast: [nell.id] }),
            ],
          },
        },
        s.ctx,
      ),
    )
    s.apply(trashEntity(s.doc(), nell.id, s.ctx))
    const missing = continuityIssues(s.doc(), s.doc().plans[s.plan.id]!).filter((i) =>
      i.id.startsWith('missing'),
    )
    expect(missing).toHaveLength(1)
    expect(missing[0]!.text).toBe('Nell is in the Trash but still in 2 scenes.')
    expect(missing[0]!.restoreId).toBe(nell.id)
    expect(missing[0]!.scenes.map((r) => r.number)).toEqual([1, 2])
  })
})
