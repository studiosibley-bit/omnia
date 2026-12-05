/** Undo says what it does (audit S3, D84). */
import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { record, emptyHistory, undo } from './history'
import { createEntity, createProject, updateEntity } from './ops'
import type { Patch } from './patch'
import * as plans from './plans'
import { testSpace, typeByKey } from './testing'
import { undoSubject } from './undoSubject'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  let history = emptyHistory()
  const perform = <R extends { patches: Patch[] } | Patch[]>(label: string, r: R): R => {
    const patches = Array.isArray(r) ? r : r.patches
    doc = applyPatches(doc, patches)
    history = record(history, { label, patches, at: t.ctx.now() })
    return r
  }
  const last = () => history.past.at(-1)!
  const undoLast = () => {
    const step = undo(history)!
    history = step.history
    doc = applyPatches(doc, step.patches)
  }
  return { ...t, doc: () => doc, perform, last, undoLast }
}

describe('naming an undo step', () => {
  it('names the entry and links to it', () => {
    const s = setup()
    const { entity } = s.perform(
      'New entry',
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'character').id, title: 'Nell' }, s.ctx),
    )
    s.perform('Rename entry', updateEntity(s.doc(), entity.id, { title: 'Nell Harrow' }, s.ctx))
    expect(undoSubject(s.last(), s.doc())).toEqual({
      text: 'Rename entry — Nell Harrow',
      path: `/space/${s.doc().space.id}/entry/${entity.id}`,
    })
  })

  it('names the story for plan changes, and drops the link once the thing is gone', () => {
    const s = setup()
    const { project } = s.perform(
      'New story',
      createProject(s.doc(), { title: 'The Glass Orchard', kind: 'novel' }, s.ctx),
    )
    s.perform('Start planning', plans.startPlan(s.doc(), project.id, 'three-act', s.ctx))
    expect(undoSubject(s.last(), s.doc()).text).toBe('Start planning — The Glass Orchard')

    s.undoLast()
    s.undoLast()
    // The story was undone away: still named, but nothing to show.
    const created = { label: 'New story', patches: [], at: 0 }
    expect(undoSubject(created, s.doc())).toEqual({ text: 'New story' })
  })

  it("doesn't repeat a name the label already has", () => {
    const s = setup()
    const { entity } = s.perform(
      'Moved “Nell” to the trash',
      createEntity(s.doc(), { typeId: typeByKey(s.doc(), 'character').id, title: 'Nell' }, s.ctx),
    )
    expect(undoSubject(s.last(), s.doc()).text).toBe('Moved “Nell” to the trash')
    expect(entity.title).toBe('Nell')
  })
})
