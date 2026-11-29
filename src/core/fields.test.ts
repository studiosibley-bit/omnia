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
