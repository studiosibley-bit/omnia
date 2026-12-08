/**
 * The toolkit the example spaces are built with (D101). Everything goes
 * through ordinary operations, so an example is exactly what a person could
 * have made by hand — nothing special to upgrade or break later.
 *
 * Pictures are drawn (as SVG) here and turned into images by the app when
 * the example is opened; the records point at them by id.
 */
import { citationOf } from '../citations'
import { applyPatches, emptyDoc, type SpaceDoc } from '../doc'
import { mentionToken } from '../mentions'
import type {
  DocRevision,
  Entity,
  FieldKey,
  FieldValue,
  ID,
  Link,
  RichContent,
  Song,
  Space,
  SpaceKind,
  WritingDoc,
} from '../model/types'
import * as ops from '../ops'
import type { OpContext } from '../ops'
import type { Patch } from '../patch'
import { dayNumber, dayToIso, longDay } from '../realDates'
import { addComment } from '../comments'
import { createDocument, setContent, updateDocument, type DocChanges } from '../writing'
import { dayKey } from '../writingStats'

/** A picture drawn for an example, made into an image when the example opens. */
export interface ExamplePicture {
  id: ID
  svg: string
  width: number
  height: number
}

/** What building an example gives back. */
export interface ExampleResult {
  space: Space
  patches: Patch[]
  /** Earlier versions of documents, stored apart (see the workspace's putRevisions). */
  revisions: DocRevision[]
  pictures: ExamplePicture[]
}

export const DAY = 86_400_000

export function startExample(
  input: { title: string; kind: SpaceKind; description: string },
  ctx: OpContext,
) {
  const created = ops.createSpace(input, ctx)
  let doc: SpaceDoc = applyPatches(emptyDoc(created.space), created.patches)
  const all: Patch[] = [...created.patches]
  const pictures: ExamplePicture[] = []
  const revisions: DocRevision[] = []

  const apply = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    all.push(...patches)
  }
  const typeId = (key: string) =>
    Object.values(doc.entityTypes).find((t) => t.presetKey === key)!.id
  const fresh = (e: Entity) => doc.entities[e.id]!

  /* ---------- Entries ---------- */

  const make = (key: string, title: string, summary = '', containerId?: ID): Entity => {
    const r = ops.createEntity(doc, { typeId: typeId(key), title, summary, containerId }, ctx)
    apply(r.patches)
    return r.entity
  }
  /** Fill in a field by its key or label. */
  const set = (e: Entity, key: FieldKey | string, value: FieldValue) => {
    const f = fresh(e).fields.find((x) => x.key === key || x.label === key)
    if (!f) throw new Error(`No field “${key}” on ${e.title}`)
    apply(ops.setFieldValue(doc, e.id, f.id, value, ctx))
  }
  /** Fill in several text fields at once. */
  const fill = (e: Entity, values: Record<string, FieldValue>) => {
    for (const [k, v] of Object.entries(values)) set(e, k, v)
  }
  /** Add a field of your own, filled in. */
  const extra = (
    e: Entity,
    label: string,
    value: FieldValue,
    kind: Parameters<typeof ops.addField>[2]['kind'] = 'longText',
    options?: string[],
  ) => {
    const r = ops.addField(doc, e.id, { label, kind, ...(options ? { options } : {}) }, ctx)
    apply(r.patches)
    apply(ops.setFieldValue(doc, e.id, r.field.id, value, ctx))
  }
  const tags = (e: Entity, list: string[]) =>
    apply(ops.updateEntity(doc, e.id, { tags: list }, ctx))
  const songs = (list: Array<Omit<Song, 'id'>>): Song[] =>
    list.map((s) => ({ id: ctx.newId(), ...s }))
  const update = (e: Entity, changes: Parameters<typeof ops.updateEntity>[2]) =>
    apply(ops.updateEntity(doc, e.id, changes, ctx))

  /* ---------- Links ---------- */

  const link = (
    from: Entity,
    to: Entity,
    kind: string,
    more: {
      directed?: boolean
      notes?: string
      description?: string
      history?: string
      status?: string
      strength?: number
    } = {},
  ): Link => {
    const { directed = true, notes = '', ...details } = more
    const r = ops.addLink(doc, { fromId: from.id, toId: to.id, kind, directed, notes }, ctx)
    apply(r.patches)
    if (Object.keys(details).length) apply(ops.updateLink(doc, r.link.id, details, ctx))
    return doc.links[r.link.id]!
  }
  /** Point a reference field (Part of, Leader, Project…) at another entry. */
  const refLink = (from: Entity, key: FieldKey, to: Entity) => {
    const f = fresh(from).fields.find((x) => x.key === key)
    if (!f) throw new Error(`No ${key} field on ${from.title}`)
    apply(
      ops.addLink(doc, { fromId: from.id, toId: to.id, kind: f.label, fieldId: f.id }, ctx).patches,
    )
  }

  /* ---------- Text ---------- */

  const m = (e: Entity) => mentionToken(e.id, e.title)
  /** Bullets for an outline field; a [text, children] pair nests. */
  const bullets = (...items: Bullet[]) => ({ nodes: items.map(toNode) })
  function toNode(it: Bullet): { id: ID; text: string; children: ReturnType<typeof toNode>[] } {
    const [text, kids] = typeof it === 'string' ? [it, []] : it
    return { id: ctx.newId(), text, children: kids.map(toNode) }
  }

  /* ---------- Dates ---------- */

  const today = dayNumber(new Date(ctx.now()))
  /** A real date, `days` from today (planning and research). */
  const day = (days: number): FieldValue => {
    const n = today + days
    return { label: longDay(n), sort: n, iso: dayToIso(n) }
  }
  /** A story-world date. */
  const when = (label: string, sort: number): FieldValue => ({ label, sort })

  /* ---------- Writing ---------- */

  const write = (
    title: string,
    kind: WritingDoc['kind'],
    where: { projectId?: ID | null; parentId?: ID | null; template?: boolean },
    content: RichContent,
    changes: DocChanges = {},
  ): WritingDoc => {
    const r = createDocument(doc, { title, kind, ...where }, ctx)
    apply(r.patches)
    apply(setContent(doc, r.document.id, content, ctx))
    if (Object.keys(changes).length) apply(updateDocument(doc, r.document.id, changes, ctx))
    return doc.documents[r.document.id]!
  }
  const folder = (title: string, projectId: ID | null, parentId: ID | null = null) => {
    const r = createDocument(
      doc,
      { title, kind: 'notes', projectId, parentId, role: 'folder' },
      ctx,
    )
    apply(r.patches)
    return r.document
  }
  /** Comment on words already in a document (they carry the matching mark). */
  const comment = (d: WritingDoc, id: ID, text: string, quote: string, replies: string[] = []) => {
    apply(addComment(doc, d.id, { id, text, quote }, ctx))
    if (replies.length) {
      const list = (doc.documents[d.id]!.comments ?? []).map((c) =>
        c.id === id
          ? {
              ...c,
              replies: replies.map((r, i) => ({
                id: ctx.newId(),
                text: r,
                createdAt: ctx.now() + i,
              })),
            }
          : c,
      )
      apply(updateDocument(doc, d.id, { comments: list }, ctx))
    }
  }
  /** An earlier version of a document, `daysAgo` days back. */
  const version = (d: WritingDoc, daysAgo: number, content: RichContent, label?: string) => {
    revisions.push({
      id: ctx.newId(),
      spaceId: doc.space.id,
      documentId: d.id,
      content,
      words: countWords(content),
      createdAt: ctx.now() - daysAgo * DAY,
      ...(label ? { label } : {}),
    })
  }
  /** Words written on each of the last days (oldest first), and a daily goal. */
  const writingLog = (wordsPerDay: number[], dailyGoal: number) => {
    const days: Record<string, number> = {}
    wordsPerDay.forEach((n, i) => {
      if (n > 0) days[dayKey(ctx.now() - (wordsPerDay.length - 1 - i) * DAY)] = n
    })
    // Marked as sample, so the library's Today and goal don't count it (D114).
    apply(
      ops.updateSpace(
        doc.space,
        { writing: { dailyGoal, days, sample: { days: { ...days }, dailyGoal } } },
        ctx,
      ),
    )
  }

  /* ---------- Pictures ---------- */

  const picture = (svg: string, width: number, height: number): ID => {
    const id = ctx.newId()
    pictures.push({ id, svg, width, height })
    return id
  }

  return {
    get doc() {
      return doc
    },
    ctx,
    apply,
    make,
    set,
    fill,
    extra,
    tags,
    songs,
    update,
    link,
    refLink,
    m,
    bullets,
    day,
    when,
    write,
    folder,
    comment,
    version,
    writingLog,
    picture,
    finish: (): ExampleResult => ({ space: doc.space, patches: all, revisions, pictures }),
  }
}

export type Bullet = string | [string, Bullet[]]
export type Kit = ReturnType<typeof startExample>

/* ------------------------------------------------------------------ */
/* Rich text                                                            */
/* ------------------------------------------------------------------ */

type Inline = string | RichContent

export const mention = (e: Entity): RichContent => ({
  type: 'mention',
  attrs: { id: e.id, label: e.title },
})
export const cite = (source: Entity): RichContent => ({
  type: 'footnote',
  attrs: { note: citationOf(source), sourceId: source.id },
})
export const footnote = (note: string): RichContent => ({ type: 'footnote', attrs: { note } })
const inline = (p: Inline): RichContent => (typeof p === 'string' ? text(p) : p)
export const text = (t: string, marks?: RichContent['marks']): RichContent => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
})
export const bold = (t: string) => text(t, [{ type: 'bold' }])
export const italic = (t: string) => text(t, [{ type: 'italic' }])
/** Words with a comment on them (the comment itself is added with `comment`). */
export const commented = (t: string, id: ID) => text(t, [{ type: 'comment', attrs: { id } }])
export const para = (...parts: Inline[]): RichContent => ({
  type: 'paragraph',
  content: parts.map(inline),
})
export const heading = (t: string, level = 2): RichContent => ({
  type: 'heading',
  attrs: { level },
  content: [text(t)],
})
export const quote = (...paras: RichContent[]): RichContent => ({
  type: 'blockquote',
  content: paras,
})
export const list = (items: Inline[][], ordered = false): RichContent => ({
  type: ordered ? 'orderedList' : 'bulletList',
  content: items.map((parts) => ({ type: 'listItem', content: [para(...parts)] })),
})
export const rule = (): RichContent => ({ type: 'horizontalRule' })
export const body = (...blocks: RichContent[]): RichContent => ({ type: 'doc', content: blocks })
/** Paragraphs from plain text, one per blank-line-separated block. */
export const prose = (...paragraphs: string[]): RichContent[] => paragraphs.map((p) => para(p))

export function countWords(content: RichContent): number {
  let n = 0
  const walk = (c: RichContent) => {
    if (c.type === 'text' && c.text) n += c.text.split(/\s+/).filter(Boolean).length
    c.content?.forEach(walk)
  }
  walk(content)
  return n
}
