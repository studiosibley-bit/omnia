import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { continuityIssues } from './continuity'
import { ageAt, lifeProblem, yearOf } from './lifeDates'
import type { Entity, PlanNode } from './model/types'
import { createEntity, createProject, setFieldByKey } from './ops'
import { parseFictionalDate } from './dates'
import { startPlan, updatePlan } from './plans'
import { testSpace, typeByKey } from './testing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = (p: { patches: unknown } | unknown[]) => {
    doc = applyPatches(doc, (Array.isArray(p) ? p : (p as { patches: never }).patches) as never)
  }
  const person = (title: string, born?: string, died?: string): Entity => {
    const r = createEntity(doc, { typeId: typeByKey(doc, 'character').id, title }, t.ctx)
    apply(r)
    for (const [key, label] of [
      ['born', born],
      ['died', died],
    ] as const)
      if (label)
        apply(
          setFieldByKey(
            doc,
            r.entity.id,
            { key, label: key === 'born' ? 'Born' : 'Died', kind: 'date' },
            parseFictionalDate(label),
            t.ctx,
          ),
        )
    return doc.entities[r.entity.id]!
  }
  return { t, doc: () => doc, apply, person }
}

describe('born and died (D119)', () => {
  it('reads the year from a story date', () => {
    expect(yearOf('Year 412, day 3, evening')).toBe(412)
    expect(yearOf('Spring of 1,204 AE')).toBe(1204)
    expect(yearOf('300 BC')).toBe(-300)
    expect(yearOf('Day 3')).toBeNull()
    expect(yearOf('')).toBeNull()
  })

  it('works out an age when both dates have a year', () => {
    const s = setup()
    const wren = s.person('Wren Calloway', 'Year 395')
    expect(ageAt(wren, 'Year 412, day 1, evening')).toBe(17)
    expect(ageAt(wren, 'Year 402, midwinter')).toBe(7)
    // No year in the scene's time, or before they're born: no age.
    expect(ageAt(wren, 'Day 3')).toBeNull()
    expect(ageAt(wren, 'Year 390')).toBeNull()
    // A field the writer added themselves, called "Born", works too.
    const tam = s.person('Tamsin Reyes')
    const typed: Entity = {
      ...tam,
      fields: [
        ...tam.fields.filter((f) => f.key !== 'born'),
        { id: 'x', label: 'Birth', kind: 'text', value: '396 AE' },
      ],
    }
    expect(ageAt(typed, 'Year 412')).toBe(16)
  })

  it('knows before birth and after death, and leaves unclear cases alone', () => {
    const s = setup()
    const mara = s.person('Mara Calloway', 'Year 364', 'Year 402, day 10')
    expect(lifeProblem(mara, 'Year 360')).toEqual({ kind: 'unborn', date: 'Year 364' })
    expect(lifeProblem(mara, 'Year 405')).toEqual({ kind: 'dead', date: 'Year 402, day 10' })
    expect(lifeProblem(mara, 'Year 402, day 12')).toMatchObject({ kind: 'dead' })
    expect(lifeProblem(mara, 'Year 402, day 3')).toBeNull()
    // The same year written another way: not judged.
    expect(lifeProblem(mara, 'Spring 402')).toBeNull()
    expect(ageAt(mara, 'Year 405')).toBeNull()
  })

  it('flags someone in a scene after their death, or before their birth', () => {
    const s = setup()
    const mara = s.person('Mara Calloway', 'Year 364', 'Year 402')
    const wren = s.person('Wren Calloway', 'Year 395')
    const story = createProject(s.doc(), { title: 'Book', kind: 'novel' }, s.t.ctx)
    s.apply(story)
    const plan = startPlan(s.doc(), story.project.id, 'blank', s.t.ctx)
    s.apply(plan)
    const scene = (id: string, when: string, cast: string[]): PlanNode => ({
      id,
      text: id,
      kind: 'scene',
      children: [],
      when,
      cast,
    })
    s.apply(
      updatePlan(
        s.doc(),
        plan.plan.id,
        {
          outline: {
            nodes: [
              scene('s1', 'Year 390', [mara.id, wren.id]),
              scene('s2', 'Year 412', [mara.id, wren.id]),
              scene('s3', 'Year 413', [mara.id]),
            ],
          },
        },
        s.t.ctx,
      ),
    )
    const issues = continuityIssues(s.doc(), s.doc().plans[plan.plan.id]!).filter((i) =>
      i.id.startsWith('life-'),
    )
    expect(issues.map((i) => [i.text, i.scenes.map((r) => r.number)])).toEqual([
      ['Wren Calloway is in scene 1, before they’re born (Year 395).', [1]],
      ['Mara Calloway is in 2 scenes, after their death (Year 402).', [2, 3]],
    ])
    expect(issues.every((i) => i.level === 'problem')).toBe(true)
  })
})
