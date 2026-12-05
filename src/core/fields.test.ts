import { trashStory } from './trash'
import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { ancestors, fieldByKey, isDone, projectProgress, referrersByKey, refsByKey } from './fields'
import { upgradeEntityV2, upgradeTypeV2 } from './migrations'
import type { Entity, EntityType } from './model/types'
import * as ops from './ops'
import { PRESETS } from './presets'
import { testContext, testSpace, typeByKey } from './testing'

function make(doc: SpaceDoc, ctx: ReturnType<typeof testContext>, typeKey: string, title: string) {
  const r = ops.createEntity(doc, { typeId: typeByKey(doc, typeKey).id, title }, ctx)
  return { doc: applyPatches(doc, r.patches), entity: r.entity }
}

function linkByKey(
  doc: SpaceDoc,
  ctx: ReturnType<typeof testContext>,
  from: Entity,
  to: Entity,
  key: Parameters<typeof fieldByKey>[1],
) {
  const field = fieldByKey(doc.entities[from.id]!, key)!
  const r = ops.addLink(
    doc,
    { fromId: from.id, toId: to.id, kind: field.label, fieldId: field.id },
    ctx,
  )
  return applyPatches(doc, r.patches)
}

describe('presets', () => {
  it('every preset has a layout and list view, and board views name a real field', () => {
    for (const list of Object.values(PRESETS)) {
      for (const p of list) {
        expect(p.layout).toBeTruthy()
        expect(p.listView).toBeTruthy()
        if (p.listView === 'board') {
          expect(
            p.fields.some((f) => f.key === p.listOptions?.groupBy && f.kind === 'select'),
          ).toBe(true)
        }
      }
    }
  })

  it('new entries keep the field keys from their type', () => {
    const { doc, ctx } = testSpace('planning')
    const { entity } = ops.createEntity(doc, { typeId: typeByKey(doc, 'task').id, title: 'x' }, ctx)
    expect(fieldByKey(entity, 'done')).toMatchObject({ kind: 'checkbox', value: false })
  })
})

describe('field-key helpers', () => {
  it('builds a place hierarchy from "Part of" links, even after renaming the field', () => {
    const ctx = testContext()
    let { doc } = testSpace('story', ctx)
    let tidelands, saltmere, light
    ;({ doc, entity: tidelands } = make(doc, ctx, 'location', 'The Tidelands'))
    ;({ doc, entity: saltmere } = make(doc, ctx, 'location', 'Saltmere'))
    ;({ doc, entity: light } = make(doc, ctx, 'location', 'The Gullet Light'))
    doc = linkByKey(doc, ctx, saltmere, tidelands, 'partOf')
    doc = linkByKey(doc, ctx, light, saltmere, 'partOf')

    // Rename "Part of" → "Located in": still works because it's found by key.
    const partOf = fieldByKey(doc.entities[light.id]!, 'partOf')!
    doc = applyPatches(doc, ops.updateField(doc, light.id, partOf.id, { label: 'Located in' }, ctx))

    expect(ancestors(doc, light.id).map((e) => e.title)).toEqual(['The Tidelands', 'Saltmere'])
    expect(referrersByKey(doc, tidelands.id, 'partOf').map((e) => e.title)).toEqual(['Saltmere'])
    expect(refsByKey(doc, light.id, 'partOf').map((e) => e.title)).toEqual(['Saltmere'])
  })

  it('survives loops in the hierarchy', () => {
    const ctx = testContext()
    let { doc } = testSpace('story', ctx)
    let a, b
    ;({ doc, entity: a } = make(doc, ctx, 'location', 'A'))
    ;({ doc, entity: b } = make(doc, ctx, 'location', 'B'))
    doc = linkByKey(doc, ctx, a, b, 'partOf')
    doc = linkByKey(doc, ctx, b, a, 'partOf')
    expect(ancestors(doc, a.id).map((e) => e.title)).toEqual(['B'])
  })

  it('computes project progress from linked tasks', () => {
    const ctx = testContext()
    let { doc } = testSpace('planning', ctx)
    let project, t1, t2
    ;({ doc, entity: project } = make(doc, ctx, 'project', 'Garden'))
    ;({ doc, entity: t1 } = make(doc, ctx, 'task', 'Buy seeds'))
    ;({ doc, entity: t2 } = make(doc, ctx, 'task', 'Dig beds'))
    doc = linkByKey(doc, ctx, t1, project, 'project')
    doc = linkByKey(doc, ctx, t2, project, 'project')
    doc = applyPatches(
      doc,
      ops.setFieldByKey(doc, t1.id, { key: 'done', label: 'Done', kind: 'checkbox' }, true, ctx),
    )
    expect(projectProgress(doc, project.id)).toMatchObject({ done: 1, total: 2, ratio: 0.5 })
    expect(isDone(doc.entities[t1.id]!)).toBe(true)
  })

  it('setFieldByKey adds the field if an entry lost it', () => {
    const ctx = testContext()
    let { doc } = testSpace('planning', ctx)
    let task
    ;({ doc, entity: task } = make(doc, ctx, 'task', 'x'))
    const done = fieldByKey(doc.entities[task.id]!, 'done')!
    doc = applyPatches(doc, ops.removeField(doc, task.id, done.id, ctx))
    doc = applyPatches(
      doc,
      ops.setFieldByKey(doc, task.id, { key: 'done', label: 'Done', kind: 'checkbox' }, true, ctx),
    )
    expect(isDone(doc.entities[task.id]!)).toBe(true)
  })
})

describe('v2 data upgrade', () => {
  it('gives old preset types their layout and keys, and old entries their field keys', () => {
    const oldType = {
      id: 't',
      spaceId: 's',
      presetKey: 'task',
      name: 'Task',
      pluralName: 'Tasks',
      icon: 'CircleCheck',
      color: 'green',
      order: 0,
      createdAt: 0,
      updatedAt: 0,
      fieldDefs: [
        { id: 'f1', label: 'Done', kind: 'checkbox' },
        { id: 'f2', label: 'My own field', kind: 'text' },
      ],
    } as unknown as EntityType
    const type = upgradeTypeV2(oldType, { kind: 'planning' })
    expect(type).toMatchObject({ layout: 'checklist', listView: 'checklist' })
    expect(type.fieldDefs.map((d) => d.key)).toEqual(['done', undefined])

    const oldEntity = {
      id: 'e',
      fields: [{ id: 'x', label: 'done', kind: 'checkbox', value: true }],
    } as unknown as Entity
    expect(upgradeEntityV2(oldEntity, type).fields[0]!.key).toBe('done')
  })

  it('gives user-made types the standard layout', () => {
    const custom = { id: 't', fieldDefs: [] } as unknown as EntityType
    expect(upgradeTypeV2(custom)).toMatchObject({ layout: 'standard', listView: 'gallery' })
  })
})

describe('createLinkedEntity', () => {
  it('creates a task already attached to its project', () => {
    const ctx = testContext()
    let { doc } = testSpace('planning', ctx)
    let project
    ;({ doc, entity: project } = make(doc, ctx, 'project', 'Garden'))
    const r = ops.createLinkedEntity(
      doc,
      { typeId: typeByKey(doc, 'task').id, title: 'Buy seeds', key: 'project', toId: project.id },
      ctx,
    )
    doc = applyPatches(doc, r.patches)
    expect(projectProgress(doc, project.id).tasks.map((t) => t.title)).toEqual(['Buy seeds'])
  })
})

describe('v3 data upgrade (notes become outlines)', () => {
  it('turns a note’s text into bullets without losing a word', async () => {
    const { upgradeEntityV3, upgradeTypeV3 } = await import('./migrations')
    const { toText } = await import('./outline')
    const { sequentialIds } = await import('./ids')
    const type = upgradeTypeV3({
      id: 't',
      presetKey: 'note',
      fieldDefs: [{ id: 'd', label: 'Body', kind: 'longText' }],
    } as unknown as EntityType)
    expect(type.fieldDefs[0]).toMatchObject({ kind: 'outline', key: 'body' })

    const entity = upgradeEntityV3(
      {
        id: 'e',
        fields: [
          {
            id: 'f',
            label: 'Body',
            kind: 'longText',
            value: 'Tide tables\n  high at dawn\nBuy rope',
          },
        ],
      } as unknown as Entity,
      type,
      sequentialIds('n'),
    )
    const body = entity.fields[0]!
    expect(body.kind).toBe('outline')
    expect(toText(body.value as never)).toBe('Tide tables\n  high at dawn\nBuy rope')
  })

  it('leaves other types and renamed fields alone', async () => {
    const { upgradeTypeV3 } = await import('./migrations')
    const character = { id: 'c', presetKey: 'character', fieldDefs: [] } as unknown as EntityType
    expect(upgradeTypeV3(character)).toBe(character)
    const renamed = {
      id: 't',
      presetKey: 'note',
      fieldDefs: [{ id: 'd', label: 'My text', kind: 'longText' }],
    } as unknown as EntityType
    expect(upgradeTypeV3(renamed)).toBe(renamed)
  })
})

describe('ideaToProject', () => {
  it('creates a linked project carrying the idea’s name and bullets', async () => {
    const { fromText } = await import('./outline')
    const { sequentialIds } = await import('./ids')
    const ctx = testContext()
    let { doc } = testSpace('planning', ctx)
    let idea
    ;({ doc, entity: idea } = make(doc, ctx, 'idea', 'Herb spiral'))
    const body = fieldByKey(doc.entities[idea.id]!, 'body')!
    doc = applyPatches(
      doc,
      ops.setFieldValue(
        doc,
        idea.id,
        body.id,
        { nodes: fromText('Stones\n  from the beach\nThyme', sequentialIds('n')) },
        ctx,
      ),
    )
    const r = ops.ideaToProject(doc, idea.id, typeByKey(doc, 'project').id, ctx)
    doc = applyPatches(doc, r.patches)
    const project = doc.entities[r.entity.id]!
    expect(project.title).toBe('Herb spiral')
    expect(project.fields.find((f) => f.label === 'Goal')!.value).toBe(
      '• Stones\n  • from the beach\n• Thyme',
    )
    expect(referrersByKey).toBeDefined()
    const link = Object.values(doc.links).find((l) => l.kind === 'became')!
    expect(link).toMatchObject({ fromId: idea.id, toId: project.id })
  })
})

describe('stories inside a space', () => {
  it('scopes entries to a story, and removing the story returns them to the shared world', () => {
    const ctx = testContext()
    let { doc } = testSpace('story', ctx)
    const book = ops.createProject(doc, { title: 'Book One', kind: 'novel' }, ctx)
    doc = applyPatches(doc, book.patches)
    const r = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'event').id, title: 'The storm', containerId: book.project.id },
      ctx,
    )
    doc = applyPatches(doc, r.patches)
    doc = applyPatches(
      doc,
      ops.updateProject(doc, book.project.id, { title: 'The Drowned Year' }, ctx),
    )
    expect(doc.projects[book.project.id]!.title).toBe('The Drowned Year')

    doc = applyPatches(doc, trashStory(doc, book.project.id, ctx))
    expect(doc.entities[r.entity.id]!.containerId).toBe(doc.space.id)
    expect(doc.projects[book.project.id]!.deletedAt).toBeDefined()
  })
})
