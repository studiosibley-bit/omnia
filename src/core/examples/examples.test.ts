/** The example spaces (D101): built whole, every field filled, every picture drawn. */
import { describe, expect, it } from 'vitest'
import { continuityIssues } from '../continuity'
import { applyPatches, emptyDoc, type SpaceDoc } from '../doc'
import { referencedImageIds } from '../exchange'
import { liveMaps } from '../maps'
import { currentPlan, scenesInOrder } from '../plans'
import { storyMapOf } from '../storyMap'
import { testContext } from '../testing'
import { EXAMPLES } from './index'
import type { ExampleResult } from './kit'

function built(make: (ctx: ReturnType<typeof testContext>) => ExampleResult) {
  const r = make(testContext(Date.UTC(2026, 11, 6, 12)))
  const doc: SpaceDoc = applyPatches(emptyDoc(r.space), r.patches)
  return { r, doc }
}

const empty = (v: unknown) =>
  v === null ||
  v === undefined ||
  v === '' ||
  (Array.isArray(v) && v.length === 0) ||
  (typeof v === 'object' &&
    v !== null &&
    'nodes' in v &&
    (v as { nodes: unknown[] }).nodes.length === 0)

describe.each(EXAMPLES.map((e) => [e.kind, e] as const))('the %s example', (_kind, example) => {
  it('fills in every field of every entry, with a picture each', () => {
    const { doc } = built(example.build)
    const entries = Object.values(doc.entities)
    // Every kind of entry the space offers has some.
    for (const t of Object.values(doc.entityTypes))
      expect(
        entries.some((e) => e.typeId === t.id),
        t.name,
      ).toBe(true)
    for (const e of entries) {
      for (const f of e.fields) {
        // A task that isn't done yet is a real answer.
        if (f.key === 'done') continue
        // Nor is no death date, for someone still alive (D119).
        if (f.key === 'died') continue
        if (f.kind === 'entityRef') {
          // A reference is a link; only the top of a tree is part of nothing.
          const linked = Object.values(doc.links).some((l) => l.fieldId === f.id)
          if (f.key !== 'partOf') expect(linked, `${e.title}: ${f.label}`).toBe(true)
          continue
        }
        expect(empty(f.value), `${e.title}: ${f.label}`).toBe(false)
      }
      expect(e.summary, e.title).not.toBe('')
    }
  })

  it('draws every picture it uses', () => {
    const { r, doc } = built(example.build)
    const drawn = new Set(r.pictures.map((p) => p.id))
    for (const id of referencedImageIds(doc)) expect(drawn.has(id), id).toBe(true)
    expect(r.pictures.every((p) => p.svg.startsWith('<svg'))).toBe(true)
    expect(doc.space.coverImageId).toBeTruthy()
  })

  it('has maps and writing', () => {
    const { doc } = built(example.build)
    const styles = new Set(liveMaps(doc).map((m) => m.style))
    expect(styles.has('branches') || styles.has('whiteboard')).toBe(true)
    expect(styles.has('atlas')).toBe(true)
    const docs = Object.values(doc.documents).filter((d) => d.role === 'document')
    expect(docs.length).toBeGreaterThan(2)
    expect(docs.some((d) => (d.comments ?? []).length > 0)).toBe(true)
    expect(docs.some((d) => d.template)).toBe(true)
  })
})

describe('the story world example', () => {
  it('plans a whole novel, and leaves two things for the continuity checks', () => {
    const story = EXAMPLES.find((e) => e.kind === 'story')!
    const { r, doc } = built(story.build)
    const novel = Object.values(doc.projects).find((p) => p.kind === 'novel')!
    const plan = currentPlan(doc, novel.id)!
    expect(scenesInOrder(plan.outline)).toHaveLength(13)
    expect(plan.threads).toHaveLength(3)
    expect(plan.arcs).toHaveLength(3)
    expect(plan.unplaced).toHaveLength(1)
    expect(storyMapOf(doc, novel.id)).toBeDefined()
    expect(novel.moodboard?.length).toBeGreaterThan(4)
    expect(novel.songs?.length).toBeGreaterThan(2)
    expect(r.revisions.length).toBeGreaterThan(2)
    expect(Object.values(doc.projects).some((p) => p.kind === 'film')).toBe(true)
    const issues = continuityIssues(doc, plan)
    expect(issues.map((i) => i.id.split(':')[0]).sort()).toEqual(['clue-open', 'two-places'])
    expect(issues.find((i) => i.id.startsWith('two-places'))!.text).toContain('Tamsin')
  })
})
