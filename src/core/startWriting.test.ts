/** D106: start writing a story without planning first. */
import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { startWriting } from './manuscript'
import { createProject } from './ops'
import { currentPlan, scenesInOrder } from './plans'
import { testSpace } from './testing'

function story(kind: 'novel' | 'short-story' | 'screenplay') {
  const { doc, ctx } = testSpace()
  const p = createProject(doc, { title: 'Salt', kind }, ctx)
  return { doc: applyPatches(doc, p.patches), ctx, id: p.project.id }
}

describe('start writing', () => {
  it('gives a new novel Chapter 1 with a scene, and its document', () => {
    const s = story('novel')
    const r = startWriting(s.doc, s.id, s.ctx)
    const after = applyPatches(s.doc, r.patches)
    const plan = currentPlan(after, s.id)!
    expect(plan.outline.nodes.map((n) => [n.kind, n.text, n.children.map((c) => c.text)])).toEqual([
      ['chapter', 'Chapter 1', ['Scene 1']],
    ])
    expect(after.documents[r.document.id]!.planNodeId).toBe(r.sceneId)
    expect(after.documents[r.document.id]!.kind).toBe('novel')

    // Again: the next chapter, numbered on.
    const r2 = startWriting(after, s.id, s.ctx)
    const after2 = applyPatches(after, r2.patches)
    const nodes = currentPlan(after2, s.id)!.outline.nodes
    expect(nodes.map((n) => n.text)).toEqual(['Chapter 1', 'Chapter 2'])
    expect(nodes[1]!.children[0]!.text).toBe('Scene 2')
    // Only one plan, kept.
    expect(Object.values(after2.plans).filter((p) => p.projectId === s.id)).toHaveLength(1)
  })

  it('gives a short story or script just a scene', () => {
    for (const kind of ['short-story', 'screenplay'] as const) {
      const s = story(kind)
      const after = applyPatches(s.doc, startWriting(s.doc, s.id, s.ctx).patches)
      const plan = currentPlan(after, s.id)!
      expect(plan.outline.nodes.map((n) => [n.kind, n.text])).toEqual([['scene', 'Scene 1']])
      expect(scenesInOrder(plan.outline)).toHaveLength(1)
    }
  })
})
