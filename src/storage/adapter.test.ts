import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { applyPatches, emptyDoc } from '../core/doc'
import * as ops from '../core/ops'
import { patchesToChanges } from '../core/patch'
import { testContext, typeByKey } from '../core/testing'
import type { StorageAdapter } from './adapter'
import { createIndexedDbAdapter, openDatabase } from './indexeddb'
import { createMemoryAdapter } from './memory'

/*
 * The same contract is checked against every adapter, so a future file or
 * cloud adapter only needs to pass these tests to be a drop-in replacement.
 */

let dbCounter = 0
const adapters: Array<[string, () => StorageAdapter]> = [
  ['memory', () => createMemoryAdapter()],
  ['indexeddb', () => createIndexedDbAdapter(openDatabase(`test-${++dbCounter}`))],
]

describe.each(adapters)('%s adapter', (_name, make) => {
  let adapter: StorageAdapter
  afterEach(() => adapter?.close())

  async function seed() {
    adapter = make()
    const ctx = testContext()
    const { space, patches } = ops.createSpace({ title: 'The Tidelands', kind: 'story' }, ctx)
    let doc = applyPatches(emptyDoc(space), patches)
    const maren = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'character').id, title: 'Maren' },
      ctx,
    )
    doc = applyPatches(doc, maren.patches)
    const light = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'location').id, title: 'The Light' },
      ctx,
    )
    doc = applyPatches(doc, light.patches)
    const link = ops.addLink(
      doc,
      { fromId: maren.entity.id, toId: light.entity.id, kind: 'lives at' },
      ctx,
    )
    doc = applyPatches(doc, link.patches)
    await adapter.write(
      patchesToChanges([...patches, ...maren.patches, ...light.patches, ...link.patches]),
    )
    return { ctx, doc, space }
  }

  it('round-trips a whole space', async () => {
    const { doc, space } = await seed()
    expect(await adapter.listSpaces()).toEqual([space])
    expect(await adapter.loadSpace(space.id)).toEqual(doc)
  })

  it('returns null for an unknown space', async () => {
    adapter = make()
    expect(await adapter.loadSpace('nope')).toBeNull()
  })

  it('applies updates and deletes', async () => {
    const { doc, ctx, space } = await seed()
    const maren = Object.values(doc.entities).find((e) => e.title === 'Maren')!
    const link = Object.values(doc.links)[0]!
    await adapter.write(
      patchesToChanges([
        ...ops.updateEntity(doc, maren.id, { title: 'Maren Ashvale' }, ctx),
        ...ops.removeLink(doc, link.id),
      ]),
    )
    const loaded = (await adapter.loadSpace(space.id))!
    expect(loaded.entities[maren.id]!.title).toBe('Maren Ashvale')
    expect(Object.keys(loaded.links)).toHaveLength(0)
  })

  it('keeps spaces separate and purges one completely', async () => {
    const { space } = await seed()
    const ctx = testContext(5_000)
    const other = ops.createSpace(
      { title: 'Garden plans', kind: 'planning' },
      { ...ctx, newId: () => `other-${Math.random()}` },
    )
    await adapter.write(patchesToChanges(other.patches))

    const tidelands = (await adapter.loadSpace(space.id))!
    expect(Object.values(tidelands.entityTypes).every((t) => t.spaceId === space.id)).toBe(true)

    await adapter.purgeSpace(space.id)
    expect(await adapter.loadSpace(space.id)).toBeNull()
    expect((await adapter.listSpaces()).map((s) => s.title)).toEqual(['Garden plans'])
    expect(await adapter.loadSpace(other.space.id)).not.toBeNull()
  })

  it('stores pictures apart from the data, and purges them with their space', async () => {
    const { space } = await seed()
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer
    const image = {
      id: 'img1',
      spaceId: space.id,
      data: bytes,
      mime: 'image/webp',
      width: 2,
      height: 2,
      createdAt: 1,
    }
    await adapter.putImage(image)
    const loaded = await adapter.getImage('img1')
    expect(loaded).toMatchObject({ id: 'img1', mime: 'image/webp', width: 2 })
    expect([...new Uint8Array(loaded!.data)]).toEqual([1, 2, 3, 4])
    await adapter.purgeSpace(space.id)
    expect(await adapter.getImage('img1')).toBeUndefined()
  })

  it('keeps snapshots per space, newest first, and purges them with the space', async () => {
    const { space } = await seed()
    const snap = (id: string, createdAt: number) => ({
      id,
      spaceId: space.id,
      createdAt,
      reason: 'auto' as const,
      size: 2,
      data: new Uint8Array([1, 2]).buffer,
    })
    await adapter.putSnapshot(snap('a', 1))
    await adapter.putSnapshot(snap('b', 2))
    expect((await adapter.listSnapshots(space.id)).map((x) => x.id)).toEqual(['b', 'a'])
    expect([...new Uint8Array((await adapter.getSnapshot('a'))!.data)]).toEqual([1, 2])
    await adapter.deleteSnapshot('a')
    expect(await adapter.listSnapshots(space.id)).toHaveLength(1)
    await adapter.purgeSpace(space.id)
    expect(await adapter.listSnapshots(space.id)).toHaveLength(0)
  })

  it('stores settings', async () => {
    adapter = make()
    expect(await adapter.getSetting('lastBackupAt')).toBeUndefined()
    await adapter.setSetting('lastBackupAt', 123)
    expect(await adapter.getSetting('lastBackupAt')).toBe(123)
  })
})
