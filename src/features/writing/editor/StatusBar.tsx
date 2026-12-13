/**
 * Under the page (D67): words and characters (of the selection, when there is
 * one), reading time, progress to the document's goal, and whether it's saved.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { Check, CircleAlert, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useDailyGoal, useWorkspace } from '../../../state/react'
import { allSpacesToday } from '../../../core/writingStats'
import { pagesKey } from './screenplay'
import { setPageZoom, usePageZoom } from './zoom'
import styles from '../Writing.module.css'

function count(editor: Editor) {
  const doc = editor.state.doc
  return {
    words: words(doc.textBetween(0, doc.content.size, ' ', ' ')),
    chars: doc.textContent.length,
  }
}

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

export function StatusBar({
  editor,
  goal,
  paged,
}: {
  editor: Editor
  goal?: number
  /** Page layout view: shows the page zoom when it isn't 100%. */
  paged?: boolean
}) {
  const zoom = usePageZoom()
  const save = useWorkspace((s) => s.save)
  // The whole-document count is refreshed a moment after typing pauses, so long books
  // stay quick to type in; the selection's count is live.
  const [totals, setTotals] = useState(() => count(editor))
  // Another editor (the next scene of the whole story, D128): count it straight away.
  const [counted, setCounted] = useState(editor)
  if (counted !== editor) {
    setCounted(editor)
    setTotals(count(editor))
  }
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const onUpdate = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setTotals(count(editor)), 250)
    }
    editor.on('update', onUpdate)
    return () => {
      if (timer) clearTimeout(timer)
      editor.off('update', onUpdate)
    }
  }, [editor])
  const picked = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const { from, to, empty } = e.state.selection
      if (empty) return { words: 0, chars: 0 }
      const text = e.state.doc.textBetween(from, to, ' ', ' ')
      return { words: words(text), chars: text.length }
    },
  })
  const st = { ...totals, pickedWords: picked.words, pickedChars: picked.chars }
  const minutes = Math.max(1, Math.round(st.words / 230))
  // Scripts (D70): pages, and the rule of thumb of a minute of screen time a page.
  const pages = useEditorState({
    editor,
    selector: ({ editor: e }) => pagesKey.getState(e.state)?.pages ?? null,
  })
  return (
    <footer className={styles.status} aria-label="Document status">
      <span>
        {st.pickedWords > 0 ? (
          <>
            <strong>{st.pickedWords.toLocaleString()}</strong> of {st.words.toLocaleString()} words
            selected · {st.pickedChars.toLocaleString()} characters
          </>
        ) : (
          <>
            {pages !== null && (
              <>
                <strong>{pages}</strong> {pages === 1 ? 'page' : 'pages'} · about {pages} min on
                screen ·{' '}
              </>
            )}
            <strong>{st.words.toLocaleString()}</strong> words · {st.chars.toLocaleString()}{' '}
            characters · {minutes} min read
          </>
        )}
      </span>
      {goal ? (
        <span className={styles.goal} title={`Goal: ${goal.toLocaleString()} words`}>
          <span className={styles.goalBar}>
            <span style={{ width: `${Math.min(100, (st.words / goal) * 100)}%` }} />
          </span>
          {Math.min(100, Math.round((st.words / goal) * 100))}% of {goal.toLocaleString()}
        </span>
      ) : null}
      <TodayWords />
      {paged && zoom !== 1 && (
        <button
          type="button"
          className={styles.zoomReset}
          title="Pinch or ⌘-scroll over the pages to zoom. Click for actual size."
          onClick={() => setPageZoom(1)}
        >
          Zoom {Math.round(zoom * 100)}%
        </button>
      )}
      <span className={styles.saved} data-status={save.status} aria-live="polite">
        {save.status === 'saving' ? (
          <>
            <LoaderCircle size={13} className={styles.spin} aria-hidden="true" /> Saving…
          </>
        ) : save.status === 'error' ? (
          <>
            <CircleAlert size={13} aria-hidden="true" /> Not saved yet — retrying
          </>
        ) : (
          <>
            <Check size={13} aria-hidden="true" /> Saved
          </>
        )}
      </span>
    </footer>
  )
}

/** Words written today in every space, against the one daily goal (D72, D114). */
function TodayWords() {
  const spaces = useWorkspace((s) => s.spaces)
  const goal = useDailyGoal()
  const today = allSpacesToday(spaces, Date.now()).today
  if (!goal && !today) return null
  const met = !!goal && today >= goal
  return (
    <span
      className={styles.today}
      data-met={met || undefined}
      title="Words written today, in all your spaces (set a daily goal on Writing → Progress)"
    >
      Today {today.toLocaleString()}
      {goal ? ` / ${goal.toLocaleString()}` : ''}
      {met ? ' ✓' : ''}
    </span>
  )
}
