import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { MIGRATIONS, openDatabase, SCHEMA_VERSION, type DbMigration } from './indexeddb'

describe('database migrations', () => {
  it('versions are strictly increasing and start at 1', () => {
    expect(MIGRATIONS[0]!.version).toBe(1)
    MIGRATIONS.forEach((m, i) => {
      if (i > 0) expect(m.version).toBeGreaterThan(MIGRATIONS[i - 1]!.version)
    })
    expect(SCHEMA_VERSION).toBe(MIGRATIONS.at(-1)!.version)
  })

  it('upgrades an existing database without losing data', async () => {
    // Simulate a user who installed an older version of the app.
    const name = 'migration-test'
    const v1 = openDatabase(name, MIGRATIONS.slice(0, 1))
    await v1
      .table('entities')
      .put({ id: 'e1', spaceId: 's1', typeId: 't1', title: 'Maren', summary: '' })
    v1.close()

    // A hypothetical future migration that adds an index and back-fills a field.
    const v2: DbMigration = {
      version: 2,
      stores: { entities: 'id, spaceId, typeId, updatedAt' },
      upgrade: (tx) =>
        tx
          .table('entities')
          .toCollection()
          .modify((e: { updatedAt?: number }) => {
            e.updatedAt ??= 0
          }),
    }
    const upgraded = openDatabase(name, [...MIGRATIONS.slice(0, 1), v2])
    const entity = await upgraded.table('entities').get('e1')
    expect(entity).toMatchObject({ title: 'Maren', updatedAt: 0 })
    expect(upgraded.verno).toBe(2)
    // The new index works.
    expect(await upgraded.table('entities').where('updatedAt').equals(0).count()).toBe(1)
    upgraded.close()
  })
})

describe('v1 → v2 upgrade on a real (fake) IndexedDB', () => {
  it('adds layouts and field keys to data saved by the previous version', async () => {
    const name = 'v2-upgrade-test'
    const v1 = openDatabase(name, MIGRATIONS.slice(0, 1))
    await v1
      .table('spaces')
      .put({ id: 's1', kind: 'story', title: 'Old', createdAt: 0, updatedAt: 0 })
    await v1.table('entityTypes').put({
      id: 't1',
      spaceId: 's1',
      presetKey: 'location',
      name: 'Location',
      pluralName: 'Locations',
      fieldDefs: [{ id: 'd1', label: 'Part of', kind: 'entityRef' }],
    })
    await v1.table('entities').put({
      id: 'e1',
      spaceId: 's1',
      typeId: 't1',
      title: 'Saltmere',
      fields: [{ id: 'f1', label: 'Part of', kind: 'entityRef', value: null }],
    })
    v1.close()

    const db = openDatabase(name)
    const type = await db.table('entityTypes').get('t1')
    const entity = await db.table('entities').get('e1')
    expect(type).toMatchObject({ layout: 'place', listView: 'tree' }) // Location, unchanged by v5
    expect(type.fieldDefs[0].key).toBe('partOf')
    expect(entity.fields[0].key).toBe('partOf')
    expect(entity.title).toBe('Saltmere')
    db.close()
  })
})

describe('v2 → v3 upgrade on a real (fake) IndexedDB', () => {
  it('converts saved note text to bullets', async () => {
    const name = 'v3-upgrade-test'
    const v2 = openDatabase(name, MIGRATIONS.slice(0, 2))
    await v2.table('entityTypes').put({
      id: 't1',
      spaceId: 's1',
      presetKey: 'note',
      layout: 'outline',
      listView: 'documents',
      fieldDefs: [{ id: 'd1', label: 'Body', kind: 'longText' }],
    })
    await v2.table('entities').put({
      id: 'e1',
      spaceId: 's1',
      typeId: 't1',
      title: 'Tides',
      fields: [{ id: 'f1', label: 'Body', kind: 'longText', value: 'one\n  two' }],
    })
    v2.close()

    const db = openDatabase(name)
    const entity = await db.table('entities').get('e1')
    expect(entity.fields[0].kind).toBe('outline')
    expect(entity.fields[0].value.nodes[0].text).toBe('one')
    expect(entity.fields[0].value.nodes[0].children[0].text).toBe('two')
    db.close()
  })
})

describe('v4 → v5 upgrade on a real (fake) IndexedDB', () => {
  it('moves a saved Culture into Lore', async () => {
    const name = 'v5-upgrade-test'
    const v4 = openDatabase(name, MIGRATIONS.slice(0, 4))
    await v4
      .table('spaces')
      .put({ id: 's1', kind: 'story', title: 'Old', createdAt: 0, updatedAt: 0 })
    await v4.table('entityTypes').put({
      id: 't1',
      spaceId: 's1',
      presetKey: 'culture',
      name: 'Culture',
      pluralName: 'Cultures',
      order: 3,
      layout: 'article',
      listView: 'gallery',
      fieldDefs: [],
    })
    await v4.table('entities').put({
      id: 'e1',
      spaceId: 's1',
      typeId: 't1',
      title: 'Tidefolk',
      fields: [{ id: 'f1', label: 'Customs', kind: 'longText', value: 'Salt at the door' }],
    })
    v4.close()

    const db = openDatabase(name)
    const entity = await db.table('entities').get('e1')
    const lore = await db.table('entityTypes').get(entity.typeId)
    expect(lore).toMatchObject({ presetKey: 'lore', layout: 'lore' })
    expect(entity.fields.map((f: { label: string }) => f.label)).toEqual(['Kind', 'Customs'])
    expect((await db.table('entityTypes').get('t1')).deletedAt).toBeDefined()
    db.close()
  })
})

describe('v10 → v11 upgrade on a real (fake) IndexedDB', () => {
  it('gives drawn maps a Zones layer on top and moves districts onto it', async () => {
    const name = 'v11-upgrade-test'
    const v10 = openDatabase(name, MIGRATIONS.slice(0, 10))
    await v10.table('maps').put({
      id: 'm1',
      spaceId: 's1',
      title: 'Saltmere',
      style: 'atlas',
      atlas: {
        look: 'town',
        layers: [
          { id: 'l1', name: 'Geography' },
          { id: 'l2', name: 'Places' },
        ],
      },
    })
    await v10.table('maps').put({ id: 'm2', spaceId: 's1', title: 'Plot', style: 'branches' })
    await v10.table('mapItems').bulkPut([
      { id: 'a', spaceId: 's1', mapId: 'm1', kind: 'area', asset: 'area:district', layerId: 'l2' },
      { id: 'b', spaceId: 's1', mapId: 'm1', kind: 'area', asset: 'area:lake', layerId: 'l1' },
    ])
    v10.close()

    const db = openDatabase(name)
    const map = await db.table('maps').get('m1')
    const zones = map.atlas.layers.at(-1)
    expect(zones).toMatchObject({ name: 'Zones', role: 'zones' })
    expect((await db.table('mapItems').get('a')).layerId).toBe(zones.id)
    expect((await db.table('mapItems').get('b')).layerId).toBe('l1')
    expect((await db.table('maps').get('m2')).atlas).toBeUndefined()
    db.close()
  })
})

describe('v12 → v13 upgrade on a real (fake) IndexedDB', () => {
  it('moves scene drafts and their versions into documents (D69)', async () => {
    const name = 'v13-upgrade-test'
    const v12 = openDatabase(name, MIGRATIONS.slice(0, 12))
    await v12
      .table('spaces')
      .put({ id: 's1', kind: 'story', title: 'World', createdAt: 0, updatedAt: 0 })
    await v12.table('projects').put({ id: 'p1', spaceId: 's1', title: 'Book', kind: 'novel' })
    await v12.table('plans').put({
      id: 'v1',
      spaceId: 's1',
      projectId: 'p1',
      outline: {
        nodes: [
          {
            id: 'sc1',
            text: 'Arrival',
            kind: 'scene',
            children: [],
            draft: 'It was cold.\n\nThe lamp hummed.',
            draftAt: 50,
            revisions: [{ id: 'r', at: 10, text: 'It was cold.', note: 'First go' }],
          },
        ],
      },
    })
    v12.close()

    const db = openDatabase(name)
    const docs = await db.table('documents').where('spaceId').equals('s1').toArray()
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({
      planNodeId: 'sc1',
      projectId: 'p1',
      title: 'Arrival',
      words: 6,
    })
    const revs = await db.table('docRevisions').where('documentId').equals(docs[0].id).toArray()
    expect(revs.map((r: { label?: string }) => r.label)).toEqual(['First go'])
    const plan = await db.table('plans').get('v1')
    expect(plan.outline.nodes[0].draft).toBeUndefined()
    expect(plan.outline.nodes[0].text).toBe('Arrival')
    db.close()
  })
})
