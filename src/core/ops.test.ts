import { describe, expect, it } from 'vitest'
import { applyPatches, entitiesOfType, entityTypesInOrder } from './doc'
import { connectionsOf, fieldRefs, linkKinds } from './graph'
import { invertPatches } from './patch'
import * as ops from './ops'
import { PRESETS } from './presets'
import { testSpace, typeByKey } from './testing'

describe('spaces', () => {
  it('creates a space with the presets for its kind', () => {
    for (const kind of ['story', 'planning', 'research'] as const) {
      const { doc } = testSpace(kind)
      expect(entityTypesInOrder(doc).map((t) => t.presetKey)).toEqual(
        PRESETS[kind].map((p) => p.key),
      )
    }
  })

  it('a story space keeps its research next to the book: Sources, with quotes (D116)', () => {
    const { doc } = testSpace('story')
    const sources = typeByKey(doc, 'source')
    expect(sources).toMatchObject({ pluralName: 'Sources', layout: 'reference' })
    expect(
      entityTypesInOrder(doc)
        .map((t) => t.pluralName)
        .slice(-2),
    ).toEqual(['Sources', 'Notes'])
  })

  it('gives each preset field a unique id', () => {
    const { doc } = testSpace('story')
    const ids = Object.values(doc.entityTypes).flatMap((t) => t.fieldDefs.map((f) => f.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('trims titles and falls back when empty', () => {
    const { ctx } = testSpace()
    expect(ops.createSpace({ title: '  The   Salt Road ', kind: 'story' }, ctx).space.title).toBe(
      'The Salt Road',
    )
    expect(ops.createSpace({ title: '   ', kind: 'planning' }, ctx).space.title).toBe(
      'Untitled space',
    )
  })

  it('trashes and restores a space', () => {
    const { space, ctx } = testSpace()
    const [trashed] = ops.trashSpace(space, ctx)
    expect(trashed!.after!.deletedAt).toBeDefined()
    const restored = ops.restoreSpace(trashed!.after as typeof space, ctx)
    expect(restored[0]!.after!.deletedAt).toBeUndefined()
  })
})

describe('entities', () => {
  it('creates an entity with fields copied from its type', () => {
    const { doc, ctx } = testSpace()
    const character = typeByKey(doc, 'character')
    const { entity } = ops.createEntity(doc, { typeId: character.id, title: 'Maren Ashvale' }, ctx)
    expect(entity.fields.map((f) => f.label)).toEqual(character.fieldDefs.map((d) => d.label))
    // Fields are copies with their own ids, so editing an entry never changes the type.
    expect(entity.fields[0]!.id).not.toBe(character.fieldDefs[0]!.id)
    expect(entity.containerId).toBe(doc.space.id)
  })

  it('edits field values, labels and order without touching other entries', () => {
    let { doc, ctx } = testSpace()
    const typeId = typeByKey(doc, 'character').id
    const a = ops.createEntity(doc, { typeId, title: 'Maren' }, ctx)
    doc = applyPatches(doc, a.patches)
    const b = ops.createEntity(doc, { typeId, title: 'Ilse' }, ctx)
    doc = applyPatches(doc, b.patches)

    const age = a.entity.fields.find((f) => f.label === 'Age')!
    doc = applyPatches(doc, ops.setFieldValue(doc, a.entity.id, age.id, '41', ctx))
    doc = applyPatches(
      doc,
      ops.updateField(doc, a.entity.id, age.id, { label: 'Age (book one)' }, ctx),
    )
    doc = applyPatches(doc, ops.moveField(doc, a.entity.id, age.id, 0, ctx))

    const maren = doc.entities[a.entity.id]!
    expect(maren.fields[0]).toMatchObject({ label: 'Age (book one)', value: '41' })
    expect(doc.entities[b.entity.id]!.fields.find((f) => f.label === 'Age')!.value).toBe('')
  })

  it('adds custom fields of any kind', () => {
    let { doc, ctx } = testSpace()
    const { entity, patches } = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'location').id, title: 'Saltmere' },
      ctx,
    )
    doc = applyPatches(doc, patches)
    const added = ops.addField(doc, entity.id, { label: 'Population', kind: 'number' }, ctx)
    doc = applyPatches(doc, added.patches)
    const field = doc.entities[entity.id]!.fields.at(-1)!
    expect(field).toMatchObject({ label: 'Population', kind: 'number', value: null })
  })

  it('normalises tags (trim, dedupe case-insensitively)', () => {
    expect(ops.normaliseTags([' Keeper ', 'keeper', 'book  one', ''])).toEqual([
      'Keeper',
      'book one',
    ])
  })

  it('rejects unknown types and projects', () => {
    const { doc, ctx } = testSpace()
    expect(() => ops.createEntity(doc, { typeId: 'nope', title: 'x' }, ctx)).toThrow(ops.OpError)
    expect(() =>
      ops.createEntity(
        doc,
        { typeId: typeByKey(doc, 'note').id, title: 'x', containerId: 'nope' },
        ctx,
      ),
    ).toThrow(ops.OpError)
  })

  it('can belong to a project in the same space', () => {
    let { doc, ctx } = testSpace()
    const p = ops.createProject(doc, { title: 'Book One', kind: 'novel' }, ctx)
    doc = applyPatches(doc, p.patches)
    const { entity } = ops.createEntity(
      doc,
      {
        typeId: typeByKey(doc, 'event').id,
        title: 'The bell goes quiet',
        containerId: p.project.id,
      },
      ctx,
    )
    expect(entity.containerId).toBe(p.project.id)
  })
})

describe('links and backlinks', () => {
  function world() {
    let { doc, ctx } = testSpace()
    const make = (typeKey: string, title: string) => {
      const r = ops.createEntity(doc, { typeId: typeByKey(doc, typeKey).id, title }, ctx)
      doc = applyPatches(doc, r.patches)
      return r.entity
    }
    const maren = make('character', 'Maren')
    const ilse = make('character', 'Ilse')
    const light = make('location', 'The Gullet Light')
    const link = (fromId: string, toId: string, kind: string, directed = true) => {
      const r = ops.addLink(doc, { fromId, toId, kind, directed }, ctx)
      doc = applyPatches(doc, r.patches)
      return r.link
    }
    return {
      get doc() {
        return doc
      },
      set doc(d) {
        doc = d
      },
      ctx,
      maren,
      ilse,
      light,
      link,
    }
  }

  it('shows a link from both ends without storing it twice', () => {
    const w = world()
    w.link(w.maren.id, w.light.id, 'lives at')
    expect(connectionsOf(w.doc, w.maren.id)).toMatchObject([
      { other: { title: 'The Gullet Light' }, direction: 'out' },
    ])
    expect(connectionsOf(w.doc, w.light.id)).toMatchObject([
      { other: { title: 'Maren' }, direction: 'in' },
    ])
    expect(Object.keys(w.doc.links)).toHaveLength(1)
  })

  it('treats undirected links as outgoing from both sides', () => {
    const w = world()
    w.link(w.maren.id, w.ilse.id, 'sibling of', false)
    expect(connectionsOf(w.doc, w.ilse.id)[0]!.direction).toBe('out')
  })

  it('hides connections to trashed entries and brings them back on restore', () => {
    const w = world()
    w.link(w.maren.id, w.light.id, 'lives at')
    w.doc = applyPatches(w.doc, ops.trashEntity(w.doc, w.light.id, w.ctx))
    expect(connectionsOf(w.doc, w.maren.id)).toHaveLength(0)
    w.doc = applyPatches(w.doc, ops.restoreEntity(w.doc, w.light.id, w.ctx))
    expect(connectionsOf(w.doc, w.maren.id)).toHaveLength(1)
  })

  it('purging an entry removes its links too', () => {
    const w = world()
    w.link(w.maren.id, w.light.id, 'lives at')
    w.link(w.ilse.id, w.light.id, 'lives at')
    w.doc = applyPatches(w.doc, ops.purgeEntity(w.doc, w.light.id))
    expect(w.doc.entities[w.light.id]).toBeUndefined()
    expect(Object.keys(w.doc.links)).toHaveLength(0)
  })

  it('refuses self-links', () => {
    const w = world()
    expect(() => w.link(w.maren.id, w.maren.id, 'is')).toThrow(ops.OpError)
  })

  it('stores entity-reference fields as links and cleans them up with the field', () => {
    const w = world()
    const r = ops.addField(w.doc, w.maren.id, { label: 'Home', kind: 'entityRef' }, w.ctx)
    w.doc = applyPatches(w.doc, r.patches)
    const l = ops.addLink(
      w.doc,
      { fromId: w.maren.id, toId: w.light.id, kind: 'Home', fieldId: r.field.id },
      w.ctx,
    )
    w.doc = applyPatches(w.doc, l.patches)
    expect(fieldRefs(w.doc, w.maren.id, r.field.id).map((c) => c.other.title)).toEqual([
      'The Gullet Light',
    ])
    expect(linkKinds(w.doc)).toEqual([]) // field links don't pollute the link-kind suggestions

    w.doc = applyPatches(w.doc, ops.removeField(w.doc, w.maren.id, r.field.id, w.ctx))
    expect(Object.keys(w.doc.links)).toHaveLength(0)
  })

  it('suggests link kinds by popularity', () => {
    const w = world()
    w.link(w.maren.id, w.light.id, 'lives at')
    w.link(w.ilse.id, w.light.id, 'lives at')
    w.link(w.maren.id, w.ilse.id, 'sister of')
    expect(linkKinds(w.doc)).toEqual(['lives at', 'sister of'])
  })
})

describe('undo via inverse patches', () => {
  it('returns the doc to exactly its previous state', () => {
    let { doc, ctx } = testSpace()
    const original = doc
    const { patches } = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'character').id, title: 'Maren' },
      ctx,
    )
    doc = applyPatches(doc, patches)
    doc = applyPatches(doc, invertPatches(patches))
    expect(doc).toEqual(original)
  })

  it('lists entities of a type alphabetically, ignoring trashed ones', () => {
    let { doc, ctx } = testSpace()
    const typeId = typeByKey(doc, 'character').id
    for (const title of ['wren', 'Ilse', 'Maren']) {
      doc = applyPatches(doc, ops.createEntity(doc, { typeId, title }, ctx).patches)
    }
    const wren = Object.values(doc.entities).find((e) => e.title === 'wren')!
    expect(entitiesOfType(doc, typeId).map((e) => e.title)).toEqual(['Ilse', 'Maren', 'wren'])
    doc = applyPatches(doc, ops.trashEntity(doc, wren.id, ctx))
    expect(entitiesOfType(doc, typeId).map((e) => e.title)).toEqual(['Ilse', 'Maren'])
  })
})

describe('entry titles', () => {
  it('keeps titles as typed while editing, then tidies them', () => {
    let { doc, ctx } = testSpace()
    const typeId = typeByKey(doc, 'character').id
    const { entity, patches } = ops.createEntity(doc, { typeId, title: 'Maren' }, ctx)
    doc = applyPatches(doc, patches)

    doc = applyPatches(doc, ops.updateEntity(doc, entity.id, { title: '  Maren  Ash ' }, ctx))
    expect(doc.entities[entity.id]!.title).toBe('  Maren  Ash ')
    doc = applyPatches(doc, ops.finishEntityTitle(doc, entity.id, ctx))
    expect(doc.entities[entity.id]!.title).toBe('Maren Ash')
    expect(ops.finishEntityTitle(doc, entity.id, ctx)).toEqual([])

    doc = applyPatches(doc, ops.updateEntity(doc, entity.id, { title: '   ' }, ctx))
    doc = applyPatches(doc, ops.finishEntityTitle(doc, entity.id, ctx))
    expect(doc.entities[entity.id]!.title).toBe('Untitled character')
  })

  it('never stores line breaks in a title', () => {
    let { doc, ctx } = testSpace()
    const { entity, patches } = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'note').id, title: 'x' },
      ctx,
    )
    doc = applyPatches(doc, patches)
    doc = applyPatches(doc, ops.updateEntity(doc, entity.id, { title: 'a\nb' }, ctx))
    expect(doc.entities[entity.id]!.title).toBe('a b')
  })
})

describe('a new entry named with an @-mention', () => {
  it('gets a plain name and is connected to whoever was mentioned', () => {
    let { doc, ctx } = testSpace('planning')
    const bob = ops.createEntity(doc, { typeId: typeByKey(doc, 'person').id, title: 'Bob' }, ctx)
    doc = applyPatches(doc, bob.patches)
    const task = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'task').id, title: `Call @[Bob](${bob.entity.id}) today` },
      ctx,
    )
    doc = applyPatches(doc, task.patches)
    expect(doc.entities[task.entity.id]!.title).toBe('Call Bob today')
    expect(connectionsOf(doc, task.entity.id).map((c) => [c.other.title, c.link.kind])).toEqual([
      ['Bob', 'involves'],
    ])
  })
})
