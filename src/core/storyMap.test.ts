import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { addNode, cardLabel, connectNodes, edgesOf, nodesOf, removeNodes } from './maps'
import type { PlanNode } from './model/types'
import { createProject } from './ops'
import type { Patch } from './patch'
import { currentPlan, findPlanNode, scenesInOrder, startPlan, updatePlan } from './plans'
import {
  addPlanCard,
  cardToScene,
  planCardInfo,
  planPartsOffBoard,
  renamePlanCard,
  startStoryMap,
  storyMapOf,
} from './storyMap'
import { testSpace } from './testing'

const line = (id: string, text: string, extra: Partial<PlanNode> = {}): PlanNode => ({
  id,
  text,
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
  apply(
    updatePlan(
      doc,
      plan.id,
      {
        outline: {
          nodes: [
            line('a1', 'Act 1', {
              kind: 'act',
              children: [
                line('s1', 'Arrival', { kind: 'scene' }),
                line('s2', 'The bell', { kind: 'scene' }),
              ],
            }),
            line('a2', 'Act 2', {
              kind: 'act',
              children: [line('s3', 'Storm', { kind: 'scene' })],
            }),
          ],
        },
      },
      t.ctx,
    ),
  )
  return { ...t, doc: () => doc, apply, story }
}

describe('a story’s plot board (D54)', () => {
  it('starts from the plan: a row per act, each leading to the next', () => {
    const s = setup()
    const { map } = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx))
    expect(storyMapOf(s.doc(), s.story.id)?.id).toBe(map.id)
    const cards = nodesOf(s.doc(), map.id)
    expect(cards.map((n) => n.planNodeId)).toEqual(['a1', 's1', 's2', 'a2', 's3'])
    expect(cards.find((n) => n.planNodeId === 's3')!.y).toBeGreaterThan(0)
    expect(edgesOf(s.doc(), map.id)).toHaveLength(3)
    expect(() => startStoryMap(s.doc(), s.story.id, s.ctx)).toThrow()
  })

  it('cards show and rename the scene they stand for', () => {
    const s = setup()
    const { map } = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx))
    const card = nodesOf(s.doc(), map.id).find((n) => n.planNodeId === 's2')!
    expect(planCardInfo(s.doc(), card)?.label).toBe('Scene 2')
    s.apply(renamePlanCard(s.doc(), card.id, 'The bell goes quiet', s.ctx))
    const plan = currentPlan(s.doc(), s.story.id)!
    expect(findPlanNode(plan.outline.nodes, 's2')!.text).toBe('The bell goes quiet')
    expect(cardLabel(s.doc(), s.doc().mapNodes[card.id]!)).toBe('The bell goes quiet')
  })

  it('turns a what-if card into a scene, and offers what isn’t on the board yet', () => {
    const s = setup()
    const { map } = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx))
    const idea = s.apply(
      addNode(s.doc(), { mapId: map.id, text: 'What if the keeper lied?' }, s.ctx),
    ).node
    s.apply(connectNodes(s.doc(), idea.id, nodesOf(s.doc(), map.id)[2]!.id, s.ctx, 'what if…'))
    const { sceneId } = s.apply(cardToScene(s.doc(), idea.id, 'a2', s.ctx))
    const plan = currentPlan(s.doc(), s.story.id)!
    expect(scenesInOrder(plan.outline).map((r) => r.scene.text)).toEqual([
      'Arrival',
      'The bell',
      'Storm',
      'What if the keeper lied?',
    ])
    expect(s.doc().mapNodes[idea.id]!.planNodeId).toBe(sceneId)

    // Everything is on the board; take a card off and it's offered again.
    expect(planPartsOffBoard(s.doc(), s.doc().maps[map.id]!)).toEqual([])
    const s1 = nodesOf(s.doc(), map.id).find((n) => n.planNodeId === 's1')!
    s.apply(removeNodes(s.doc(), [s1.id], s.ctx))
    expect(planPartsOffBoard(s.doc(), s.doc().maps[map.id]!).map((p) => p.label)).toEqual([
      '1. Arrival',
    ])
    s.apply(addPlanCard(s.doc(), map.id, 's1', { x: 0, y: 400 }, s.ctx))
    expect(() => addPlanCard(s.doc(), map.id, 's1', { x: 0, y: 0 }, s.ctx)).toThrow()
  })
})
