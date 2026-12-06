import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { captureIdea } from './capture'
import { createProject } from './ops'
import { testSpace } from './testing'

describe('quick idea capture (D59)', () => {
  it('saves a note: first line the title, the rest its bullets, kept with a story', () => {
    const { doc: d0, ctx } = testSpace('story')
    const story = createProject(d0, { title: 'Book', kind: 'novel' }, ctx)
    const doc = applyPatches(d0, story.patches)
    const r = captureIdea(
      doc,
      'What if the bell rang twice?\nShe hears it\nNobody else does',
      { containerId: story.project.id },
      ctx,
    )
    const after = applyPatches(doc, r.patches)
    const note = after.entities[r.entityId]!
    expect(r.typeName).toBe('Note')
    expect(note.title).toBe('What if the bell rang twice?')
    expect(note.containerId).toBe(story.project.id)
    const body = note.fields.find((f) => f.kind === 'outline')!.value as {
      nodes: { text: string }[]
    }
    expect(body.nodes.map((n) => n.text)).toEqual(['She hears it', 'Nobody else does'])
  })

  it('shortens a long single thought into a title and keeps all of it', () => {
    const { doc, ctx } = testSpace('story')
    const long = 'A very long idea '.repeat(10).trim()
    const r = captureIdea(doc, long, {}, ctx)
    const note = applyPatches(doc, r.patches).entities[r.entityId]!
    expect(note.title.endsWith('…')).toBe(true)
    expect(note.title.length).toBeLessThanOrEqual(81)
    expect(() => captureIdea(doc, '   ', {}, ctx)).toThrow()
  })

  it('goes to Ideas in a space that has them (A3, D97)', () => {
    const { doc, ctx } = testSpace('planning')
    const r = captureIdea(doc, 'Raffle at the fair', {}, ctx)
    expect(r.typeName).toBe('Idea')
    const idea = applyPatches(doc, r.patches).entities[r.entityId]!
    expect(idea.fields.find((f) => f.key === 'stage')?.value).toBe('Spark')
  })
})
