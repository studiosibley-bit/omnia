import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { COALESCE_MS, emptyHistory, record, redo, undo } from './history'
import * as ops from './ops'
import { mergePatches, patchesToChanges, type Patch } from './patch'
import { testSpace, typeByKey } from './testing'

function setup() {
  let { doc, ctx } = testSpace()
  const created = ops.createEntity(
    doc,
    { typeId: typeByKey(doc, 'character').id, title: 'Maren' },
    ctx,
  )
  doc = applyPatches(doc, created.patches)
  return { doc, ctx, id: created.entity.id }
}

describe('history', () => {
  it('undoes and redoes a change', () => {
    let { doc, ctx, id } = setup()
    let history = emptyHistory()

    const patches = ops.updateEntity(doc, id, { title: 'Maren Ashvale' }, ctx)
    doc = applyPatches(doc, patches)
    history = record(history, { label: 'Rename', patches, at: ctx.now() })

    const u = undo(history)!
    doc = applyPatches(doc, u.patches)
    history = u.history
    expect(doc.entities[id]!.title).toBe('Maren')

    const r = redo(history)!
    doc = applyPatches(doc, r.patches)
    expect(doc.entities[id]!.title).toBe('Maren Ashvale')
    expect(undo(emptyHistory())).toBeNull()
    expect(redo(emptyHistory())).toBeNull()
  })

  it('merges rapid typing in the same field into one undo step', () => {
    let { doc, ctx, id } = setup()
    let history = emptyHistory()
    for (const title of ['M', 'Ma', 'Mar']) {
      const patches = ops.updateEntity(doc, id, { title }, ctx)
      doc = applyPatches(doc, patches)
      history = record(history, {
        label: 'Rename',
        patches,
        at: ctx.now(),
        coalesceKey: `title:${id}`,
      })
      ctx.advance(200)
    }
    expect(history.past).toHaveLength(1)
    doc = applyPatches(doc, undo(history)!.patches)
    expect(doc.entities[id]!.title).toBe('Maren')
  })

  it('starts a new undo step after a pause', () => {
    const { doc, ctx, id } = setup()
    let history = emptyHistory()
    history = record(history, {
      label: 'a',
      patches: ops.updateEntity(doc, id, { title: 'A' }, ctx),
      at: 0,
      coalesceKey: 'k',
    })
    history = record(history, {
      label: 'b',
      patches: ops.updateEntity(doc, id, { title: 'B' }, ctx),
      at: COALESCE_MS + 1,
      coalesceKey: 'k',
    })
    expect(history.past).toHaveLength(2)
  })

  it('clears redo after a new change', () => {
    const { doc, ctx, id } = setup()
    let history = record(emptyHistory(), {
      label: 'a',
      patches: ops.updateEntity(doc, id, { title: 'A' }, ctx),
      at: 0,
    })
    history = undo(history)!.history
    expect(history.future).toHaveLength(1)
    history = record(history, {
      label: 'b',
      patches: ops.updateEntity(doc, id, { title: 'B' }, ctx),
      at: 1,
    })
    expect(history.future).toHaveLength(0)
  })

  it('ignores empty changes', () => {
    const h = emptyHistory()
    expect(record(h, { label: 'noop', patches: [], at: 0 })).toBe(h)
  })
})

describe('patch helpers', () => {
  const rec = (title: string) => ({ id: 'e', title }) as never
  it('merge keeps the first before and the last after; create+delete cancels out', () => {
    const a: Patch = { table: 'entities', id: 'e', before: rec('1'), after: rec('2') }
    const b: Patch = { table: 'entities', id: 'e', before: rec('2'), after: rec('3') }
    expect(mergePatches([a], [b])).toEqual([
      { table: 'entities', id: 'e', before: rec('1'), after: rec('3') },
    ])

    const created: Patch = { table: 'links', id: 'l', before: null, after: rec('x') }
    const deleted: Patch = { table: 'links', id: 'l', before: rec('x'), after: null }
    expect(mergePatches([created], [deleted])).toEqual([])
  })

  it('turns patches into one write per record', () => {
    const changes = patchesToChanges([
      { table: 'entities', id: 'e', before: null, after: rec('1') },
      { table: 'entities', id: 'e', before: rec('1'), after: rec('2') },
      { table: 'links', id: 'l', before: rec('x'), after: null },
    ])
    expect(changes).toEqual([
      { table: 'entities', op: 'put', record: rec('2') },
      { table: 'links', op: 'delete', id: 'l' },
    ])
  })
})
