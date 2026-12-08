/**
 * The shape of a book at a glance (D120): how long each scene and chapter is,
 * whose point of view it's in, and where the turning points fall. Words come
 * from each scene's writing; everything else is already in the plan.
 */
import type { ID, Outline, WritingDoc } from './model/types'
import { scenesInOrder } from './plans'

export interface PaceScene {
  id: ID
  /** 1-based, in reading order. */
  number: number
  title: string
  words: number
  /** The chapter (or act) it's in, if any. */
  chapterId: ID | null
  povId: ID | null
  /** Told from a different point of view than the scene before it. */
  povChange: boolean
  /** A key event (◆). */
  turn: boolean
}

export interface PaceChapter {
  id: ID | null
  title: string
  words: number
  scenes: PaceScene[]
  /** It holds a key event. */
  turn: boolean
}

export interface Pacing {
  scenes: PaceScene[]
  chapters: PaceChapter[]
  /** Every point of view, in the order they first appear. */
  povs: ID[]
  words: number
  /** Average words per scene that has any writing (0 if none). */
  sceneAverage: number
  /** Average words per chapter that has any writing (0 if none). */
  chapterAverage: number
}

export function pacing(outline: Outline, docs: ReadonlyMap<ID, Pick<WritingDoc, 'words'>>): Pacing {
  const scenes: PaceScene[] = []
  const chapters: PaceChapter[] = []
  const povs: ID[] = []
  let lastPov: ID | null = null
  for (const ref of scenesInOrder(outline)) {
    const unit = ref.group ?? ref.act
    const povId = ref.scene.povId ?? null
    const s: PaceScene = {
      id: ref.scene.id,
      number: ref.number,
      title: ref.scene.text.trim() || `Scene ${ref.number}`,
      words: docs.get(ref.scene.id)?.words ?? 0,
      chapterId: unit?.id ?? null,
      povId,
      povChange: !!povId && !!lastPov && povId !== lastPov,
      turn: !!ref.scene.keyEvent,
    }
    if (povId) {
      lastPov = povId
      if (!povs.includes(povId)) povs.push(povId)
    }
    scenes.push(s)
    const prev = chapters.at(-1)
    if (prev && prev.id === s.chapterId) {
      prev.scenes.push(s)
      prev.words += s.words
      prev.turn ||= s.turn
    } else
      chapters.push({
        id: s.chapterId,
        title: unit?.text.trim() || (unit ? 'Untitled' : 'No chapter'),
        words: s.words,
        scenes: [s],
        turn: s.turn,
      })
  }
  const words = scenes.reduce((t, s) => t + s.words, 0)
  const avg = (xs: number[]) => {
    const filled = xs.filter((x) => x > 0)
    return filled.length ? Math.round(filled.reduce((a, b) => a + b, 0) / filled.length) : 0
  }
  return {
    scenes,
    chapters,
    povs,
    words,
    sceneAverage: avg(scenes.map((s) => s.words)),
    chapterAverage: avg(chapters.map((c) => c.words)),
  }
}
