/**
 * Finding writing (audit L3): documents by title, and by the words inside
 * them, for ⌘K. A scene's writing is found by the scene's name too.
 */
import type { SpaceDoc } from './doc'
import { titleOf } from './manuscript'
import type { RichContent, WritingDoc } from './model/types'
import { toPlainText } from './richText'
import { liveDocuments } from './writing'

export interface WritingHit {
  document: WritingDoc
  title: string
  /** For a match inside the text: the words around it. */
  snippet?: string
  score: number
}

const textCache = new WeakMap<RichContent, string>()
function textOf(content: RichContent | null): string {
  if (!content) return ''
  let t = textCache.get(content)
  if (t === undefined) {
    t = toPlainText(content).replace(/\s+/g, ' ')
    textCache.set(content, t)
  }
  return t
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** The words around the first place `q` appears (accents and case ignored). */
export function snippetAround(text: string, q: string, room = 36): string | undefined {
  // Folding keeps lengths for the letters we care about; fall back to the plain index if not.
  const folded = fold(text)
  const at =
    folded.length === text.length
      ? folded.indexOf(fold(q))
      : text.toLowerCase().indexOf(q.toLowerCase())
  if (at < 0) return undefined
  let from = Math.max(0, at - room)
  let to = Math.min(text.length, at + q.length + room)
  // Whole words at the edges.
  if (from > 0) from = text.indexOf(' ', from) + 1 || from
  if (to < text.length)
    to = text.lastIndexOf(' ', to) > at + q.length ? text.lastIndexOf(' ', to) : to
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`
}

export function searchWriting(doc: SpaceDoc, query: string, limit = 8): WritingHit[] {
  const q = query.trim()
  if (q.length < 2) return []
  const fq = fold(q)
  const hits: WritingHit[] = []
  for (const d of liveDocuments(doc)) {
    if (d.role !== 'document' || d.template) continue
    const title = titleOf(doc, d) || d.title || 'Untitled'
    const ft = fold(title)
    let score = 0
    if (ft === fq) score = 1
    else if (ft.startsWith(fq)) score = 0.9
    else if (ft.split(/[\s\-–—_/,.]+/).some((w) => w.startsWith(fq))) score = 0.8
    else if (ft.includes(fq)) score = 0.6
    if (score) {
      hits.push({ document: d, title, score })
      continue
    }
    const snippet = snippetAround(textOf(d.content), q)
    if (snippet) hits.push({ document: d, title, snippet, score: 0.2 })
  }
  return hits
    .sort((a, b) => b.score - a.score || b.document.updatedAt - a.document.updatedAt)
    .slice(0, limit)
}
