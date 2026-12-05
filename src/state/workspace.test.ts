import { describe, expect, it, vi } from 'vitest'
import { sequentialIds } from '../core/ids'
import * as ops from '../core/ops'
import { typeByKey } from '../core/testing'
import { createMemoryAdapter } from '../storage/memory'
import { createWorkspaceStore, liveSpaces, trashedSpaces } from './workspace'

function setup() {
  const adapter = createMemoryAdapter()
  let t = 1_000
  const store = createWorkspaceStore({
    adapter,
    now: () => (t += 10),
    newId: sequentialIds(),
    saveDelay: 10_000, // tests flush explicitly
    retryDelay: 10_000,
  })
  return { adapter, store, s: () => store.getState() }
}

async function withSpace() {
  const env = setup()
  await env.s().init()
  const created = env
    .s()
    .perform('New space', (ctx) => ops.createSpace({ title: 'Tidelands', kind: 'story' }, ctx))!
  await env.s().openSpace(created.space.id)
  return { ...env, spaceId: created.space.id }
}

describe('workspace store', () => {
  it('creates a space, saves it, and reloads it in a fresh session', async () => {
    const { adapter, store, s } = setup()
    await s().init()
    const result = s().perform('New space', (ctx) =>
      ops.createSpace({ title: 'Tidelands', kind: 'story' }, ctx),
    )
    expect(liveSpaces(s()).map((sp) => sp.title)).toEqual(['Tidelands'])
    expect(s().save.status).toBe('saving')

    await s().flush()
    expect(s().save.status).toBe('saved')

    // A brand-new store over the same storage = reopening the app.
    const reopened = createWorkspaceStore({ adapter })
    await reopened.getState().init()
    expect(reopened.getState().spaces.map((sp) => sp.title)).toEqual(['Tidelands'])
    expect(await reopened.getState().openSpace(result!.space.id)).toBe(true)
    expect(Object.keys(reopened.getState().doc!.entityTypes).length).toBeGreaterThan(0)
    store.getState()
  })

  it('edits inside an open space and persists them', async () => {
    const { s, adapter, spaceId } = await withSpace()
    const typeId = typeByKey(s().doc!, 'character').id
    const r = s().perform('New entry', (ctx, doc) =>
      ops.createEntity(doc!, { typeId, title: 'Maren' }, ctx),
    )!
    await s().flush()
    const stored = await adapter.loadSpace(spaceId)
    expect(stored!.entities[r.entity.id]!.title).toBe('Maren')
  })

  it('undo and redo update memory and storage', async () => {
    const { s, adapter, spaceId } = await withSpace()
    const typeId = typeByKey(s().doc!, 'character').id
    const r = s().perform('New entry', (ctx, doc) =>
      ops.createEntity(doc!, { typeId, title: 'Maren' }, ctx),
    )!

    expect(s().undo()).toBe('New entry')
    expect(s().doc!.entities[r.entity.id]).toBeUndefined()
    await s().flush()
    expect((await adapter.loadSpace(spaceId))!.entities[r.entity.id]).toBeUndefined()

    expect(s().redo()).toBe('New entry')
    await s().flush()
    expect((await adapter.loadSpace(spaceId))!.entities[r.entity.id]).toBeDefined()
  })

  it('merges typing into one undo step', async () => {
    const { s } = await withSpace()
    const typeId = typeByKey(s().doc!, 'character').id
    const { entity } = s().perform('New entry', (ctx, doc) =>
      ops.createEntity(doc!, { typeId, title: 'M' }, ctx),
    )!
    for (const title of ['Ma', 'Mar', 'Maren']) {
      s().perform('Rename', (ctx, doc) => ops.updateEntity(doc!, entity.id, { title }, ctx), {
        coalesceKey: `title:${entity.id}`,
      })
    }
    s().undo()
    expect(s().doc!.entities[entity.id]!.title).toBe('M')
  })

  it('reports refused operations without throwing', async () => {
    const { s } = await withSpace()
    const result = s().perform('Bad', (ctx, doc) =>
      ops.createEntity(doc!, { typeId: 'missing', title: 'x' }, ctx),
    )
    expect(result).toBeNull()
    expect(s().lastError).toMatch(/not found/)
    expect(s().history.past).toHaveLength(0)
  })

  it('keeps unsaved changes and retries when a write fails', async () => {
    const { s, adapter, spaceId } = await withSpace()
    await s().flush()
    adapter.failNextWrite()
    const typeId = typeByKey(s().doc!, 'note').id
    const r = s().perform('New note', (ctx, doc) =>
      ops.createEntity(doc!, { typeId, title: 'Tide tables' }, ctx),
    )!

    await s().flush()
    expect(s().save.status).toBe('error')
    expect((await adapter.loadSpace(spaceId))!.entities[r.entity.id]).toBeUndefined()

    await s().flush() // the retry
    expect(s().save.status).toBe('saved')
    expect((await adapter.loadSpace(spaceId))!.entities[r.entity.id]).toBeDefined()
  })

  it('moves spaces to the trash, restores them, and purges them', async () => {
    const { s, adapter, spaceId } = await withSpace()
    await s().closeSpace()
    const space = s().spaces[0]!
    s().perform('Delete space', (ctx) => ops.trashSpace(space, ctx))
    expect(liveSpaces(s())).toHaveLength(0)
    expect(trashedSpaces(s())).toHaveLength(1)

    s().undo()
    expect(liveSpaces(s())).toHaveLength(1)

    await s().purgeSpace(spaceId)
    expect(s().spaces).toHaveLength(0)
    expect(await adapter.loadSpace(spaceId)).toBeNull()
  })

  it('opening a space starts a fresh undo history', async () => {
    const { s, spaceId } = await withSpace()
    expect(s().history.past).toHaveLength(0)
    expect(await s().openSpace('nope')).toBe(false)
    expect(s().doc!.space.id).toBe(spaceId)
  })
})

describe('safety net', () => {
  it('exports a space and imports it back as an independent copy', async () => {
    const { s, spaceId } = await withSpace()
    const typeId = typeByKey(s().doc!, 'character').id
    s().perform('New', (ctx, d) => ops.createEntity(d!, { typeId, title: 'Maren' }, ctx))
    const bytes = await s().exportSpaceFile(spaceId)
    const [copy] = await s().importSpaceFile(bytes)
    expect(copy!.title).toBe('Tidelands (copy)')
    expect(copy!.id).not.toBe(spaceId)
    expect(liveSpaces(s())).toHaveLength(2)

    await s().openSpace(copy!.id)
    expect(Object.values(s().doc!.entities).map((e) => e.title)).toEqual(['Maren'])
    // Editing the copy leaves the original alone.
    const maren = Object.values(s().doc!.entities)[0]!
    s().perform('Rename', (ctx, d) => ops.updateEntity(d!, maren.id, { title: 'Ilse' }, ctx))
    await s().openSpace(spaceId)
    expect(Object.values(s().doc!.entities)[0]!.title).toBe('Maren')
  })

  it('takes a daily snapshot when a space is opened, and restores it as a copy', async () => {
    const { s, spaceId } = await withSpace()
    // Opening twice at once (as React does in development) still makes only one.
    void s().openSpace(spaceId)
    await vi.waitFor(async () => expect(await s().listSnapshots(spaceId)).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 30))
    expect(await s().listSnapshots(spaceId)).toHaveLength(1)
    await s().openSpace(spaceId) // same day: no second automatic snapshot
    await new Promise((r) => setTimeout(r, 20))
    const snaps = await s().listSnapshots(spaceId)
    expect(snaps).toHaveLength(1)
    const restored = await s().restoreSnapshot(snaps[0]!.id)
    expect(restored!.title).toMatch(/^Tidelands \(restored from /)
    expect(s().spaces.find((sp) => sp.id === restored!.id)!.title).toBe(restored!.title)
    // The copy knows where it came from (S6).
    expect(restored!.copyOf).toMatchObject({ title: 'Tidelands', how: 'snapshot' })
  })

  it('duplicates a space under a name of its own (S7, S9)', async () => {
    const { s, spaceId } = await withSpace()
    const first = await s().duplicateSpace(spaceId)
    const second = await s().duplicateSpace(spaceId)
    expect(first!.title).toBe('Tidelands (copy)')
    expect(second!.title).toBe('Tidelands (copy 2)')
    expect(first!.copyOf).toMatchObject({ title: 'Tidelands', how: 'duplicate' })
    // Exporting a copy and importing it again doesn't claim to be a copy of a copy.
    const [again] = await s().importSpaceFile(await s().exportSpaceFile(first!.id))
    expect(again!.title).toBe('Tidelands (copy 3)')
    expect(again!.copyOf).toBeUndefined()
  })

  it('backs up everything and remembers when', async () => {
    const { s } = await withSpace()
    expect(await s().getSetting('lastBackupAt')).toBeUndefined()
    const bytes = await s().backupAll()
    expect(bytes.byteLength).toBeGreaterThan(100)
    expect(await s().getSetting('lastBackupAt')).toBeTypeOf('number')
  })
})
