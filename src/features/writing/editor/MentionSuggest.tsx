/**
 * The "@" suggestions in the writing editor (audit L1): the same list as every
 * other text box — entries of this space, then "Create “…” as …" — drawn under
 * (or above) the line being typed, never over it.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { ArrowUpRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMentions } from '../../mentions/MentionContext'
import { MentionPopup, mentionOptions, type MentionOption } from '../../mentions/MentionTextarea'
import { shownFor } from '../../../core/mentions'
import { closeMentionSuggest, mentionQuery, type MentionStorage } from './mention'

const storageOf = (editor: Editor) =>
  (editor.storage as unknown as { mention?: MentionStorage }).mention

export function MentionSuggest({ editor }: { editor: Editor }) {
  const api = useMentions()

  // The editor shows current names and opens entries through the space.
  useEffect(() => {
    const s = storageOf(editor)
    if (!s) return
    s.titleOf = api.titleOf
    s.isLive = api.isLive
    s.open = api.open
    // Names may have changed since the mentions were drawn.
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false))
  }, [editor, api])

  const query = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const q = mentionQuery(e.state)
      return q ? `${q.from}|${q.to}|${q.query}` : ''
    },
  })
  const q = useMemo(() => {
    if (!query) return null
    const [from, to, ...rest] = query.split('|')
    return { from: Number(from), to: Number(to), query: rest.join('|') }
  }, [query])

  const options = useMemo(() => (q ? mentionOptions(api, q.query) : []), [api, q])
  // A space after the name with nothing matching means it was just an "@" in the text.
  const entries = options.filter((o) => o.kind === 'entry').length
  const show = !!q && options.length > 0 && (entries > 0 || !q.query.includes(' '))

  const [active, setActive] = useState(0)
  const [lastQuery, setLastQuery] = useState(query)
  if (lastQuery !== query) {
    setLastQuery(query)
    setActive(0)
  }

  const choose = (o: MentionOption) => {
    if (!q) return
    const id = o.kind === 'entry' ? o.item.id : api.create(o.title, o.typeId)
    if (!id) return
    const label = o.kind === 'entry' ? o.item.title : o.title
    // Keep the writer's wording (D104): "@Gran" stays "Gran", "@Wren" stays "Wren".
    const shown = o.kind === 'entry' ? shownFor(o.item.title, o.item.alias, q.query) : null
    // A space after the name, unless a space or punctuation already follows (B2).
    const next = editor.state.doc.textBetween(
      q.to,
      Math.min(q.to + 1, editor.state.doc.content.size - 1),
    )
    const space = !next || !/^[\s.,;:!?)\]}”’"'…—-]/.test(next)
    editor
      .chain()
      .focus()
      .insertContentAt({ from: q.from, to: q.to }, [
        { type: 'mention', attrs: { id, label, shown } },
        ...(space ? [{ type: 'text', text: ' ' }] : []),
      ])
      .run()
  }

  // Keys go to the list while it's open.
  const keys = useRef<(e: KeyboardEvent) => boolean>(() => false)
  const onKey = (e: KeyboardEvent) => {
    if (!show || e.isComposing) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const d = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a + d + options.length) % options.length)
      return true
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      choose(options[Math.min(active, options.length - 1)]!)
      return true
    }
    if (e.key === 'Escape') {
      closeMentionSuggest(editor.view)
      return true
    }
    return false
  }
  useLayoutEffect(() => {
    keys.current = onKey
  })
  useEffect(() => {
    const s = storageOf(editor)
    if (!s) return
    s.onKey = (e) => keys.current(e)
    return () => {
      s.onKey = null
    }
  }, [editor])

  if (!show || !q || editor.isDestroyed) return null
  let pos: { left: number; top?: number; bottom?: number }
  try {
    const at = editor.view.coordsAtPos(q.from)
    const left = Math.min(at.left, window.innerWidth - 300)
    pos =
      at.bottom + 4 + 260 <= window.innerHeight
        ? { left, top: at.bottom + 4 }
        : { left, bottom: window.innerHeight - at.top + 4 }
  } catch {
    return null
  }
  return (
    <MentionPopup
      pos={pos}
      options={options}
      active={Math.min(active, options.length - 1)}
      onHover={setActive}
      onChoose={choose}
    />
  )
}

/**
 * Clicking a mention in the text shows a small card under it: "Open …", so
 * the entry is one click away without knowing about ⌘-click, and what the
 * text says — the full name, a short form, one of its other names, or your
 * own words (D104). It goes away on the next click elsewhere, typing,
 * scrolling or Escape.
 */
export function MentionCard({ editor }: { editor: Editor }) {
  const api = useMentions()
  const [shown, setShown] = useState<{
    id: string
    pos: number
    left: number
    top: number
  } | null>(null)
  const [other, setOther] = useState<string | null>(null)

  useEffect(() => {
    const s = storageOf(editor)
    if (!s) return
    s.reveal = (id, el, pos) => {
      const r = el.getBoundingClientRect()
      setOther(null)
      setShown({ id, pos, left: Math.min(r.left, window.innerWidth - 320), top: r.bottom + 6 })
    }
    return () => {
      s.reveal = null
    }
  }, [editor])

  useEffect(() => {
    if (!shown) return
    const close = () => setShown(null)
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-mention-card], [data-mention]')) close()
    }
    const onKey = (e: KeyboardEvent) => {
      // Typing in the card's own box is fine.
      if ((e.target as Element | null)?.closest?.('[data-mention-card]')) return
      if (e.key === 'Escape' || e.key.length === 1 || e.key === 'Backspace') close()
    }
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [shown])

  if (!shown || !api.isLive(shown.id) || editor.isDestroyed) return null
  const node = editor.state.doc.nodeAt(shown.pos)
  if (node?.type.name !== 'mention') return null
  const name = api.titleOf(shown.id) ?? 'entry'
  const now = node.attrs.shown ? String(node.attrs.shown) : name
  const first = name.split(/\s+/)[0] ?? name
  const choices = [...new Set([name, first, ...api.aliasesOf(shown.id), now])].filter(Boolean)

  const write = (text: string) => {
    const t = text.replace(/\s+/g, ' ').trim()
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(shown.pos, undefined, {
        ...node.attrs,
        shown: t && t !== name ? t : null,
      }),
    )
    setShown(null)
    // After the card's box has gone, so the cursor lands back in the text.
    requestAnimationFrame(() => editor.commands.focus())
  }

  return (
    <div
      data-mention-card=""
      className="doc-mention-panel"
      style={{ left: shown.left, top: shown.top }}
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
      }}
    >
      <button
        type="button"
        className="doc-mention-card"
        onClick={() => {
          setShown(null)
          api.open(shown.id)
        }}
      >
        Open {name} <ArrowUpRight size={14} aria-hidden="true" />
      </button>
      <div className="doc-mention-shown" role="group" aria-label="What the text says">
        <span className="doc-mention-shown-label">Text says</span>
        {other === null ? (
          <>
            {choices.map((c) => (
              <button
                key={c}
                type="button"
                className="doc-mention-choice"
                aria-pressed={c === now}
                onClick={() => write(c)}
              >
                {c}
              </button>
            ))}
            <button type="button" className="doc-mention-choice" onClick={() => setOther(now)}>
              Other…
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              write(other)
            }}
          >
            <input
              autoFocus
              className="doc-mention-input"
              aria-label={`What the text says for ${name}`}
              value={other}
              onChange={(e) => setOther(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setShown(null)
              }}
            />
          </form>
        )}
      </div>
    </div>
  )
}
