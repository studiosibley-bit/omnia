/**
 * Comments (D72), in the side panel: write one on the selected words, reply,
 * resolve, delete. Clicking a comment selects its words; putting the cursor
 * in commented words lights up their comment.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { Check, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addComment, deleteComment, replyToComment, resolveComment } from '../../core/comments'
import type { DocComment, WritingDoc } from '../../core/model/types'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import {
  commentRanges,
  commentsAtCursor,
  markCommentResolved,
  removeCommentMarks,
  showComment,
} from './editor/annotations'
import styles from './Writing.module.css'

export interface CommentDraft {
  from: number
  to: number
  quote: string
}

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

/** ⌘Enter (or Ctrl+Enter) sends; Escape cancels. */
function sendKeys(send: () => void, cancel: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      send()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      cancel()
    }
  }
}

export function CommentsPanel({
  editor,
  document: d,
  draft,
  onDraftDone,
}: {
  editor: Editor
  document: WritingDoc
  draft: CommentDraft | null
  onDraftDone: () => void
}) {
  const { perform } = useActions()
  const [showResolved, setShowResolved] = useState(false)
  const at = useEditorState({
    editor,
    selector: ({ editor: e }) => commentsAtCursor(e).join(' '),
  })
  const active = new Set(at.split(' ').filter(Boolean))
  const comments = d.comments ?? []
  const open = comments.filter((c) => !c.resolved)
  const resolved = comments.filter((c) => c.resolved)

  return (
    <div className={styles.comments}>
      {draft && (
        <NewComment
          draft={draft}
          onCancel={() => {
            onDraftDone()
            editor.commands.focus()
          }}
          onSave={(text) => {
            let id = ''
            const r = perform('Comment', (ctx, x) => {
              id = ctx.newId()
              return addComment(x!, d.id, { id, text, quote: draft.quote }, ctx)
            })
            if (r !== undefined && id) {
              const size = editor.state.doc.content.size
              editor
                .chain()
                .setTextSelection({
                  from: Math.min(draft.from, size),
                  to: Math.min(draft.to, size),
                })
                .setComment(id)
                .run()
            }
            onDraftDone()
          }}
        />
      )}
      {!draft && comments.length === 0 && (
        <p className={styles.panelHint}>
          Select some words and choose Comment in the toolbar (⌥⌘M) to leave a note on them — for
          yourself, or for whoever reads the draft next.
        </p>
      )}
      {open.map((c) => (
        <CommentCard
          key={c.id}
          comment={c}
          editor={editor}
          document={d}
          active={active.has(c.id)}
        />
      ))}
      {resolved.length > 0 && (
        <button
          type="button"
          className={styles.resolvedToggle}
          aria-expanded={showResolved}
          onClick={() => setShowResolved(!showResolved)}
        >
          {showResolved ? 'Hide' : 'Show'} {resolved.length} resolved
        </button>
      )}
      {showResolved &&
        resolved.map((c) => (
          <CommentCard
            key={c.id}
            comment={c}
            editor={editor}
            document={d}
            active={active.has(c.id)}
          />
        ))}
    </div>
  )
}

function NewComment({
  draft,
  onSave,
  onCancel,
}: {
  draft: CommentDraft
  onSave: (text: string) => void
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const send = () => text.trim() && onSave(text)
  return (
    <div className={styles.commentCard} data-active="">
      <q className={styles.commentQuote}>{draft.quote}</q>
      <AutoTextarea
        autoFocus
        className={styles.input}
        value={text}
        placeholder="Your comment…"
        aria-label="New comment"
        maxLength={4000}
        onChange={setText}
        onKeyDown={sendKeys(send, onCancel)}
      />
      <div className={styles.commentActions}>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" disabled={!text.trim()} onClick={send}>
          Comment
        </Button>
      </div>
    </div>
  )
}

function CommentCard({
  comment: c,
  editor,
  document: d,
  active,
}: {
  comment: DocComment
  editor: Editor
  document: WritingDoc
  active: boolean
}) {
  const { perform } = useActions()
  const [reply, setReply] = useState<string | null>(null)
  const present = useEditorState({
    editor,
    selector: ({ editor: e }) => commentRanges(e, c.id).length > 0,
  })
  const sendReply = () => {
    if (!reply?.trim()) return
    perform('Reply', (ctx, x) => replyToComment(x!, d.id, c.id, reply, ctx))
    setReply(null)
  }
  return (
    <article
      className={styles.commentCard}
      data-active={active || undefined}
      data-resolved={c.resolved || undefined}
    >
      <button
        type="button"
        className={styles.commentQuoteButton}
        disabled={!present}
        title={present ? 'Show these words' : 'These words have since been deleted'}
        onClick={() => showComment(editor, c.id)}
      >
        <q className={styles.commentQuote}>{c.quote}</q>
        {!present && <span className={styles.commentGone}>words deleted</span>}
      </button>
      <p className={styles.commentText}>{c.text}</p>
      <time className={styles.commentWhen}>{when(c.createdAt)}</time>
      {(c.replies ?? []).map((r) => (
        <div key={r.id} className={styles.commentReply}>
          <p className={styles.commentText}>{r.text}</p>
          <time className={styles.commentWhen}>{when(r.createdAt)}</time>
        </div>
      ))}
      {reply !== null ? (
        <>
          <AutoTextarea
            autoFocus
            className={styles.input}
            value={reply}
            placeholder="Reply…"
            aria-label="Reply"
            maxLength={4000}
            onChange={setReply}
            onKeyDown={sendKeys(sendReply, () => setReply(null))}
          />
          <div className={styles.commentActions}>
            <Button size="sm" variant="ghost" onClick={() => setReply(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" disabled={!reply.trim()} onClick={sendReply}>
              Reply
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.commentActions}>
          {!c.resolved && (
            <Button size="sm" variant="ghost" onClick={() => setReply('')}>
              Reply
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              markCommentResolved(editor, c.id, !c.resolved)
              perform(c.resolved ? 'Reopen comment' : 'Resolve comment', (ctx, x) =>
                resolveComment(x!, d.id, c.id, !c.resolved, ctx),
              )
            }}
          >
            {c.resolved ? (
              <>
                <RotateCcw size={14} aria-hidden="true" /> Reopen
              </>
            ) : (
              <>
                <Check size={14} aria-hidden="true" /> Resolve
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="Delete comment"
            title="Delete comment"
            onClick={() => {
              removeCommentMarks(editor, c.id)
              perform('Delete comment', (ctx, x) => deleteComment(x!, d.id, c.id, ctx))
            }}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      )}
    </article>
  )
}
