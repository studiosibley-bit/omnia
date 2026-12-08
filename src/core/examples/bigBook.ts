/**
 * A full-length book for speed testing (writer review P1-8, D109): a
 * 150,000-word novel in 80 chapters and 300 scenes, with 200 entries and 50
 * pictures. Built through ordinary operations, like the other examples, so
 * it's exactly what a writer could have made by hand.
 *
 * Only offered in development builds (Library → Examples).
 */
import { ensureSceneDocument } from '../manuscript'
import type { Entity, PlanNode, RichContent } from '../model/types'
import * as ops from '../ops'
import type { OpContext } from '../ops'
import { normalizeOutline, startPlan, updatePlan, currentPlan } from '../plans'
import { setContent } from '../writing'
import { landscape, portrait } from './art'
import { body, mention, para, startExample, type ExampleResult } from './kit'

export interface BigBookSize {
  chapters: number
  scenes: number
  words: number
  entries: number
  pictures: number
}

export const FULL_BOOK: BigBookSize = {
  chapters: 80,
  scenes: 300,
  words: 150_000,
  entries: 200,
  pictures: 50,
}

/** A small, repeatable random-number source, so every run builds the same book. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const WORDS = (
  'the a and of to in her his she he it was that with for on at by from as they ' +
  'lamp fog harbour light tide stone salt rope bell door window street night morning ' +
  'walked turned listened waited remembered whispered carried lifted opened closed ' +
  'slowly quietly again never always almost only still already before after ' +
  'cold bright narrow old wet grey silent heavy broken distant warm small ' +
  'hand face voice eyes shoulder breath step letter key coat lantern boat ' +
  'river market tower bridge wall roof yard shore cliff road house room table'
).split(' ')

const FIRST = 'Ada Bram Cass Dell Edda Finn Greer Hal Ione Jory Kit Lena Mott Nell Orin Pell Quill Rhea Sil Tamsin Ugo Vera Wynn Yara Zeb'.split(' ')
const LAST = 'Ashby Brack Corran Dunmore Ellery Fane Gault Harrow Ives Jessop Kell Lorne Marsh Noake Oakes Penhale Quarry Rook Strand Tull'.split(' ')
const PLACES = 'Quay Lane Row Hill Steps Yard Point Cove Gate Mill Cross Hollow Reach Market Tower'.split(' ')

export function buildBigBook(ctx: OpContext, size: BigBookSize = FULL_BOOK): ExampleResult {
  const rand = seeded(42)
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!
  const k = startExample(
    {
      title: 'The Long Book (speed test)',
      kind: 'story',
      description: `A ${size.words.toLocaleString('en')}-word novel for testing how Omnia copes with a full-length book.`,
    },
    ctx,
  )

  /* ---------- Entries, some with pictures ---------- */

  const kinds = ['character', 'character', 'location', 'organization', 'lore', 'event', 'note']
  const entries: Entity[] = []
  let picturesLeft = size.pictures
  for (let i = 0; i < size.entries; i++) {
    const key = kinds[i % kinds.length]!
    const title =
      key === 'character'
        ? `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`
        : key === 'location'
          ? `${pick(LAST)} ${PLACES[i % PLACES.length]}`
          : `${key[0]!.toUpperCase()}${key.slice(1)} ${i + 1}`
    const e = k.make(key, title, sentence(14))
    if (picturesLeft > 0 && (key === 'character' || key === 'location')) {
      picturesLeft--
      const id =
        key === 'character'
          ? k.picture(
              portrait({
                seed: i,
                bg: ['#3c4a6b', '#1a2238'],
                skin: pick(['#e0b896', '#a8714f', '#f1d1b5', '#6b4430']),
                hair: pick(['#2b2a33', '#8a5a2b', '#c9a26b', '#555']),
                coat: pick(['#5a6b4e', '#3b4b6b', '#6b3b3b']),
                accent: '#b5413b',
                hairStyle: pick(['short', 'long', 'bun', 'curly', 'braid'] as const),
              }),
              600,
              750,
            )
          : k.picture(
              landscape({
                seed: i,
                sky: ['#1a2238', '#3c4a6b'],
                bands: ['#3c4a6b', '#2a3552', '#1a2238'],
              }),
              1200,
              700,
            )
      k.update(e, { imageIds: [id] })
    }
    entries.push(e)
  }

  /* ---------- The novel: chapters, scenes, and their prose ---------- */

  const novel = ops.createProject(
    k.doc,
    { title: 'The Long Book', kind: 'novel', description: 'A full-length novel.' },
    ctx,
  )
  k.apply(novel.patches)
  const storyId = novel.project.id
  k.apply(startPlan(k.doc, storyId, 'blank', ctx).patches)
  const plan = currentPlan(k.doc, storyId)!

  const scenes: PlanNode[] = []
  const chapters: PlanNode[] = []
  for (let c = 0; c < size.chapters; c++) {
    // Spread the scenes as evenly as the numbers allow (300 / 80 → 3 or 4 each).
    const count =
      Math.floor(((c + 1) * size.scenes) / size.chapters) -
      Math.floor((c * size.scenes) / size.chapters)
    const kids: PlanNode[] = []
    for (let s = 0; s < count; s++) {
      const n: PlanNode = {
        id: ctx.newId(),
        kind: 'scene',
        text: `Scene ${scenes.length + 1}`,
        status: 'drafted',
        children: [],
      }
      scenes.push(n)
      kids.push(n)
    }
    chapters.push({ id: ctx.newId(), kind: 'chapter', text: `Chapter ${c + 1}`, children: kids })
  }
  k.apply(
    updatePlan(k.doc, plan.id, { outline: normalizeOutline({ nodes: chapters }) }, ctx),
  )

  const perScene = Math.round(size.words / size.scenes)
  for (const n of scenes) {
    const made = ensureSceneDocument(k.doc, storyId, n.id, ctx)
    k.apply(made.patches)
    k.apply(setContent(k.doc, made.document.id, scene(perScene), ctx))
  }

  return k.finish()

  /* ---------- Prose ---------- */

  function sentence(words: number): string {
    const out: string[] = []
    for (let i = 0; i < words; i++) out.push(pick(WORDS))
    const s = out.join(' ')
    return `${s[0]!.toUpperCase()}${s.slice(1)}.`
  }

  /** About `words` words, in paragraphs of 40–120, with now and then a mention. */
  function scene(words: number): RichContent {
    const paras: RichContent[] = []
    let left = words
    while (left > 0) {
      const n = Math.min(left, 40 + Math.floor(rand() * 80))
      left -= n
      const parts: Array<string | RichContent> = []
      let inPara = n
      while (inPara > 0) {
        const len = Math.min(inPara, 6 + Math.floor(rand() * 14))
        parts.push(sentence(len) + ' ')
        inPara -= len
      }
      if (rand() < 0.15) parts.splice(1, 0, mention(pick(entries)), ' ')
      paras.push(para(...parts))
    }
    return body(...paras)
  }
}
