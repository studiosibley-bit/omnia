import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import {
  backupDue,
  exportBackup,
  exportSpace,
  importFile,
  ImportError,
  referencedImageIds,
} from './exchange'
import { sequentialIds } from './ids'
import { mentionedIds, mentionToken } from './mentions'
import type { ImageRecord, Outline } from './model/types'
import * as maps from './maps'
import { startPlan, updatePlan } from './plans'
import * as ops from './ops'
import { testSpace, typeByKey } from './testing'

function world() {
  let { doc, ctx } = testSpace()
  const make = (key: string, title: string) => {
    const r = ops.createEntity(doc, { typeId: typeByKey(doc, key).id, title }, ctx)
    doc = applyPatches(doc, r.patches)
    return r.entity
  }
  const maren = make('character', 'Maren')
  const note = make('note', 'Ideas')
  const body = note.fields.find((f) => f.key === 'body')!
  doc = applyPatches(
    doc,
    ops.setFieldValue(
      doc,
      note.id,
      body.id,
      { nodes: [{ id: 'n1', text: `ask ${mentionToken(maren.id, 'Maren')}`, children: [] }] },
      ctx,
    ),
  )
  doc = applyPatches(doc, ops.updateEntity(doc, maren.id, { imageIds: ['img1'] }, ctx))
  doc = applyPatches(
    doc,
    ops.addLink(doc, { fromId: note.id, toId: maren.id, kind: 'about' }, ctx).patches,
  )
  const image: ImageRecord = {
    id: 'img1',
    spaceId: doc.space.id,
    data: new Uint8Array([9, 8, 7]).buffer,
    mime: 'image/webp',
    width: 3,
    height: 1,
    createdAt: 1,
  }
  return { doc, maren, note, image }
}

describe('.storyworld export / import', () => {
  it('round-trips a space as a fresh copy with every reference renewed', () => {
    const { doc, maren, note, image } = world()
    expect(referencedImageIds(doc)).toEqual(['img1'])
    const bytes = exportSpace(doc, [image])
    const [copy] = importFile(bytes, sequentialIds('new'))

    expect(copy!.space.title).toBe(doc.space.title)
    expect(copy!.space.id).not.toBe(doc.space.id)
    expect(copy!.entities).toHaveLength(Object.keys(doc.entities).length)
    expect(copy!.entityTypes).toHaveLength(Object.keys(doc.entityTypes).length)

    const newMaren = copy!.entities.find((e) => e.title === 'Maren')!
    const newNote = copy!.entities.find((e) => e.title === 'Ideas')!
    expect(newMaren.id).not.toBe(maren.id)
    expect(newMaren.spaceId).toBe(copy!.space.id)
    expect(copy!.entityTypes.some((t) => t.id === newMaren.typeId)).toBe(true)

    // The @-mention in the note now points at the copied Maren.
    const bullets = newNote.fields.find((f) => f.key === 'body')!.value as Outline
    expect(mentionedIds(bullets.nodes[0]!.text)).toEqual([newMaren.id])
    // Links and pictures follow too.
    expect(copy!.links[0]).toMatchObject({ fromId: newNote.id, toId: newMaren.id })
    expect(newMaren.imageIds).toEqual([copy!.images[0]!.id])
    expect([...new Uint8Array(copy!.images[0]!.data)]).toEqual([9, 8, 7])
    void note
  })

  it('carries maps, their cards, branches and lines — and older files without maps still open', () => {
    let { doc } = world()
    const { ctx } = testSpace()
    const maren = Object.values(doc.entities).find((e) => e.title === 'Maren')!
    const made = maps.createMap(doc, { title: 'Plot', style: 'branches' }, ctx)
    doc = applyPatches(doc, made.patches)
    const a = maps.addNode(
      doc,
      { mapId: made.map.id, parentId: made.centre!.id, entityId: maren.id },
      ctx,
    )
    doc = applyPatches(doc, a.patches)
    const b = maps.addNode(
      doc,
      { mapId: made.map.id, parentId: a.node.id, text: 'why the light?' },
      ctx,
    )
    doc = applyPatches(doc, b.patches)
    doc = applyPatches(doc, maps.connectNodes(doc, b.node.id, made.centre!.id, ctx).patches)

    const [copy] = importFile(exportSpace(doc, []), sequentialIds('new'))
    const newMaren = copy!.entities.find((e) => e.title === 'Maren')!
    expect(copy!.maps).toHaveLength(1)
    expect(copy!.maps[0]!.id).not.toBe(made.map.id)
    const card = copy!.mapNodes.find((n) => n.entityId)!
    expect(card.entityId).toBe(newMaren.id)
    const child = copy!.mapNodes.find((n) => n.text === 'why the light?')!
    expect(child.parentId).toBe(card.id)
    expect(copy!.mapEdges[0]).toMatchObject({ fromId: child.id, mapId: copy!.maps[0]!.id })

    // A file from before maps existed.
    const old = zipSync({
      'manifest.json': strToU8(JSON.stringify({ format: 'story-studio/space', version: 1 })),
      'space.json': strToU8(
        JSON.stringify({
          space: { id: 's', title: 'Old', kind: 'story' },
          projects: [],
          entityTypes: [],
          entities: [],
          links: [],
          images: [],
        }),
      ),
    })
    expect(importFile(old, sequentialIds('o'))[0]!.maps).toEqual([])
  })

  it('carries story plans, with their links to entries renewed', () => {
    let { doc, maren } = world()
    const { ctx } = testSpace()
    const story = ops.createProject(doc, { title: 'Book', kind: 'novel' }, ctx)
    doc = applyPatches(doc, story.patches)
    const started = startPlan(doc, story.project.id, 'blank', ctx)
    doc = applyPatches(doc, started.patches)
    doc = applyPatches(
      doc,
      updatePlan(
        doc,
        started.plan.id,
        {
          outline: {
            nodes: [
              {
                id: 'sc',
                kind: 'scene',
                text: `${mentionToken(maren.id, 'Maren')} at dawn`,
                povId: maren.id,
                cast: [maren.id],
                description: `Cold. ${mentionToken(maren.id, 'Maren')} remembers.`,
                imageIds: ['pic1'],
                children: [],
              },
            ],
          },
          arcs: [{ id: 'a', entityId: maren.id, start: '', end: '', moments: [] }],
        },
        ctx,
      ),
    )
    const [copy] = importFile(exportSpace(doc, []), sequentialIds('new'))
    const newMaren = copy!.entities.find((e) => e.title === 'Maren')!
    const newStory = copy!.projects.find((p) => p.title === 'Book')!
    const plan = copy!.plans[0]!
    expect(newStory.planId).toBe(plan.id)
    expect(plan.projectId).toBe(newStory.id)
    const scene = plan.outline.nodes[0]!
    expect(scene.povId).toBe(newMaren.id)
    expect(scene.cast).toEqual([newMaren.id])
    // A part's own words and pictures travel too (D50).
    expect(scene.description).toContain(`(${newMaren.id})`)
    expect(referencedImageIds(doc)).toContain('pic1')
    expect(mentionedIds(scene.text)).toEqual([newMaren.id])
    expect(plan.arcs[0]!.entityId).toBe(newMaren.id)
  })

  it('reads a full backup holding several spaces', () => {
    const a = world()
    const b = world()
    const backup = exportBackup([
      { title: 'A', bytes: exportSpace(a.doc, []) },
      { title: 'B', bytes: exportSpace(b.doc, []) },
    ])
    const spaces = importFile(backup, sequentialIds('x'))
    expect(spaces).toHaveLength(2)
    expect(new Set(spaces.map((s) => s.space.id)).size).toBe(2)
  })

  it('refuses files that aren’t ours, are damaged, or come from a newer version', () => {
    expect(() => importFile(new Uint8Array([1, 2, 3]), sequentialIds())).toThrow(ImportError)
    const notOurs = zipSync({ 'manifest.json': strToU8('{"format":"other","version":1}') })
    expect(() => importFile(notOurs, sequentialIds())).toThrow(/isn’t a Story Studio space/)
    const newer = zipSync({
      'manifest.json': strToU8('{"format":"story-studio/space","version":99}'),
    })
    expect(() => importFile(newer, sequentialIds())).toThrow(/newer version/)
    const broken = zipSync({
      'manifest.json': strToU8('{"format":"story-studio/space","version":1}'),
      'space.json': strToU8('{"space":{}}'),
    })
    expect(() => importFile(broken, sequentialIds())).toThrow(/damaged/)
  })
})

describe('backupDue', () => {
  const day = 86_400_000
  const now = 100 * day
  it('reminds after a week of unsaved changes, unless snoozed', () => {
    expect(
      backupDue({
        lastBackupAt: now - 8 * day,
        lastEditAt: now - day,
        snoozedUntil: undefined,
        now,
      }),
    ).toBe(true)
    expect(
      backupDue({
        lastBackupAt: now - 3 * day,
        lastEditAt: now - day,
        snoozedUntil: undefined,
        now,
      }),
    ).toBe(false)
    expect(
      backupDue({
        lastBackupAt: now - 8 * day,
        lastEditAt: now - 9 * day,
        snoozedUntil: undefined,
        now,
      }),
    ).toBe(false) // nothing new
    expect(
      backupDue({
        lastBackupAt: now - 8 * day,
        lastEditAt: now - day,
        snoozedUntil: now + day,
        now,
      }),
    ).toBe(false)
    expect(
      backupDue({
        lastBackupAt: undefined,
        lastEditAt: now - 8 * day,
        snoozedUntil: undefined,
        now,
      }),
    ).toBe(true)
    expect(
      backupDue({ lastBackupAt: undefined, lastEditAt: now - day, snoozedUntil: undefined, now }),
    ).toBe(false)
  })
})

describe('writers’ extras travel with the space (D59)', () => {
  it('keeps songs, mood boards, map pictures and pins — re-pointed at the copies', () => {
    let { doc, ctx } = testSpace()
    const apply = (p: ReturnType<typeof ops.updateEntity>) => (doc = applyPatches(doc, p))
    const make = (key: string, title: string) => {
      const r = ops.createEntity(doc, { typeId: typeByKey(doc, key).id, title }, ctx)
      doc = applyPatches(doc, r.patches)
      return r.entity
    }
    const town = make('location', 'Saltmere')
    const inn = make('location', 'The Inn')
    apply(
      ops.updateEntity(
        doc,
        town.id,
        {
          mapImageId: 'map1',
          pins: [
            { id: 'p1', x: 0.2, y: 0.4, entityId: inn.id },
            { id: 'p2', x: 0.5, y: 0.5, label: 'Bridge' },
          ],
          songs: [{ id: 's1', title: 'Harbour', url: 'https://youtu.be/x' }],
        },
        ctx,
      ),
    )
    const story = ops.createProject(doc, { title: 'Book', kind: 'novel' }, ctx)
    doc = applyPatches(doc, story.patches)
    doc = applyPatches(
      doc,
      ops.updateProject(
        doc,
        story.project.id,
        {
          moodboard: [
            { id: 'm1', kind: 'image', imageId: 'mood1', text: 'fog' },
            { id: 'm2', kind: 'color', color: '#336699' },
          ],
        },
        ctx,
      ),
    )
    expect(referencedImageIds(doc)).toEqual(expect.arrayContaining(['map1', 'mood1']))
    const [copy] = importFile(exportSpace(doc, []), sequentialIds('new'))
    const newTown = copy!.entities.find((e) => e.title === 'Saltmere')!
    const newInn = copy!.entities.find((e) => e.title === 'The Inn')!
    expect(newTown.mapImageId).toBe('map1') // pictures keep their id unless the file holds them
    expect(newTown.pins![0]!.entityId).toBe(newInn.id)
    expect(newTown.pins![1]!.label).toBe('Bridge')
    expect(newTown.songs![0]!.title).toBe('Harbour')
    const newStory = copy!.projects.find((p) => p.title === 'Book')!
    expect(newStory.moodboard![0]!.imageId).toBe('mood1')
    expect(newStory.moodboard![1]!.color).toBe('#336699')
  })
})
