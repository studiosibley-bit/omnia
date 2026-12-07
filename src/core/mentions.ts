/**
 * @-mentions inside ordinary text.
 *
 * Stored form:  "Met @[Maren Ashvale](01H…) at the light"
 * Shown form:   "Met @Maren Ashvale at the light"   (with the current name)
 *
 * The id makes the link survive renames; the label is only a fallback if the
 * entry is gone. Text boxes edit the *shown* form; these functions translate
 * between the two and keep mentions intact through edits.
 */
import type { ID } from './model/types'

const MENTION = /@\[([^\]\n]*)\]\(([A-Za-z0-9_-]+)\)/g

export interface MentionSpan {
  /** Position in the shown text, covering "@Name". */
  start: number
  end: number
  id: ID
  label: string
}

type TitleOf = (id: ID) => string | undefined

export function mentionToken(id: ID, label: string): string {
  return `@[${label.replace(/[[\]\n]/g, ' ').trim()}](${id})`
}

export function hasMentions(stored: string): boolean {
  MENTION.lastIndex = 0
  return MENTION.test(stored)
}

/** Ids mentioned in stored text, in order (may repeat). */
export function mentionedIds(stored: string): ID[] {
  return [...stored.matchAll(MENTION)].map((m) => m[2]!)
}

interface Segment {
  stored: [number, number]
  shown: [number, number]
  mention?: { id: ID; label: string }
}

function segments(stored: string, titleOf?: TitleOf): { shown: string; segs: Segment[] } {
  const segs: Segment[] = []
  let shown = ''
  let at = 0
  const pushText = (to: number) => {
    if (to <= at) return
    const piece = stored.slice(at, to)
    segs.push({ stored: [at, to], shown: [shown.length, shown.length + piece.length] })
    shown += piece
  }
  for (const m of stored.matchAll(MENTION)) {
    const index = m.index!
    pushText(index)
    const id = m[2]!
    const label = titleOf?.(id) ?? m[1]!
    const display = `@${label}`
    segs.push({
      stored: [index, index + m[0].length],
      shown: [shown.length, shown.length + display.length],
      mention: { id, label },
    })
    shown += display
    at = index + m[0].length
  }
  pushText(stored.length)
  return { shown, segs }
}

/** Stored text → what the text box shows, plus where the mentions are. */
export function toShown(stored: string, titleOf?: TitleOf): { text: string; spans: MentionSpan[] } {
  const { shown, segs } = segments(stored, titleOf)
  return {
    text: shown,
    spans: segs
      .filter((s) => s.mention)
      .map((s) => ({ start: s.shown[0], end: s.shown[1], ...s.mention! })),
  }
}

/** Plain readable text ("@Maren Ashvale") — for previews, search and export. */
export function plainText(stored: string, titleOf?: TitleOf): string {
  return toShown(stored, titleOf).text
}

/**
 * Text for reading, not editing: names appear as plain words ("Nell Harrow
 * comes home"), without the "@" the editors show (D58). Use it for titles,
 * previews, headings and exports.
 */
export function readText(stored: string, titleOf?: TitleOf): string {
  const { text, spans } = toShown(stored, titleOf)
  let out = ''
  let at = 0
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    out += text.slice(at, s.start) + text.slice(s.start + 1, s.end)
    at = s.end
  }
  return out + text.slice(at)
}

/** Shown text + mention spans → stored text. */
export function fromShown(text: string, spans: readonly MentionSpan[]): string {
  let out = ''
  let at = 0
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    out += text.slice(at, s.start) + mentionToken(s.id, text.slice(s.start + 1, s.end))
    at = s.end
  }
  return out + text.slice(at)
}

/**
 * After the user edits the shown text, work out which mentions survive.
 * Mentions untouched by the edit are kept (and shifted); any mention the edit
 * cut into becomes plain text, exactly as it now reads.
 */
export function reconcile(
  oldText: string,
  spans: readonly MentionSpan[],
  newText: string,
): MentionSpan[] {
  let prefix = 0
  const max = Math.min(oldText.length, newText.length)
  while (prefix < max && oldText[prefix] === newText[prefix]) prefix++
  let suffix = 0
  while (
    suffix < max - prefix &&
    oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) {
    suffix++
  }
  const oldEnd = oldText.length - suffix
  const delta = newText.length - oldText.length
  const out: MentionSpan[] = []
  for (const s of spans) {
    if (s.end <= prefix) out.push(s)
    else if (s.start >= oldEnd) out.push({ ...s, start: s.start + delta, end: s.end + delta })
    // otherwise the edit touched this mention: it dissolves into plain text
  }
  return out
}

/** Caret position in the shown text → position in the stored text. */
export function storedOffset(stored: string, shownOffset: number, titleOf?: TitleOf): number {
  for (const s of segments(stored, titleOf).segs) {
    if (shownOffset <= s.shown[1]) {
      if (s.mention) return shownOffset <= s.shown[0] ? s.stored[0] : s.stored[1]
      return s.stored[0] + (shownOffset - s.shown[0])
    }
  }
  return stored.length
}

/** Position in the stored text → caret position in the shown text. */
export function shownOffset(stored: string, storedAt: number, titleOf?: TitleOf): number {
  for (const s of segments(stored, titleOf).segs) {
    if (storedAt <= s.stored[1]) {
      if (s.mention) return storedAt <= s.stored[0] ? s.shown[0] : s.shown[1]
      return s.shown[0] + (storedAt - s.stored[0])
    }
  }
  return segments(stored, titleOf).shown.length
}

/**
 * Is the user in the middle of typing a mention? Returns the "@query" being
 * typed just before the caret (not inside an existing mention).
 */
export function activeQuery(
  text: string,
  caret: number,
  spans: readonly MentionSpan[],
): { start: number; query: string } | null {
  if (spans.some((s) => caret > s.start && caret <= s.end)) return null
  const before = text.slice(0, caret)
  const m = before.match(/(?:^|[\s(“"'])@([^@\n]{0,40})$/)
  if (!m) return null
  const query = m[1]!
  if (query.startsWith(' ') || query.split(' ').length > 4) return null
  const start = caret - query.length - 1
  // The "@" belongs to a mention already made (its label starts with "@"):
  // that's finished, not something being typed — don't offer it again.
  if (spans.some((s) => start >= s.start && start < s.end)) return null
  return { start, query }
}

/** Replace the typed "@query" (start..caret) with a mention and a trailing space. */
export function insertMention(
  text: string,
  spans: readonly MentionSpan[],
  start: number,
  caret: number,
  id: ID,
  label: string,
): { text: string; spans: MentionSpan[]; caret: number } {
  const display = `@${label}`
  const next = text.slice(0, start) + display + ' ' + text.slice(caret)
  const delta = display.length + 1 - (caret - start)
  const kept = spans
    .filter((s) => s.end <= start || s.start >= caret)
    .map((s) => (s.start >= caret ? { ...s, start: s.start + delta, end: s.end + delta } : s))
  const span: MentionSpan = { start, end: start + display.length, id, label }
  return {
    text: next,
    spans: [...kept, span].sort((a, b) => a.start - b.start),
    caret: start + display.length + 1,
  }
}

/**
 * What a new mention should say, when not the full name: the other name it was
 * found by, or the words typed when they're whole words of the name ("Wren"
 * for Wren Calloway; not "Wr").
 */
export function shownFor(title: string, alias: string | undefined, typed: string): string | null {
  if (alias) return alias
  const t = typed.trim().toLowerCase()
  const words = title.split(/\s+/)
  if (!t || t === title.toLowerCase()) return null
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j <= words.length; j++) {
      const run = words.slice(i, j).join(' ')
      if (run.toLowerCase() === t && run !== title) return run
    }
  return null
}
