import { X } from 'lucide-react'
import { useState } from 'react'
import styles from './fields.module.css'

/** Chips + a text box. Enter or comma adds a tag; Backspace on empty removes the last. */
export function TagInput({
  tags,
  onChange,
  label,
  placeholder = 'Add a tag…',
}: {
  tags: string[]
  onChange: (tags: string[]) => void
  label: string
  placeholder?: string
}) {
  const [draft, setDraft] = useState('')

  function commit() {
    const parts = draft
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    if (parts.length > 0) onChange([...tags, ...parts])
    setDraft('')
  }

  return (
    <div className={styles.tags}>
      <ul className={styles.tagList} aria-label={label}>
        {tags.map((tag) => (
          <li key={tag} className={styles.tag} title={tag}>
            <span className={styles.tagText}>{tag}</span>
            <button
              type="button"
              className={styles.tagRemove}
              aria-label={`Remove ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
            >
              <X size={12} />
            </button>
          </li>
        ))}
      </ul>
      <input
        className={styles.tagDraft}
        value={draft}
        placeholder={tags.length === 0 ? placeholder : '+'}
        aria-label={`${label}: add`}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return // don't interrupt IME input (e.g. Japanese)
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
            onChange(tags.slice(0, -1))
          }
        }}
        onBlur={commit}
      />
    </div>
  )
}
