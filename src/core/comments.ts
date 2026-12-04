/**
 * Comments on a document's words (D72). The words carry a `comment` mark
 * with the comment's id; the comment itself (its text, replies, whether it's
 * resolved) is kept on the document. If the words go, the comment stays,
 * shown with the words it was made on.
 */
import type { SpaceDoc } from './doc'
import type { DocComment, ID } from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import { updateDocument } from './writing'

const commentsOf = (doc: SpaceDoc, docId: ID) => {
  const d = doc.documents[docId]
  if (!d) throw new OpError('Document not found')
  return d.comments ?? []
}

const clean = (text: string) => {
  const t = text.trim()
  if (!t) throw new OpError('Write the comment first')
  return t.slice(0, 4000)
}

export function addComment(
  doc: SpaceDoc,
  docId: ID,
  input: { id: ID; text: string; quote: string },
  ctx: OpContext,
): Patch[] {
  const comment: DocComment = {
    id: input.id,
    text: clean(input.text),
    quote: input.quote.slice(0, 300),
    createdAt: ctx.now(),
  }
  return updateDocument(doc, docId, { comments: [...commentsOf(doc, docId), comment] }, ctx)
}

function change(
  doc: SpaceDoc,
  docId: ID,
  id: ID,
  fn: (c: DocComment) => DocComment | null,
  ctx: OpContext,
): Patch[] {
  const list = commentsOf(doc, docId)
  if (!list.some((c) => c.id === id)) throw new OpError('Comment not found')
  const comments = list.flatMap((c) => {
    if (c.id !== id) return [c]
    const next = fn(c)
    return next ? [next] : []
  })
  return updateDocument(doc, docId, { comments }, ctx)
}

export const editComment = (doc: SpaceDoc, docId: ID, id: ID, text: string, ctx: OpContext) =>
  change(doc, docId, id, (c) => ({ ...c, text: clean(text) }), ctx)

export const resolveComment = (
  doc: SpaceDoc,
  docId: ID,
  id: ID,
  resolved: boolean,
  ctx: OpContext,
) =>
  change(
    doc,
    docId,
    id,
    (c) => {
      const { resolved: _r, ...rest } = c
      return resolved ? { ...rest, resolved: true } : rest
    },
    ctx,
  )

export const replyToComment = (doc: SpaceDoc, docId: ID, id: ID, text: string, ctx: OpContext) =>
  change(
    doc,
    docId,
    id,
    (c) => ({
      ...c,
      replies: [...(c.replies ?? []), { id: ctx.newId(), text: clean(text), createdAt: ctx.now() }],
    }),
    ctx,
  )

export const deleteComment = (doc: SpaceDoc, docId: ID, id: ID, ctx: OpContext) =>
  change(doc, docId, id, () => null, ctx)
