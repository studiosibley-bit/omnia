/**
 * Comparing two versions of a piece of writing (D127): what was taken out and put in.
 *
 * Paragraphs (or script lines) are lined up first, so a moved-on draft still pairs each
 * paragraph with its earlier self; then the words within each changed paragraph are
 * compared, so a one-word fix shows as one word, not a whole new paragraph.
 */
import type { DocRevision, ID, RichContent } from './model/types'

export type PartOp = 'same' | 'add' | 'del'
export interface Part {
  op: PartOp
  text: string
}

export interface CompareBlock {
  /** same: unchanged; added / removed: a whole paragraph; changed: edited within. */
  kind: 'same' | 'added' | 'removed' | 'changed'
  /** The paragraph's kind (paragraph, heading, a script element…), as it is now. */
  type: string
  /** Before → now, for a changed script line that became another element. */
  wasType?: string
  parts: Part[]
}

export interface Comparison {
  blocks: CompareBlock[]
  added: number
  removed: number
  /** Paragraphs added, removed or changed. */
  changed: number
}

interface Para {
  type: string
  text: string
}

/** The writing as paragraphs (each block's words; lists and quotes give theirs one by one). */
export function paragraphsOf(content: RichContent | null | undefined): Para[] {
  const out: Para[] = []
  const inline = (n: RichContent): string => {
    if (n.type === 'text') return n.text ?? ''
    if (n.type === 'hardBreak') return '\n'
    if (n.type === 'mention') return String(n.attrs?.label ?? n.attrs?.text ?? '')
    return (n.content ?? []).map(inline).join('')
  }
  const walk = (n: RichContent) => {
    const kids = n.content ?? []
    const blocks = kids.some(
      (k) => k.type !== 'text' && k.type !== 'hardBreak' && k.type !== 'mention',
    )
    if (
      n.type === 'doc' ||
      ((n.type === 'bulletList' ||
        n.type === 'orderedList' ||
        n.type === 'listItem' ||
        n.type === 'blockquote' ||
        n.type === 'taskList' ||
        n.type === 'taskItem') &&
        blocks)
    ) {
      kids.forEach(walk)
      return
    }
    if (n.type === 'pageBreak' || n.type === 'horizontalRule' || n.type === 'image') return
    const text = inline(n).trim()
    if (text) out.push({ type: n.type, text })
  }
  if (content) walk(content)
  return out
}

/** Words and the spaces between them, so joining the pieces gives the text back. */
const tokens = (s: string) => s.match(/\s+|[\p{L}\p{N}’'-]+|[^\s\p{L}\p{N}]/gu) ?? []

const wordCount = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) ?? []).length

/**
 * The longest common run of two lists (as index pairs), by dynamic programming. Lists too
 * long to compare cell by cell give none, and are shown as all taken out and put back.
 */
function common<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): Array<[number, number]> {
  // Ends that match need no table.
  let start = 0
  while (start < a.length && start < b.length && eq(a[start]!, b[start]!)) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && eq(a[endA - 1]!, b[endB - 1]!)) {
    endA--
    endB--
  }
  const pairs: Array<[number, number]> = []
  for (let i = 0; i < start; i++) pairs.push([i, i])
  const n = endA - start
  const m = endB - start
  if (n > 0 && m > 0 && n * m <= 4_000_000) {
    const w = m + 1
    const t = new Uint32Array((n + 1) * w)
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        t[i * w + j] = eq(a[start + i]!, b[start + j]!)
          ? t[(i + 1) * w + j + 1]! + 1
          : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!)
    let i = 0
    let j = 0
    while (i < n && j < m) {
      if (eq(a[start + i]!, b[start + j]!)) {
        pairs.push([start + i, start + j])
        i++
        j++
      } else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) i++
      else j++
    }
  }
  for (let k = 0; k < a.length - endA; k++) pairs.push([endA + k, endB + k])
  return pairs
}

/** The words of two versions of a paragraph, marked as kept, taken out and put in. */
export function compareText(before: string, after: string): Part[] {
  const a = tokens(before)
  const b = tokens(after)
  const pairs = common(a, b, (x, y) => x === y)
  const parts: Part[] = []
  const push = (op: PartOp, text: string) => {
    if (!text) return
    const last = parts[parts.length - 1]
    if (last && last.op === op) last.text += text
    else parts.push({ op, text })
  }
  let i = 0
  let j = 0
  for (const [pi, pj] of [...pairs, [a.length, b.length] as [number, number]]) {
    push('del', a.slice(i, pi).join(''))
    push('add', b.slice(j, pj).join(''))
    if (pi < a.length) push('same', a[pi]!)
    i = pi + 1
    j = pj + 1
  }
  return parts
}

/** How alike two paragraphs are (0–1), by the words they share. */
function likeness(a: string, b: string): number {
  const wa = a.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const wb = b.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  if (!wa.length || !wb.length) return 0
  const pool = new Map<string, number>()
  for (const w of wa) pool.set(w, (pool.get(w) ?? 0) + 1)
  let shared = 0
  for (const w of wb) {
    const n = pool.get(w) ?? 0
    if (n) {
      shared++
      pool.set(w, n - 1)
    }
  }
  return (2 * shared) / (wa.length + wb.length)
}

/** Compare an earlier version (`before`) with the writing now (`after`). */
export function compareContents(
  before: RichContent | null | undefined,
  after: RichContent | null | undefined,
): Comparison {
  const a = paragraphsOf(before)
  const b = paragraphsOf(after)
  const pairs = common(a, b, (x, y) => x.text === y.text && x.type === y.type)
  const blocks: CompareBlock[] = []
  let i = 0
  let j = 0
  const gap = (ai: number, bj: number) => {
    const gone = a.slice(i, ai)
    const come = b.slice(j, bj)
    // Pair a taken-out paragraph with a put-in one when they're mostly the same words.
    let g = 0
    let c = 0
    while (g < gone.length || c < come.length) {
      const x = gone[g]
      const y = come[c]
      if (x && y && likeness(x.text, y.text) >= 0.4) {
        blocks.push({
          kind: 'changed',
          type: y.type,
          ...(x.type !== y.type ? { wasType: x.type } : {}),
          parts: compareText(x.text, y.text),
        })
        g++
        c++
      } else if (x && (!y || come.slice(c + 1).every((z) => likeness(x.text, z.text) < 0.4))) {
        blocks.push({ kind: 'removed', type: x.type, parts: [{ op: 'del', text: x.text }] })
        g++
      } else if (y) {
        blocks.push({ kind: 'added', type: y.type, parts: [{ op: 'add', text: y.text }] })
        c++
      }
    }
  }
  for (const [pi, pj] of pairs) {
    gap(pi, pj)
    blocks.push({ kind: 'same', type: b[pj]!.type, parts: [{ op: 'same', text: b[pj]!.text }] })
    i = pi + 1
    j = pj + 1
  }
  gap(a.length, b.length)
  let added = 0
  let removed = 0
  let changed = 0
  for (const bl of blocks) {
    if (bl.kind !== 'same') changed++
    for (const p of bl.parts) {
      if (p.op === 'add') added += wordCount(p.text)
      if (p.op === 'del') removed += wordCount(p.text)
    }
  }
  return { blocks, added, removed, changed }
}

/** Whether two versions differ at all (quicker than a full comparison). */
export function sameWriting(
  before: RichContent | null | undefined,
  after: RichContent | null | undefined,
): boolean {
  const a = paragraphsOf(before)
  const b = paragraphsOf(after)
  return a.length === b.length && a.every((p, i) => p.text === b[i]!.text && p.type === b[i]!.type)
}

/* ---------- A version of the whole book ---------- */

/** The versions kept together across a story's writing, newest first. */
export interface BookVersion {
  batch: ID
  label?: string
  createdAt: number
  /** Each document's version, by document id. */
  revisions: Map<ID, DocRevision>
}

export function bookVersions(revisions: readonly DocRevision[]): BookVersion[] {
  const out = new Map<ID, BookVersion>()
  for (const r of revisions) {
    if (!r.batch) continue
    let v = out.get(r.batch)
    if (!v) {
      v = { batch: r.batch, label: r.label, createdAt: r.createdAt, revisions: new Map() }
      out.set(r.batch, v)
    }
    v.revisions.set(r.documentId, r)
    v.createdAt = Math.min(v.createdAt, r.createdAt)
  }
  return [...out.values()].sort((a, b) => b.createdAt - a.createdAt)
}

export interface SceneChange {
  title: string
  docId?: ID
  before: RichContent | null
  after: RichContent | null
  /** same; changed; new: written since; cut: no longer in the story. */
  status: 'same' | 'changed' | 'new' | 'cut'
  added: number
  removed: number
}

/** Each scene of the story now, against a version of the whole book (and what was cut since). */
export function bookChanges(
  scenes: ReadonlyArray<{ title: string; docId?: ID; content: RichContent | null | undefined }>,
  version: BookVersion,
  titleOf: (docId: ID) => string = () => 'A scene no longer in the story',
): SceneChange[] {
  const seen = new Set<ID>()
  const out: SceneChange[] = scenes.map((s) => {
    const rev = s.docId ? version.revisions.get(s.docId) : undefined
    if (s.docId) seen.add(s.docId)
    const before = rev?.content ?? null
    const after = s.content ?? null
    const base = { title: s.title, docId: s.docId, before, after }
    if (!paragraphsOf(before).length && !paragraphsOf(after).length)
      return { ...base, status: 'same', added: 0, removed: 0 }
    if (!rev || !paragraphsOf(before).length) {
      const c = compareContents(null, after)
      return { ...base, status: 'new', added: c.added, removed: 0 }
    }
    if (sameWriting(before, after)) return { ...base, status: 'same', added: 0, removed: 0 }
    const c = compareContents(before, after)
    return { ...base, status: 'changed', added: c.added, removed: c.removed }
  })
  for (const [docId, rev] of version.revisions)
    if (!seen.has(docId) && paragraphsOf(rev.content).length) {
      const c = compareContents(rev.content, null)
      out.push({
        title: titleOf(docId),
        docId,
        before: rev.content,
        after: null,
        status: 'cut',
        added: 0,
        removed: c.removed,
      })
    }
  return out
}

/** What changed, in a few words ("+120 words, −45 words, 8 paragraphs changed"). */
export function changeSummary(
  c: { added: number; removed: number; changed: number },
  script = false,
) {
  if (!c.changed) return 'No changes.'
  return [
    c.added ? `${c.added.toLocaleString()} ${c.added === 1 ? 'word' : 'words'} put in` : '',
    c.removed ? `${c.removed.toLocaleString()} taken out` : '',
    `${`${c.changed.toLocaleString()} ${script ? (c.changed === 1 ? 'line' : 'lines') : c.changed === 1 ? 'paragraph' : 'paragraphs'}`} changed`,
  ]
    .filter(Boolean)
    .join(' · ')
}
