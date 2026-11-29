import { describe, expect, it } from 'vitest'
import { consolidateV5 } from './migrations'
import type { Entity, EntityType, Space } from './model/types'
import { testContext } from './testing'

const space = (kind: Space['kind']): Space =>
  ({
    id: 's',
    kind,
    title: 'T',
    description: '',
    color: 'violet',
    createdAt: 0,
    updatedAt: 0,
  }) as Space

const type = (id: string, presetKey: string, name = presetKey): EntityType =>
  ({
    id,
    spaceId: 's',
    presetKey,
    name,
    pluralName: name + 's',
    icon: 'User',
    color: 'violet',
    order: 1,
    layout: 'standard',
    listView: 'gallery',
    fieldDefs: [],
    createdAt: 0,
    updatedAt: 0,
  }) as EntityType

const entity = (id: string, typeId: string, fields: Entity['fields'] = []): Entity => ({
  id,
  spaceId: 's',
  containerId: 's',
  typeId,
  title: id,
  summary: '',
  fields,
  tags: [],
  imageIds: [],
  createdAt: 0,
  updatedAt: 0,
})

describe('v5 consolidation', () => {
  it('moves Culture, Species… into Lore, keeping every field and recording the kind', () => {
    const types = [
      type('c', 'culture', 'Culture'),
      type('sp', 'species', 'Species'),
      type('ch', 'character'),
    ]
    const values = {
      id: 'f1',
      label: 'Values',
      kind: 'longText' as const,
      value: 'Honour above all',
    }
    const entities = [
      entity('tidefolk', 'c', [values]),
      entity('selkie', 'sp'),
      entity('maren', 'ch'),
    ]

    const out = consolidateV5(space('story'), types, entities, testContext())
    const lore = out.types.find((t) => t.presetKey === 'lore')!
    expect(lore).toMatchObject({ name: 'Lore', layout: 'lore' })

    const tidefolk = out.entities.find((e) => e.id === 'tidefolk')!
    expect(tidefolk.typeId).toBe(lore.id)
    expect(tidefolk.fields.find((f) => f.key === 'loreKind')!.value).toBe('Culture')
    expect(tidefolk.fields).toContainEqual(values) // nothing lost
    expect(out.entities.find((e) => e.id === 'selkie')!.fields[0]!.value).toBe('Species')
    expect(out.entities.find((e) => e.id === 'maren')).toBeUndefined() // characters untouched

    // Old types are retired (soft-deleted), not destroyed.
    expect(out.types.find((t) => t.id === 'c')!.deletedAt).toBeDefined()
    expect(out.types.find((t) => t.id === 'ch')).toBeUndefined()
  })

  it('renames Organization to Group unless the user renamed it', () => {
    const out = consolidateV5(
      space('story'),
      [type('o', 'organization', 'Organization')],
      [],
      testContext(),
    )
    expect(out.types[0]).toMatchObject({ name: 'Group', pluralName: 'Groups' })
    const custom = consolidateV5(
      space('story'),
      [type('o', 'organization', 'Guilds')],
      [],
      testContext(),
    )
    expect(custom.types).toHaveLength(0)
  })

  it('retires thin duplicate types only when empty', () => {
    const types = [type('p', 'place'), type('src', 'source')]
    const out = consolidateV5(space('planning'), types, [entity('x', 'src')], testContext())
    expect(out.types.map((t) => t.id)).toEqual(['p']) // Source has an entry, so it stays
  })

  it('is safe to run twice', () => {
    const types = [type('c', 'culture', 'Culture')]
    const ctx = testContext()
    const first = consolidateV5(space('story'), types, [entity('t', 'c')], ctx)
    const merged = types.map((t) => first.types.find((x) => x.id === t.id) ?? t)
    const again = consolidateV5(
      space('story'),
      [...merged, ...first.types.filter((t) => t.presetKey === 'lore')],
      first.entities,
      ctx,
    )
    expect(again.entities).toHaveLength(0)
    expect(again.types).toHaveLength(0)
  })
})
