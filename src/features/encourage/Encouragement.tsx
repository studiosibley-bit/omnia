/** A short encouragement (D59): one a day, "another" for the next one. */
import { Quote, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { encouragementFor, loadEncouragementPrefs, today } from '../../core/encouragement'
import styles from './Encouragement.module.css'

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function EncouragementCard({ compact = false }: { compact?: boolean }) {
  const [offset, setOffset] = useState(0)
  const [prefs] = useState(() => loadEncouragementPrefs(storage()))
  const e = encouragementFor(prefs, today(), offset)
  if (!e) return null
  return (
    <figure className={styles.card} data-compact={compact || undefined} aria-label="Encouragement">
      <Quote size={16} className={styles.mark} aria-hidden="true" />
      <blockquote className={styles.text}>
        {e.text}
        {e.source && <cite className={styles.source}> — {e.source}</cite>}
      </blockquote>
      {!compact && (
        <button
          type="button"
          className={styles.next}
          aria-label="Show another encouragement"
          title="Another one"
          onClick={() => setOffset((o) => o + 1)}
        >
          <RefreshCw size={13} />
        </button>
      )}
    </figure>
  )
}
