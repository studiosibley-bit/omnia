/**
 * Find and replace across a whole story, or the whole space (D111, writer
 * review P2-2). Results are listed by chapter, in reading order, with the words
 * around each one. Replacing keeps a version of every document it changes
 * first, and the whole replace is one undo step.
 */
import { useDeferredValue, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID } from '../../core/model/types'
import {
  findInWriting,
  firstMatches,
  matchCount,
  replaceInWriting,
  type FindOptions,
} from '../../core/replace'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import styles from './ReplaceAcross.module.css'

/** More than this many results aren't listed (they're still all replaced by Replace all). */
const SHOWN = 300

export interface ReplaceStart {
  query?: string
  replacement?: string
  matchCase?: boolean
  wholeWord?: boolean
}

export function ReplaceAcross({
  doc,
  storyId,
  start = {},
  onClose,
}: {
  doc: SpaceDoc
  /** Start with this story's writing; without one, the whole space. */
  storyId?: ID | null
  start?: ReplaceStart
  onClose: () => void
}) {
  const { perform, keepRevision, undo } = useActions()
  const navigate = useNavigate()
  const [query, setQuery] = useState(start.query ?? '')
  const [replacement, setReplacement] = useState(start.replacement ?? '')
  const [matchCase, setMatchCase] = useState(!!start.matchCase)
  const [wholeWord, setWholeWord] = useState(!!start.wholeWord)
  const [scope, setScope] = useState<'story' | 'space'>(storyId ? 'story' : 'space')
  const [busy, setBusy] = useState(false)
  const story = storyId ? doc.projects[storyId] : undefined

  const opts: FindOptions = {
    matchCase,
    wholeWord,
    storyId: scope === 'story' ? storyId : null,
  }
  const q = useDeferredValue(query)
  const groups = useMemo(
    () =>
      findInWriting(doc, q, { matchCase, wholeWord, storyId: scope === 'story' ? storyId : null }),
    [doc, q, matchCase, wholeWord, scope, storyId],
  )
  const total = matchCount(groups)
  const docCount = groups.reduce((n, g) => n + g.documents.length, 0)
  // The first SHOWN matches, still grouped.
  const listed = useMemo(() => firstMatches(groups, SHOWN), [groups])

  async function replace(only?: { id: string; documentId: ID }) {
    if (!query || busy) return
    setBusy(true)
    try {
      // An open editor saves what's typed in it first (it saves when it loses focus).
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      const ids = only
        ? [only.documentId]
        : groups.flatMap((g) => g.documents.map((d) => d.document.id))
      // A version of everything about to change, so any of it can be brought back.
      await Promise.all(
        ids.map((id) => keepRevision(id, { label: `Before replacing “${query.slice(0, 40)}”` })),
      )
      const changed = perform(`Replace “${query.slice(0, 30)}”`, (ctx, d) =>
        replaceInWriting(d!, query, replacement, opts, ctx, only ? new Set([only.id]) : undefined),
      )
      if (!changed || changed.length === 0) return
      const n = only ? 1 : total
      toast(
        `Replaced ${plural(n, 'match', 'matches')}${only ? '' : ` in ${plural(changed.length, 'document')}`}.`,
        { action: { label: 'Undo', run: () => undo() } },
      )
    } catch {
      toast('That replace didn’t work. Nothing was changed.', { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Find and replace"
      width="lg"
      footer={
        <>
          <span className={styles.total} aria-live="polite">
            {query
              ? total
                ? `${plural(total, 'match', 'matches')} in ${plural(docCount, 'document')}`
                : 'No matches'
              : ''}
          </span>
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
          <Button
            variant="primary"
            disabled={!total || busy}
            onClick={() => void replace()}
            title="A version of each document is kept first, and Undo puts everything back"
          >
            Replace all
          </Button>
        </>
      }
    >
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>Find</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Words to find"
          />
        </label>
        <label className={styles.field}>
          <span>Replace with</span>
          <input
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder="Leave empty to remove them"
          />
        </label>
        <div className={styles.options}>
          {story && (
            <Segmented
              label="Where to look"
              options={[
                { value: 'story', label: story.title || 'This story' },
                { value: 'space', label: 'Whole space' },
              ]}
              value={scope}
              onChange={setScope}
            />
          )}
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
            />
            Match case
          </label>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={wholeWord}
              onChange={(e) => setWholeWord(e.target.checked)}
            />
            Whole words
          </label>
        </div>
      </div>

      {query && total > 0 && (
        <div className={styles.results} aria-label="Matches">
          {listed.map((g, gi) => (
            <section key={`${g.label}-${gi}`} className={styles.group}>
              <h3 className={styles.groupLabel}>{g.label}</h3>
              {g.documents.map(({ document: d, title, matches }) => (
                <div key={d.id} className={styles.doc}>
                  <button
                    type="button"
                    className={styles.docTitle}
                    title="Open it in the Writing Studio"
                    onClick={() => {
                      onClose()
                      navigate(`/space/${doc.space.id}/write/${d.id}`)
                    }}
                  >
                    {title}
                  </button>
                  <ul className={styles.matches}>
                    {matches.map((m) => (
                      <li key={m.id} className={styles.match}>
                        <span className={styles.context}>
                          {m.before}
                          <mark>{m.text}</mark>
                          {m.after}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Replace “${m.text}” in ${title}`}
                          onClick={() => void replace(m)}
                        >
                          Replace
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
          {total > SHOWN && (
            <p className={styles.more}>
              And {plural(total - SHOWN, 'more match', 'more matches')}. Replace all changes every
              one.
            </p>
          )}
        </div>
      )}
    </Dialog>
  )
}
