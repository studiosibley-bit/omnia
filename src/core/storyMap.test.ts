import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import {
  addNode,
  cardLabel,
  connectNodes,
  createMap,
  duplicateMap,
  edgesOf,
  isPlotBoard,
  mapsOfStory,
  nodesOf,
  removeNodes,
  setMapStory,
} from './maps'
import { createAtlas } from './atlas'
import type { PlanNode } from './model/types'
import { createProject } from './ops'
import type { Patch } from './patch'
import {
  currentPlan,
  findPlanNode,
  placeUnplaced,
  scenesInOrder,
  startPlan,
  unplacedOf,
  updatePlan,
} from './plans'
import {
  addPlanCard,
  cardToScene,
  cardToUnplaced,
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

describe('not placed yet on the plot board (D66)', () => {
  it('keeps an idea card for later, labels it, and follows it into the outline', () => {
    const s = setup()
    const { map } = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx))
    const idea = s.apply(
      addNode(s.doc(), { mapId: map.id, text: 'A wedding goes wrong' }, s.ctx),
    ).node
    const { itemId } = s.apply(cardToUnplaced(s.doc(), idea.id, s.ctx))
    let plan = currentPlan(s.doc(), s.story.id)!
    expect(unplacedOf(plan).map((n) => n.text)).toEqual(['A wedding goes wrong'])
    const card = s.doc().mapNodes[idea.id]!
    expect(card.planNodeId).toBe(itemId)
    expect(planCardInfo(s.doc(), card)?.label).toBe('Not placed yet')
    // Placed in Act 2: the same card now shows it as a scene.
    s.apply(updatePlan(s.doc(), plan.id, placeUnplaced(plan, itemId, 'a2'), s.ctx))
    plan = currentPlan(s.doc(), s.story.id)!
    expect(planCardInfo(s.doc(), card)?.label).toBe('Scene 4')
    expect(unplacedOf(plan)).toHaveLength(0)
  })

  it('offers waiting items under "From the plan"', () => {
    const s = setup()
    const { map } = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx))
    const idea = s.apply(addNode(s.doc(), { mapId: map.id, text: 'The bridge falls' }, s.ctx)).node
    const { itemId } = s.apply(cardToUnplaced(s.doc(), idea.id, s.ctx))
    expect(planPartsOffBoard(s.doc(), s.doc().maps[map.id]!).some((p) => p.id === itemId)).toBe(
      false,
    )
    s.apply(removeNodes(s.doc(), [idea.id], s.ctx))
    expect(
      planPartsOffBoard(s.doc(), s.doc().maps[map.id]!).find((p) => p.id === itemId)?.label,
    ).toBe('Not placed yet: The bridge falls')
  })
})

describe('maps made for a story (M3, D90)', () => {
  it('a map can be for a story without becoming its plot board', () => {
    const s = setup()
    const early = s.apply(createMap(s.doc(), { title: 'Ideas', style: 'whiteboard' }, s.ctx)).map
    s.apply(setMapStory(s.doc(), early.id, s.story.id, s.ctx))
    expect(isPlotBoard(s.doc().maps[early.id]!)).toBe(false)
    expect(storyMapOf(s.doc(), s.story.id)).toBeUndefined()

    const board = s.apply(startStoryMap(s.doc(), s.story.id, s.ctx)).map
    expect(storyMapOf(s.doc(), s.story.id)?.id).toBe(board.id)
    const world = s.apply(
      createAtlas(s.doc(), { title: 'World', look: 'region', storyId: s.story.id }, s.ctx),
    ).map
    expect(mapsOfStory(s.doc(), s.story.id).map((m) => m.title)).toEqual([
      board.title,
      'Ideas',
      'World',
    ])
    // A plot board keeps its story; a copy of it is just another map for the story.
    expect(() => setMapStory(s.doc(), board.id, null, s.ctx)).toThrow()
    const copy = s.apply(duplicateMap(s.doc(), board.id, s.ctx)).map
    expect(isPlotBoard(copy)).toBe(false)
    expect(storyMapOf(s.doc(), s.story.id)?.id).toBe(board.id)

    s.apply(setMapStory(s.doc(), world.id, null, s.ctx))
    expect(mapsOfStory(s.doc(), s.story.id).map((m) => m.id)).not.toContain(world.id)
  })

  it('older plot boards, with no marker, are still plot boards', () => {
    const s = setup()
    const made = s.apply(createMap(s.doc(), { title: 'Old board', style: 'whiteboard' }, s.ctx))
    const old = { ...made.map, storyId: s.story.id }
    s.apply([{ table: 'maps', id: old.id, before: made.map, after: old }])
    expect(storyMapOf(s.doc(), s.story.id)?.id).toBe(old.id)
    // A new map for the story says it isn't one.
    const plain = s.apply(
      createMap(s.doc(), { title: 'Cast web', style: 'branches', storyId: s.story.id }, s.ctx),
    ).map
    expect(plain.plotBoard).toBe(false)
    expect(storyMapOf(s.doc(), s.story.id)?.id).toBe(old.id)
  })
})
