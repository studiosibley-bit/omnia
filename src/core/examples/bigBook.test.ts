/**
 * A full-length book (writer review P1-8, D109): checks the test book is
 * the size it says, and that the core work on it — export, search, backup —
 * stays quick. Timings are printed; the limits are generous so a slow
 * machine doesn't fail, but a real slowdown (something going quadratic) will.
 */
import { describe, expect, it } from 'vitest'
import { applyPatches, emptyDoc, type SpaceDoc } from '../doc'
import { exportSpace } from '../exchange'
import { exportManuscript, manuscriptDocument, sceneDocuments, spaceWords } from '../manuscript'
import { currentPlan, scenesInOrder } from '../plans'
import { testContext } from '../testing'
import { searchWriting } from '../writingSearch'
import { buildBigBook, FULL_BOOK } from './bigBook'

function time<T>(label: string, fn: () => T): { value: T; ms: number } {
  const t = performance.now()
  const value = fn()
  const ms = performance.now() - t
  console.info(`  ${label}: ${ms.toFixed(0)} ms`)
  return { value, ms }
}

describe('a full-length book', () => {
  const built = time('build the book', () => buildBigBook(testContext(Date.UTC(2026, 11, 7))))
  const r = built.value
  const doc: SpaceDoc = applyPatches(emptyDoc(r.space), r.patches)
  const story = Object.values(doc.projects).find((p) => p.kind === 'novel')!
  const plan = currentPlan(doc, story.id)!

  it('is the size it says', () => {
    const scenes = scenesInOrder(plan.outline)
    expect(scenes).toHaveLength(FULL_BOOK.scenes)
    expect(new Set(scenes.map((s) => s.act?.id)).size).toBe(FULL_BOOK.chapters)
    expect(Object.keys(doc.entities)).toHaveLength(FULL_BOOK.entries)
    expect(r.pictures).toHaveLength(FULL_BOOK.pictures)
    const words = spaceWords(doc)
    expect(words).toBeGreaterThan(FULL_BOOK.words * 0.98)
    expect(words).toBeLessThan(FULL_BOOK.words * 1.05)
  })

  it('exports the whole manuscript quickly', () => {
    const docs = sceneDocuments(doc)
    for (const format of ['md', 'txt', 'html'] as const) {
      const out = time(`export as ${format}`, () =>
        exportManuscript(plan, story.title, format, {}, docs),
      )
      expect(out.value.length).toBeGreaterThan(500_000)
      expect(out.ms).toBeLessThan(2_000)
    }
    const word = time('build the Word/PDF manuscript', () =>
      manuscriptDocument(plan, story.title, 'novel', {}, docs),
    )
    expect(word.ms).toBeLessThan(2_000)
  })

  it('searches every scene quickly', () => {
    // A word that appears in nearly every scene, and one that appears nowhere.
    for (const q of ['lantern', 'zzqx']) {
      const s = time(`search for “${q}”`, () => searchWriting(doc, q))
      expect(s.ms).toBeLessThan(500)
    }
  })

  it('backs up quickly', () => {
    const images = r.pictures.map((p) => ({
      id: p.id,
      spaceId: doc.space.id,
      mime: 'image/webp',
      width: p.width,
      height: p.height,
      createdAt: 0,
      // About the size of a real picture after it's shrunk for storage; random, so it won't compress.
      data: Uint8Array.from({ length: 150_000 }, () => (Math.random() * 256) | 0).buffer,
    }))
    const b = time('back up the space', () => exportSpace(doc, images))
    console.info(`  backup size: ${(b.value.length / 1e6).toFixed(1)} MB`)
    expect(b.ms).toBeLessThan(5_000)
  })
})
