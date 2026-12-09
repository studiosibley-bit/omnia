/**
 * Production scripts (D125): locked scene numbers and revision colours.
 *
 *  - Scene numbers run 1, 2, 3… down the script (and on across a story's scenes). Once a
 *    script is **locked** (it's gone to production), each scene heading keeps its number for
 *    good, stored on the heading. A scene added later takes the number before it with a
 *    letter (12A, then 12B); one added before scene 1 is A1. Numbers of cut scenes are
 *    skipped, so every page people already have stays right.
 *  - A **revision** is a round of changes in an industry colour (Blue, Pink, Yellow…). Lines
 *    changed while it's on are marked with its number; those of the current revision get an
 *    asterisk in the right margin, and the pages carry the colour and date at the top.
 */
import type { SpaceDoc } from './doc'
import type { ID, RichContent, WritingDoc } from './model/types'
import { sceneDocuments } from './manuscript'
import { currentPlan, scenesInOrder } from './plans'
import { setupStoryOf } from './writing'

/** The industry order of revision colours; past the end it starts again as "Double Blue". */
export const REVISION_COLOURS = [
  { name: 'Blue', tint: '#9ec5ff' },
  { name: 'Pink', tint: '#ffb3d1' },
  { name: 'Yellow', tint: '#ffe680' },
  { name: 'Green', tint: '#a8e6a1' },
  { name: 'Goldenrod', tint: '#f0c050' },
  { name: 'Buff', tint: '#e8d4a8' },
  { name: 'Salmon', tint: '#ffa98a' },
  { name: 'Cherry', tint: '#e8707e' },
] as const

const ROUNDS = ['', 'Double ', 'Triple ', 'Quadruple ']

/** Revision 1 is Blue, 2 Pink… 9 Double Blue. */
export function revisionColour(level: number): { name: string; tint: string } {
  const i = Math.max(0, level - 1)
  const c = REVISION_COLOURS[i % REVISION_COLOURS.length]!
  const round = Math.floor(i / REVISION_COLOURS.length)
  return { name: `${ROUNDS[round] ?? `${round + 1}× `}${c.name}`, tint: c.tint }
}

/** "Blue Revision – 12/08/2026", for the top of each page. */
export function revisionLabel(r: { level: number; date?: string }): string {
  const name = revisionColour(r.level).name
  return r.date ? `${name} Revision – ${r.date}` : `${name} Revision`
}

/** Today's date the way scripts write it: 12/08/2026. */
export function revisionDate(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(now.getMonth() + 1)}/${two(now.getDate())}/${now.getFullYear()}`
}

/* ---------- Scene numbers ---------- */

const isHeading = (n: RichContent) =>
  n.type === 'sceneHeading' && !!(n.content ?? []).some((t) => (t.text ?? '').trim())

/** The number stored on a heading (a locked script's), if any. */
export function storedNumber(n: RichContent): string | null {
  const v = n.attrs?.number
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

/** Where numbering stands before a document: the count so far and the last label given. */
export interface Numbering {
  /** Running numbers: the next number to give. */
  next: number
  /** Locked: the last label given, and every label in use. */
  prev: string | null
  used: Set<string>
}

export const startNumbering = (): Numbering => ({ next: 1, prev: null, used: new Set() })

/** The label for a heading added after `prev` in a locked script: 12 → 12A, 12A → 12B, none → A1. */
export function insertedLabel(prev: string | null, used: ReadonlySet<string>): string {
  const letters = (k: number) => {
    let s = ''
    for (let n = k + 1; n > 0; n = Math.floor((n - 1) / 26))
      s = String.fromCharCode(65 + ((n - 1) % 26)) + s
    return s
  }
  for (let k = 0; ; k++) {
    if (prev === null) {
      const label = `${letters(k)}1`
      if (!used.has(label)) return label
      continue
    }
    // A1 → B1 (both before scene 1).
    const before = /^([A-Z]+)(\d+)$/.exec(prev)
    if (before) {
      const label = `${letters(fromLetters(before[1]!) + 1 + k)}${before[2]}`
      if (!used.has(label)) return label
      continue
    }
    // 12A → 12B: step the trailing letters on; 12 → 12A.
    const m = /^(.*\d)([A-Z]*)$/.exec(prev)
    const base = m ? m[1]! : prev
    const from = m?.[2] ? fromLetters(m[2]) + 1 : 0
    const label = `${base}${letters(from + k)}`
    if (!used.has(label)) return label
  }
}

function fromLetters(s: string): number {
  let n = 0
  for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/**
 * Each scene heading's number, in order (empty headings get none). `state` carries on
 * from the documents before (a story's earlier scenes) and is moved on past this one.
 */
export function sceneLabels(
  content: RichContent | null | undefined,
  locked: boolean,
  state: Numbering = startNumbering(),
): Array<string | null> {
  const nodes = content?.content ?? []
  // In use anywhere in this document, so an inserted label never repeats a later one.
  if (locked)
    for (const n of nodes) if (isHeading(n) && storedNumber(n)) state.used.add(storedNumber(n)!)
  return nodes.map((n) => {
    if (!isHeading(n)) return null
    if (!locked) return String(state.next++)
    const label = storedNumber(n) ?? insertedLabel(state.prev, state.used)
    state.used.add(label)
    state.prev = label
    return label
  })
}

/** Numbers across a story's documents, in order: each document's heading labels. */
export function storyLabels(
  contents: ReadonlyArray<RichContent | null | undefined>,
  locked: boolean,
): Array<Array<string | null>> {
  const state = startNumbering()
  // Every stored number in the story is taken, wherever it is.
  if (locked)
    for (const c of contents)
      for (const n of c?.content ?? [])
        if (isHeading(n) && storedNumber(n)) state.used.add(storedNumber(n)!)
  return contents.map((c) => sceneLabels(c, locked, state))
}

/** The numbering state just before document `index` of a story. */
export function numberingBefore(
  contents: ReadonlyArray<RichContent | null | undefined>,
  index: number,
  locked: boolean,
): Numbering {
  const state = startNumbering()
  if (locked)
    for (const c of contents)
      for (const n of c?.content ?? [])
        if (isHeading(n) && storedNumber(n)) state.used.add(storedNumber(n)!)
  for (let i = 0; i < index; i++) sceneLabels(contents[i], locked, state)
  return state
}

/** Store numbers on every heading (locking): the labels given, as they stand. */
export function withNumbers(
  content: RichContent | null | undefined,
  labels: ReadonlyArray<string | null>,
): RichContent | null {
  if (!content) return content ?? null
  let changed = false
  const nodes = (content.content ?? []).map((n, i) => {
    const label = labels[i] ?? null
    if (n.type !== 'sceneHeading' || storedNumber(n) === label) return n
    changed = true
    const attrs: Record<string, unknown> = { ...n.attrs }
    if (label === null) delete attrs.number
    else attrs.number = label
    return { ...n, attrs }
  })
  return changed ? { ...content, content: nodes } : content
}

/** Take the stored numbers off (unlocking): numbers run 1, 2, 3 again. */
export const withoutNumbers = (content: RichContent | null | undefined) => withNumbers(content, [])

/* ---------- Revision marks ---------- */

/** The revision a line was last changed in (0: none). */
export const lineRevision = (n: RichContent): number =>
  typeof n.attrs?.rev === 'number' ? n.attrs.rev : 0

/** Which lines (by index) are marked as changed in revision `level`. */
export function changedLines(content: RichContent | null | undefined, level: number): Set<number> {
  const out = new Set<number>()
  if (!level) return out
  ;(content?.content ?? []).forEach((n, i) => {
    if (lineRevision(n) === level) out.add(i)
  })
  return out
}

/** Clear every revision mark (a clean draft). */
export function withoutRevisionMarks(content: RichContent | null | undefined) {
  if (!content) return content ?? null
  let changed = false
  const nodes = (content.content ?? []).map((n) => {
    if (n.attrs?.rev === undefined) return n
    changed = true
    const attrs = { ...n.attrs }
    delete attrs.rev
    return { ...n, attrs }
  })
  return changed ? { ...content, content: nodes } : content
}

/* ---------- Across a story ---------- */

/** A story's script documents, in the order its scenes run. */
export function storyScriptDocs(doc: SpaceDoc, storyId: ID): WritingDoc[] {
  const plan = currentPlan(doc, storyId)
  if (!plan) return []
  const docs = sceneDocuments(doc)
  return scenesInOrder(plan.outline)
    .map((r) => docs.get(r.scene.id))
    .filter((x): x is WritingDoc => !!x)
}

/** The documents numbered together with `d` (its story's, or just itself), and where it is. */
function numberedWith(doc: SpaceDoc, d: WritingDoc): { docs: WritingDoc[]; at: number } {
  const story = setupStoryOf(doc, d)
  const docs = story ? storyScriptDocs(doc, story.id) : []
  const at = docs.findIndex((x) => x.id === d.id)
  return at < 0 ? { docs: [d], at: 0 } : { docs, at }
}

/** Where scene numbering stands as `d` begins (after its story's earlier scenes). */
export function numberingFor(doc: SpaceDoc, d: WritingDoc, locked: boolean): Numbering {
  const { docs, at } = numberedWith(doc, d)
  return numberingBefore(
    docs.map((x) => x.content),
    at,
    locked,
  )
}

/**
 * Lock (or unlock) the numbers of `d`'s script — its whole story, when it's in one.
 * `open` is the open document's words as they stand. Gives the open document's new
 * words, and the other documents to change.
 */
export function lockNumbers(
  doc: SpaceDoc,
  d: WritingDoc,
  open: RichContent,
  lock: boolean,
): { open: RichContent; others: Array<{ id: ID; content: RichContent }> } {
  const { docs, at } = numberedWith(doc, d)
  const contents = docs.map((x, i) => (i === at ? open : x.content))
  // Numbers already stored (a script locked before) are kept; otherwise 1, 2, 3…
  const stored = contents.some((c) => (c?.content ?? []).some((n) => storedNumber(n)))
  const labels = lock ? storyLabels(contents, stored) : []
  const next = contents.map((c, i) => (lock ? withNumbers(c, labels[i]!) : withoutNumbers(c)))
  return changes(docs, at, contents, next, open)
}

/** Clear the revision marks from `d`'s script (its whole story, when it's in one). */
export function clearRevisionMarks(
  doc: SpaceDoc,
  d: WritingDoc,
  open: RichContent,
): { open: RichContent; others: Array<{ id: ID; content: RichContent }> } {
  const { docs, at } = numberedWith(doc, d)
  const contents = docs.map((x, i) => (i === at ? open : x.content))
  return changes(docs, at, contents, contents.map(withoutRevisionMarks), open)
}

function changes(
  docs: WritingDoc[],
  at: number,
  before: Array<RichContent | null | undefined>,
  after: Array<RichContent | null>,
  open: RichContent,
) {
  const others: Array<{ id: ID; content: RichContent }> = []
  docs.forEach((x, i) => {
    if (i !== at && after[i] && after[i] !== before[i])
      others.push({ id: x.id, content: after[i]! })
  })
  return { open: after[at] ?? open, others }
}
