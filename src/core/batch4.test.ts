import { describe, expect, it } from 'vitest'
import { citationOf } from './citations'
import { applyPatches, emptyDoc, liveEntities, type SpaceDoc } from './doc'
import { buildPlanningExample } from './examples/planning'
import { buildResearchExample } from './examples/research'
import { exportSpace, importFile } from './exchange'
import { mentionedInWriting } from './graph'
import { sequentialIds } from './ids'
import { createEntity, trashEntity, updateEntity } from './ops'
import type { Patch } from './patch'
import { entryProjectOf, linkProjectEntries, storiesOf, writingProjects } from './projectLinks'
import { testSpace, typeByKey } from './testing'
import { createDocument, setContent } from './writing'

function planning() {
  const t = testSpace('planning')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  return { ...t, doc: () => doc, apply }
}

describe('planning Projects hold their writing (audit L5, D78)', () => {
  it('a Project entry comes with its writing, renamed with it, never a story', () => {
    const s = planning()
    const fair = s.apply(
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'project').id, title: 'Fair' }, s.ctx),
    ).entity
    const record = entryProjectOf(s.doc(), fair.id)!
    expect(record).toMatchObject({ title: 'Fair', kind: 'plan', entryId: fair.id })
    expect(storiesOf(s.doc())).toEqual([])
    expect(writingProjects(s.doc()).map((p) => p.id)).toEqual([record.id])

    s.apply(updateEntity(s.doc(), fair.id, { title: 'Spring fair' }, s.ctx))
    expect(entryProjectOf(s.doc(), fair.id)!.title).toBe('Spring fair')

    // A task is not a project: no writing for it.
    s.apply(
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'task').id, title: 'Posters' }, s.ctx),
    )
    expect(Object.values(s.doc().projects)).toHaveLength(1)
  })

  it('a Project in the trash leaves Writing unless it still holds documents', () => {
    const s = planning()
    const type = typeByKey(s.doc(), 'project').id
    const a = s.apply(createEntity(s.doc(), { typeId: type, title: 'A' }, s.ctx)).entity
    const b = s.apply(createEntity(s.doc(), { typeId: type, title: 'B' }, s.ctx)).entity
    const bId = entryProjectOf(s.doc(), b.id)!.id
    s.apply(createDocument(s.doc(), { title: 'Notes', kind: 'notes', projectId: bId }, s.ctx))
    s.apply(trashEntity(s.doc(), a.id, s.ctx))
    s.apply(trashEntity(s.doc(), b.id, s.ctx))
    expect(writingProjects(s.doc()).map((p) => p.id)).toEqual([bId])
  })

  it('spaces from before get the missing records, once', () => {
    const s = planning()
    const type = typeByKey(s.doc(), 'project')
    const entity = {
      ...s.apply(createEntity(s.doc(), { typeId: type.id, title: 'Old' }, s.ctx)).entity,
    }
    const doc = s.doc()
    const args = [Object.values(doc.entityTypes), Object.values(doc.entities)] as const
    // Without its record (as saved by an older version)…
    expect(linkProjectEntries(doc.space, ...args, [], s.ctx)).toHaveLength(1)
    // …and with it, nothing more.
    expect(linkProjectEntries(doc.space, ...args, Object.values(doc.projects), s.ctx)).toEqual([])
    expect(entity.title).toBe('Old')
  })
})

describe('citing sources (audit L6)', () => {
  it('formats a citation from what the source has', () => {
    const fields = (author: string, date: string) =>
      [
        { id: '1', key: 'author', label: 'Author', kind: 'text', value: author },
        { id: '2', label: 'Date', kind: 'date', value: date ? { label: date, sort: 0 } : null },
      ] as never
    expect(citationOf({ title: 'Gold Ruby', fields: fields('M. Okafor', '2011') })).toBe(
      'M. Okafor, Gold Ruby (2011).',
    )
    expect(citationOf({ title: 'Notes', fields: fields('', '') })).toBe('Notes.')
  })

  it('a footnote citing a source lists the document on the source', () => {
    const t = testSpace('research')
    let doc = t.doc
    const src = createEntity(doc, { typeId: typeByKey(doc, 'source').id, title: 'Gold' }, t.ctx)
    doc = applyPatches(doc, src.patches)
    const d = createDocument(doc, { title: 'Essay', kind: 'essay' }, t.ctx)
    doc = applyPatches(doc, d.patches)
    doc = applyPatches(
      doc,
      setContent(
        doc,
        d.document.id,
        {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Red' },
                { type: 'footnote', attrs: { note: 'Gold.', sourceId: src.entity.id } },
              ],
            },
          ],
        },
        t.ctx,
      ),
    )
    expect(mentionedInWriting(doc, src.entity.id).map((m) => m.document.title)).toEqual(['Essay'])
  })
})

describe('planning and research examples (audit R7)', () => {
  const build = (fn: typeof buildPlanningExample) => {
    let t = 1_780_000_000_000
    const { space, patches } = fn({ now: () => (t += 1), newId: sequentialIds('x') })
    return applyPatches(emptyDoc(space), patches)
  }

  it('the planning example connects projects, tasks, people and writing', () => {
    const doc = build(buildPlanningExample)
    expect(doc.space.kind).toBe('planning')
    const projects = writingProjects(doc)
    expect(projects.length).toBeGreaterThan(1)
    const cookbook = projects.find((p) => p.title === 'Family cookbook')!
    expect(cookbook.wordTarget).toBe(9000)
    const docsIn = (id: string) => Object.values(doc.documents).filter((d) => d.projectId === id)
    expect(docsIn(cookbook.id).length).toBeGreaterThan(1)
    expect(liveEntities(doc).filter((e) => e.typeId === typeByKey(doc, 'task').id)).toHaveLength(13)
  })

  it('the research example cites its sources, and survives export and import', () => {
    const doc = build(buildResearchExample)
    expect(doc.space.kind).toBe('research')
    const title = 'Seen from twenty miles away'
    const bell = liveEntities(doc).find((e) => e.title === 'The Lighthouse Stevensons')!
    expect(mentionedInWriting(doc, bell.id).map((m) => m.document.title)).toEqual([title])
    const essay0 = Object.values(doc.documents).find((d) => d.title === title)!
    expect(JSON.stringify(essay0.content)).toContain(citationOf(bell))
    const [back] = importFile(exportSpace(doc, []), sequentialIds('y'))
    const again = back!.entities.find((e) => e.title === 'The Lighthouse Stevensons')!
    const essay = back!.documents.find((d) => d.title === title)!
    expect(JSON.stringify(essay.content)).toContain(`"sourceId":"${again.id}"`)
  })
})
