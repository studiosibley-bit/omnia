/**
 * Name slips (D118, writer review P3-1): an invented name spelled two ways —
 * "Tamzin" for Tamsin, "Callaway" for Calloway. Spell-check can't catch these;
 * the world knows the right spelling, so this can. No AI: a word in the writing
 * that is one letter off a name in the world (two, for a long name) is a slip.
 *
 * To keep ordinary words out, a word is only a suspect when:
 * - it's capitalised, at least 4 letters, and starts with the same letter as the name;
 * - it never appears in lower case in the same writing ("Bill" next to "bill" is a word);
 * - it isn't the name with an "s" on the end (a plural, or "Wrens");
 * - a short one (4 letters) is written mid-sentence at least once, not only where any
 *   word would have a capital;
 * - it isn't a month or a day.
 */
import { namesOf } from './appearances'
import { liveEntities, type SpaceDoc } from './doc'
import type { Entity, ID, RichContent } from './model/types'

export interface NameSlip {
  /** The word as written, e.g. "Tamzin". */
  slip: string
  /** The name it's probably meant to be, e.g. "Tamsin". */
  name: string
  /** The entry that name belongs to. */
  entityId: ID
  /** How many times the slip is written. */
  count: number
  /** The writing it's in (ids of the documents or scenes given). */
  where: ID[]
}

const WORD = /(?<![\p{L}\p{N}_])\p{L}[\p{L}'’]*\p{L}(?![\p{L}\p{N}_])/gu
const CAPITALISED = /^\p{Lu}\p{Ll}{3,}$/u
const NOT_NAMES = new Set(
  (
    'january february march april may june july august september october november december ' +
    'monday tuesday wednesday thursday friday saturday sunday'
  ).split(' '),
)

/** Edits from one word to the other (a swapped pair of letters counts as one), up to `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, rows[i - 2]![j - 2]! + 1)
      row.push(v)
      best = Math.min(best, v)
    }
    if (best > max) return max + 1
    rows.push(row)
  }
  return rows[a.length]![b.length]!
}

/** The plain text of a piece of writing, block by block (not @-mentions or footnotes). */
function blocksOf(content: RichContent | null | undefined): string[] {
  const out: string[] = []
  const walk = (c: RichContent) => {
    const kids = c.content ?? []
    if (kids.some((k) => k.type === 'text')) {
      out.push(kids.map((k) => (k.type === 'text' ? (k.text ?? '') : ' ')).join(''))
      return
    }
    if (c.type !== 'footnote') kids.forEach(walk)
  }
  if (content) walk(content)
  return out
}

/** The words of an entry's names that a slip could be made in: "Wren", "Calloway". */
function nameWords(doc: SpaceDoc, e: Entity): string[] {
  const words = new Set<string>()
  for (const n of namesOf(doc, e))
    for (const w of n.match(WORD) ?? []) if (CAPITALISED.test(w)) words.add(w)
  return [...words]
}

export function nameSlips(
  doc: SpaceDoc,
  writing: ReadonlyArray<{ id: ID; content: RichContent | null | undefined }>,
): NameSlip[] {
  // Every name word in the world, and whose it is (the first entry to use it).
  const owner = new Map<string, ID>()
  for (const e of liveEntities(doc))
    for (const w of nameWords(doc, e)) if (!owner.has(w)) owner.set(w, e.id)
  if (owner.size === 0) return []
  const known = [...owner.keys()]

  const lower = new Set<string>()
  const seen = new Map<string, { count: number; where: Set<ID>; midSentence: boolean }>()
  for (const w of writing)
    for (const block of blocksOf(w.content))
      for (const m of block.matchAll(WORD)) {
        // "Tamzin’s" is "Tamzin".
        const word = m[0].replace(/['’]s$/u, '')
        if (word === word.toLowerCase()) {
          lower.add(word)
          continue
        }
        if (!CAPITALISED.test(word) || owner.has(word)) continue
        // Mid-sentence: the last thing before it isn't the start of the block or a full stop.
        const before = block.slice(0, m.index).trimEnd()
        const mid = before !== '' && !/[.!?…:"“‘'(\-—–]$/u.test(before)
        const s = seen.get(word) ?? { count: 0, where: new Set<ID>(), midSentence: false }
        s.count++
        s.where.add(w.id)
        s.midSentence ||= mid
        seen.set(word, s)
      }

  const out: NameSlip[] = []
  for (const [word, s] of seen) {
    const low = word.toLowerCase()
    if (lower.has(low) || NOT_NAMES.has(low)) continue
    if (word.length === 4 && !s.midSentence) continue
    let best: { name: string; d: number } | null = null
    for (const name of known) {
      if (name[0] !== word[0]) continue
      if (word === `${name}s` || name === `${word}s`) continue
      const max = Math.min(word.length, name.length) >= 8 ? 2 : 1
      const d = editDistance(word, name, max)
      if (d <= max && (!best || d < best.d)) best = { name, d }
    }
    if (best)
      out.push({
        slip: word,
        name: best.name,
        entityId: owner.get(best.name)!,
        count: s.count,
        where: [...s.where],
      })
  }
  return out.sort((a, b) => b.count - a.count || a.slip.localeCompare(b.slip))
}
