/** Settings → Encouragements (D59): which to show, and your own favourites. */
import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import {
  BUILT_IN,
  loadEncouragementPrefs,
  saveEncouragementPrefs,
  VERSES,
  type EncouragementPrefs,
} from '../../core/encouragement'
import { newId } from '../../core/ids'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/Panel'
import styles from './SettingsPage.module.css'

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function EncouragementSettings() {
  const [prefs, setPrefs] = useState(() => loadEncouragementPrefs(storage()))
  const [text, setText] = useState('')
  const [source, setSource] = useState('')
  const update = (next: EncouragementPrefs) => {
    setPrefs(next)
    saveEncouragementPrefs(storage(), next)
  }
  function add() {
    const t = text.trim()
    if (!t) return
    update({
      ...prefs,
      own: [
        ...prefs.own,
        { id: newId(), text: t, ...(source.trim() ? { source: source.trim() } : {}) },
      ],
    })
    setText('')
    setSource('')
  }

  return (
    <Panel title="Encouragements">
      <div className={styles.section}>
        <p className={styles.hint}>
          A short line to keep you going — a new one each day at the top of each story’s Overview.
          Add your own favourite quotes or verses below.
        </p>
        <div className={styles.checks}>
          <label>
            <input
              type="checkbox"
              checked={prefs.show}
              onChange={(e) => update({ ...prefs, show: e.target.checked })}
            />
            Show encouragements
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.builtIn}
              disabled={!prefs.show}
              onChange={(e) => update({ ...prefs, builtIn: e.target.checked })}
            />
            Include writing encouragements ({BUILT_IN.length})
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.verses}
              disabled={!prefs.show}
              onChange={(e) => update({ ...prefs, verses: e.target.checked })}
            />
            Include Bible verses ({VERSES.length}, King James Version)
          </label>
        </div>

        <div>
          <h3 className={styles.label}>Your own</h3>
          {prefs.own.length === 0 ? (
            <p className={styles.hint}>None yet — add a quote, a verse, or a note to yourself.</p>
          ) : (
            <ul className={styles.ownList}>
              {prefs.own.map((e) => (
                <li key={e.id}>
                  <span className={styles.ownText}>
                    “{e.text}”{e.source && <span className={styles.ownSource}> — {e.source}</span>}
                  </span>
                  <button
                    type="button"
                    className={styles.ownRemove}
                    aria-label="Remove this encouragement"
                    onClick={() =>
                      update({ ...prefs, own: prefs.own.filter((x) => x.id !== e.id) })
                    }
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.ownAdd}>
            <textarea
              className={styles.ownInput}
              value={text}
              rows={2}
              placeholder="The words that keep you going…"
              aria-label="Your encouragement"
              onChange={(e) => setText(e.target.value)}
            />
            <input
              className={styles.ownSourceInput}
              value={source}
              placeholder="Who said it, or the verse (optional)"
              aria-label="Who said it, or the verse"
              onChange={(e) => setSource(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <Button variant="secondary" onClick={add} disabled={!text.trim()}>
              <Plus size={14} aria-hidden="true" /> Add
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  )
}
