/** Find and replace bar (D67): ⌘F opens it, Enter finds the next match, Esc closes. */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { searchKey } from './searchReplace'
import styles from '../Writing.module.css'

export function FindBar({
  editor,
  onClose,
  across,
}: {
  editor: Editor
  onClose: () => void
  /** Carry the search on across the whole story or space (D111). */
  across?: {
    label: string
    open: (start: {
      query: string
      replacement: string
      matchCase: boolean
      wholeWord: boolean
    }) => void
  }
}) {
  const [query, setQuery] = useState(() => {
    const { from, to } = editor.state.selection
    const picked = editor.state.doc.textBetween(from, to, ' ')
    return picked.length < 80 ? picked : ''
  })
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const found = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const s = searchKey.getState(e.state)
      return { count: s?.matches.length ?? 0, current: s?.current ?? 0 }
    },
  })

  useEffect(() => {
    editor.commands.setSearch(query, { caseSensitive, wholeWord })
  }, [editor, query, caseSensitive, wholeWord])
  useEffect(() => () => void editor.commands.clearSearch(), [editor])

  const close = () => {
    onClose()
    editor.commands.focus()
  }

  return (
    <div className={styles.findBar} role="search" aria-label="Find and replace">
      <div className={styles.findRow}>
        <input
          autoFocus
          className={styles.findInput}
          value={query}
          placeholder="Find"
          aria-label="Find"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (e.shiftKey) editor.commands.findPrevious()
              else editor.commands.findNext()
            } else if (e.key === 'Escape') close()
          }}
        />
        <span className={styles.findCount} aria-live="polite">
          {query ? (found.count ? `${found.current + 1} of ${found.count}` : 'No matches') : ''}
        </span>
        <button
          type="button"
          className={styles.tool}
          aria-label="Previous match"
          disabled={!found.count}
          onClick={() => editor.commands.findPrevious()}
        >
          <ChevronUp size={15} />
        </button>
        <button
          type="button"
          className={styles.tool}
          aria-label="Next match"
          disabled={!found.count}
          onClick={() => editor.commands.findNext()}
        >
          <ChevronDown size={15} />
        </button>
        <label className={styles.findOption}>
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(e) => setCaseSensitive(e.target.checked)}
          />
          Match case
        </label>
        <label className={styles.findOption}>
          <input
            type="checkbox"
            checked={wholeWord}
            onChange={(e) => setWholeWord(e.target.checked)}
          />
          Whole words
        </label>
        <button type="button" className={styles.tool} aria-label="Close find" onClick={close}>
          <X size={15} />
        </button>
      </div>
      <div className={styles.findRow}>
        <input
          className={styles.findInput}
          value={replacement}
          placeholder="Replace with"
          aria-label="Replace with"
          onChange={(e) => setReplacement(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              editor.commands.replaceCurrent(replacement)
            } else if (e.key === 'Escape') close()
          }}
        />
        <button
          type="button"
          className={styles.findButton}
          disabled={!found.count}
          onClick={() => editor.commands.replaceCurrent(replacement)}
        >
          Replace
        </button>
        <button
          type="button"
          className={styles.findButton}
          disabled={!found.count}
          onClick={() => editor.commands.replaceAll(replacement)}
        >
          Replace all
        </button>
        {across && (
          <button
            type="button"
            className={styles.findButton}
            onClick={() => {
              across.open({ query, replacement, matchCase: caseSensitive, wholeWord })
              close()
            }}
          >
            {across.label}
          </button>
        )}
      </div>
    </div>
  )
}
