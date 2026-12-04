import { describe, expect, it } from 'vitest'
import { applyPatches, emptyDoc, type SpaceDoc } from './doc'
import { continuityIssues } from './continuity'
import { sceneDocuments, manuscriptWords } from './manuscript'
import { currentPlan, scenesInOrder, storyStats } from './plans'
import { buildShowcaseWorld } from './showcase'
import { storyMapOf } from './storyMap'
import { storyTimeline } from './storyTime'
import { testSpace } from './testing'

describe('the full example story', () => {
  it('builds a complete story with every tool filled in', () => {
    const { ctx } = testSpace('story')
    const r = buildShowcaseWorld(ctx)
    const doc: SpaceDoc = applyPatches(emptyDoc(r.space), r.patches)
    const story = Object.values(doc.projects)[0]!
    const plan = currentPlan(doc, story.id)!
    expect(scenesInOrder(plan.outline)).toHaveLength(18)
    expect(storyStats(plan).units.map((u) => [u.label, u.count])).toEqual([
      ['Act', 3],
      ['Chapter', 9],
    ])
    expect(plan.threads).toHaveLength(3)
    expect(plan.arcs).toHaveLength(3)
    expect(plan.clues).toHaveLength(4)
    // The drafted scenes are documents in the Writing Studio (D69).
    expect(manuscriptWords(plan, sceneDocuments(doc))).toBeGreaterThan(400)
    expect(r.revisions.length).toBe(2)
    expect(storyMapOf(doc, story.id)).toBeDefined()

    const t = storyTimeline(plan)
    expect(t.unplaced).toHaveLength(0)
    expect(t.told.find((x) => x.ref.number === 3)!.goesBackBefore).not.toBeNull()
    expect(t.moments.some((m) => m.gap === '3 days later' || m.gap === '2 days later')).toBe(true)

    // Exactly the two things left on purpose.
    const issues = continuityIssues(doc, plan)
    expect(issues.map((i) => i.id.split(':')[0]).sort()).toEqual(['clue-open', 'two-places'])
    expect(issues.find((i) => i.id.startsWith('two-places'))!.text).toContain('Pip Harrow')
  })
})
