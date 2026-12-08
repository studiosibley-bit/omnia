/**
 * Find and replace across a story or a whole space (D111, writer review P2-2):
 * renaming a character, changing a place name, fixing a repeated tic.
 *
 * Matches are found in the words of each document (not in @-mentions, which
 * always show the entry's current name anyway, nor inside footnotes). A match
 * has to sit within one run of text with the same formatting: "the *old* inn"
 * isn't found by searching "old inn".
 *
 * Replacing returns one set of patches, so the whole replace is one undo step.
 */
import type { SpaceDoc } from './doc'
import { readText } from './mentions'
import type { ID, RichContent, WritingDoc } from './model/types'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { currentPlan, scenesInOrder } from './plans'
import { liveDocuments, setContent } from './writing'

export interface FindOptions {
  matchCase?: boolean
  /** Only whole words: "Wren" but not "Wrenfield". */
  wholeWord?: boolean
  /** Only this story's writing; otherwise the whole space. */
  storyId?: ID | null
}

export interface TextMatch {
  /** `documentId:n` — the n-th match in that document. */
  id: string
  documentId: ID
  /** The words before and after, for the results list. */
  before: string
  text: string
  after: string
}

export interface MatchGroup {
  /** "Chapter 3 — Steam and Iron", a story's title, or "Other writing". */
  label: string
  /** The scene or document: "5. The first engine is lit". */
  documents: Array<{ document: WritingDoc; title: string; matches: TextMatch[] }>
}

const ROOM = 40

/** The pattern for `query`, or null when there's nothing to look for. */
export function findPattern(query: string, opts: FindOptions = {}): RegExp | null {
  if (!query) return null
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const body = opts.wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped
  return new RegExp(body, `gu${opts.matchCase ? '' : 'i'}`)
}

/** The documents a search covers, in reading order: a story's scenes first, in the outline's order. */
function documentsIn(doc: SpaceDoc, storyId?: ID | null): WritingDoc[] {
  const docs = liveDocuments(doc).filter(
    (d) => d.role === 'document' && !d.template && (!storyId || d.projectId === storyId),
  )
  const rank = new Map<ID, number>()
  for (const story of Object.values(doc.projects)) {
    const plan = currentPlan(doc, story.id)
    if (!plan) continue
    scenesInOrder(plan.outline).forEach((r) => rank.set(r.scene.id, r.number))
  }
  const rankOf = (d: WritingDoc) => (d.planNodeId ? (rank.get(d.planNodeId) ?? 1e6) : 1e6)
  return docs.sort(
    (a, b) =>
      // Stories' writing first, then everything else.
      Number(!a.projectId) - Number(!b.projectId) ||
      (a.projectId ?? '').localeCompare(b.projectId ?? '') ||
      rankOf(a) - rankOf(b) ||
      a.order - b.order ||
      a.title.localeCompare(b.title),
  )
}

/** Every text run in a document, in order. */
function textRuns(content: RichContent | null, out: RichContent[] = []): RichContent[] {
  if (!content) return out
  if (content.type === 'text' && content.text) out.push(content)
  content.content?.forEach((c) => textRuns(c, out))
  return out
}

/** Where `query` appears in one document. */
export function matchesIn(d: WritingDoc, query: string, opts: FindOptions = {}): TextMatch[] {
  const pattern = findPattern(query, opts)
  if (!pattern) return []
  const out: TextMatch[] = []
  for (const run of textRuns(d.content)) {
    const t = run.text!
    for (const m of t.matchAll(pattern)) {
      if (!m[0]) continue
      const at = m.index
      out.push({
        id: `${d.id}:${out.length}`,
        documentId: d.id,
        before: (at > ROOM ? '…' : '') + t.slice(Math.max(0, at - ROOM), at),
        text: m[0],
        after:
          t.slice(at + m[0].length, at + m[0].length + ROOM) +
          (t.length > at + m[0].length + ROOM ? '…' : ''),
      })
    }
  }
  return out
}

/** Every match in a story (or the whole space), grouped by chapter, in reading order. */
export function findInWriting(doc: SpaceDoc, query: string, opts: FindOptions = {}): MatchGroup[] {
  if (!findPattern(query, opts)) return []
  const groups: MatchGroup[] = []
  const where = new Map<ID, { label: string; title: string }>()
  for (const story of Object.values(doc.projects)) {
    const plan = currentPlan(doc, story.id)
    if (!plan) continue
    for (const r of scenesInOrder(plan.outline)) {
      const unit = r.group ?? r.act
      where.set(r.scene.id, {
        label: unit ? readText(unit.text) || 'Untitled' : story.title || 'Untitled story',
        title: `${r.number}. ${readText(r.scene.text) || 'Untitled scene'}`,
      })
    }
  }
  for (const d of documentsIn(doc, opts.storyId)) {
    const matches = matchesIn(d, query, opts)
    if (matches.length === 0) continue
    const scene = d.planNodeId ? where.get(d.planNodeId) : undefined
    const story = d.projectId ? doc.projects[d.projectId] : undefined
    const label = scene?.label ?? (story ? story.title || 'Untitled story' : 'Other writing')
    const title = scene?.title ?? (d.title || 'Untitled')
    let group = groups.at(-1)
    if (!group || group.label !== label) {
      group = { label, documents: [] }
      groups.push(group)
    }
    group.documents.push({ document: d, title, matches })
  }
  return groups
}

/**
 * Replace matches: all of them, or only those whose ids are in `only`. One patch per
 * changed document, all returned together (one undo step).
 */
export function replaceInWriting(
  doc: SpaceDoc,
  query: string,
  replacement: string,
  opts: FindOptions,
  ctx: OpContext,
  only?: ReadonlySet<string>,
): Patch[] {
  const pattern = findPattern(query, opts)
  if (!pattern) return []
  const patches: Patch[] = []
  for (const d of documentsIn(doc, opts.storyId)) {
    if (!d.content) continue
    let n = 0
    let changed = false
    const swap = (c: RichContent): RichContent => {
      if (c.type === 'text' && c.text) {
        const text = c.text.replace(pattern, (m) => {
          if (!m) return m
          const id = `${d.id}:${n++}`
          if (only && !only.has(id)) return m
          changed = true
          return replacement
        })
        return text === c.text ? c : { ...c, text }
      }
      if (!c.content) return c
      const kids = c.content.map(swap)
      return kids.every((k, i) => k === c.content![i]) ? c : { ...c, content: kids }
    }
    const content = swap(d.content)
    // An emptied run of text isn't allowed in a document: drop it.
    if (changed) patches.push(...setContent(doc, d.id, dropEmptyText(content), ctx))
  }
  return patches
}

function dropEmptyText(c: RichContent): RichContent {
  if (!c.content) return c
  return {
    ...c,
    content: c.content.filter((k) => !(k.type === 'text' && !k.text)).map(dropEmptyText),
  }
}

/** How many matches the groups hold. */
export const matchCount = (groups: readonly MatchGroup[]) =>
  groups.reduce((n, g) => n + g.documents.reduce((m, d) => m + d.matches.length, 0), 0)

/** Just the first `n` matches, still grouped (for a list that can't show thousands). */
export function firstMatches(groups: readonly MatchGroup[], n: number): MatchGroup[] {
  const out: MatchGroup[] = []
  let left = n
  for (const g of groups) {
    const documents: MatchGroup['documents'] = []
    for (const d of g.documents) {
      if (left <= 0) break
      const matches = d.matches.slice(0, left)
      left -= matches.length
      documents.push({ ...d, matches })
    }
    if (documents.length) out.push({ ...g, documents })
    if (left <= 0) break
  }
  return out
}
