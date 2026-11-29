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
