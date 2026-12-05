/** Nothing goes missing (audit S1, S2, D83). */
import { describe, expect, it } from 'vitest'
import { applyPatches, isLive, type SpaceDoc } from './doc'
import { createAtlas } from './atlas'
import { exportSpace, importFile } from './exchange'
import { sequentialIds } from './ids'
import type { PlanNode } from './model/types'
import { createEntity, createProject } from './ops'
import type { Patch } from './patch'
import * as plans from './plans'
import { testSpace, typeByKey } from './testing'
import {
  purgeScene,
  purgeStory,
  restorePlan,
  restoreScene,
  restoreStory,
  trashItems,
  trashScene,
  trashStory,
} from './trash'
import { createDocument, trashDocument } from './writing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    t.ctx.advance(1000)
    return r
  }
  const story = apply(createProject(doc, { title: 'Book', kind: 'novel' }, t.ctx)).project
  const plan = apply(plans.startPlan(doc, story.id, 'three-act', t.ctx)).plan
  const scene: PlanNode = { id: 'scene-1', text: 'The funeral', kind: 'scene', children: [] }
  const other: PlanNode = { id: 'scene-2', text: 'The orchard', kind: 'scene', children: [] }
  const actId = plan.outline.nodes[0]!.id
  apply(
    plans.updatePlan(
      doc,
      plan.id,
      {
        outline: plans.appendScene(
          plans.appendScene(doc.plans[plan.id]!.outline, actId, scene),
          actId,
          other,
        ),
      },
      t.ctx,
    ),
  )
  const draft = apply(
    createDocument(
      doc,
      { title: 'The funeral', kind: 'novel', projectId: story.id, planNodeId: scene.id },
      t.ctx,
    ),
  ).document
  const nell = apply(
    createEntity(
      doc,
      { typeId: typeByKey(doc, 'character').id, title: 'Nell', containerId: story.id },
      t.ctx,
    ),
  ).entity
  const board = apply(
    createAtlas(doc, { title: 'Map', look: 'region', storyId: story.id }, t.ctx),
  ).map
  const title = (n: PlanNode) => n.text
  return { ...t, doc: () => doc, apply, story, plan, scene, draft, nell, board, actId, title }
}

describe('removing a story (S1)', () => {
  it('goes to the Trash with its writing and maps, and comes back whole', () => {
    const s = setup()
    s.apply(trashStory(s.doc(), s.story.id, s.ctx))
    let doc = s.doc()
    expect(doc.projects[s.story.id]!.deletedAt).toBeDefined()
    expect(isLive(doc.documents[s.draft.id]!)).toBe(false)
    expect(isLive(doc.maps[s.board.id]!)).toBe(false)
    expect(doc.entities[s.nell.id]!.containerId).toBe(doc.space.id)
    // One row for the story; its writing and map show under it.
    expect(trashItems(doc, s.title).map((t) => t.kind)).toEqual(['story'])

    s.apply(restoreStory(doc, s.story.id, s.ctx))
    doc = s.doc()
    expect(isLive(doc.projects[s.story.id]!)).toBe(true)
    expect(doc.projects[s.story.id]!.sharedEntryIds).toBeUndefined()
    expect(isLive(doc.documents[s.draft.id]!)).toBe(true)
    expect(isLive(doc.maps[s.board.id]!)).toBe(true)
    expect(doc.entities[s.nell.id]!.containerId).toBe(s.story.id)
    expect(trashItems(doc, s.title)).toEqual([])
  })

  it('leaves writing trashed before on its own, and deletes everything for good', () => {
    const s = setup()
    const note = s.apply(
      createDocument(s.doc(), { title: 'Old note', kind: 'novel', projectId: s.story.id }, s.ctx),
    ).document
    s.apply(trashDocument(s.doc(), note.id, s.ctx))
    s.apply(trashStory(s.doc(), s.story.id, s.ctx))
    s.apply(restoreStory(s.doc(), s.story.id, s.ctx))
    expect(isLive(s.doc().documents[note.id]!)).toBe(false)

    s.apply(trashStory(s.doc(), s.story.id, s.ctx))
    s.apply(purgeStory(s.doc(), s.story.id))
    const doc = s.doc()
    expect(doc.projects[s.story.id]).toBeUndefined()
    expect(doc.documents[s.draft.id]).toBeUndefined()
    expect(doc.documents[note.id]).toBeUndefined()
    expect(doc.maps[s.board.id]).toBeUndefined()
    expect(doc.plans[s.plan.id]).toBeUndefined()
    expect(doc.entities[s.nell.id]!.containerId).toBe(doc.space.id)
  })
})

describe('deleting a scene (S2)', () => {
  it('goes to the Trash with its writing and comes back where it was', () => {
    const s = setup()
    s.apply(trashScene(s.doc(), s.plan.id, s.scene.id, s.ctx))
    let doc = s.doc()
    expect(plans.findPlanNode(doc.plans[s.plan.id]!.outline.nodes, s.scene.id)).toBeUndefined()
    expect(isLive(doc.documents[s.draft.id]!)).toBe(false)
    const items = trashItems(doc, s.title)
    expect(items.map((t) => [t.kind, t.title])).toEqual([['scene', 'The funeral']])

    s.apply(restoreScene(doc, s.plan.id, s.scene.id, s.ctx))
    doc = s.doc()
    const act = doc.plans[s.plan.id]!.outline.nodes[0]!
    expect(act.children.map((n) => n.id).slice(-2)).toEqual(['scene-1', 'scene-2'])
    expect(isLive(doc.documents[s.draft.id]!)).toBe(true)
    expect(doc.plans[s.plan.id]!.trashedScenes).toEqual([])
  })

  it('deletes a scene and its writing for good', () => {
    const s = setup()
    s.apply(trashScene(s.doc(), s.plan.id, s.scene.id, s.ctx))
    s.apply(purgeScene(s.doc(), s.plan.id, s.scene.id, s.ctx))
    expect(s.doc().documents[s.draft.id]).toBeUndefined()
    expect(trashItems(s.doc(), s.title)).toEqual([])
  })

  it('survives export and import', () => {
    const s = setup()
    s.apply(trashScene(s.doc(), s.plan.id, s.scene.id, s.ctx))
    const [copy] = importFile(exportSpace(s.doc(), []), sequentialIds('n'))
    const plan = copy!.plans[0]!
    const draft = copy!.documents.find((d) => d.title === 'The funeral')!
    expect(plan.trashedScenes![0]!.node.id).toBe(draft.planNodeId)
    expect(plan.trashedScenes![0]!.parentId).toBe(plan.outline.nodes[0]!.id)
  })
})

describe('deleted plan versions', () => {
  it('show in the Trash and come back', () => {
    const s = setup()
    const copy = s.apply(plans.duplicatePlan(s.doc(), s.plan.id, 'Variation', s.ctx)).plan
    s.apply(plans.trashPlan(s.doc(), copy.id, s.ctx))
    expect(trashItems(s.doc(), s.title).map((t) => [t.kind, t.title])).toEqual([
      ['plan', 'Variation'],
    ])
    s.apply(restorePlan(s.doc(), copy.id, s.ctx))
    expect(isLive(s.doc().plans[copy.id]!)).toBe(true)
  })
})
