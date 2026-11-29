import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { fieldByKey } from '../../core/fields'
import { newId } from '../../core/ids'
import type { Entity, FieldKey, Outline, OutlineNode } from '../../core/model/types'
import { isOutline } from '../../core/outline'
import { setFieldByKey } from '../../core/ops'
import { useActions } from '../../state/react'
import { timeAgo } from '../../ui/format'
import { MentionTextarea } from '../mentions/MentionTextarea'
import styles from './ItemList.module.css'

type Variant = 'log' | 'check' | 'quote'

/**
 * A simple list kept in one of an entry's fields: a Person's conversation log,
 * their "ask next time" checklist, or a Source's quotes. Type and press Enter
 * to add; everything is editable in place, mentions included.
 */
export function ItemList({
  entity,
  fieldKey,
  label,
  variant,
  placeholder,
  empty,
}: {
  entity: Entity
  fieldKey: FieldKey
  /** Name of the field if it has to be created. */
  label: string
  variant: Variant
  placeholder: string
  empty?: string
}) {
  const { perform } = useActions()
  const [draft, setDraft] = useState('')
  const [showDone, setShowDone] = useState(false)
  const field = fieldByKey(entity, fieldKey)
  const nodes = field && isOutline(field.value) ? field.value.nodes : []

  const save = (next: OutlineNode[], what: string, coalesceKey?: string) =>
    perform(
      what,
      (ctx, d) =>
        setFieldByKey(
          d!,
          entity.id,
          { key: fieldKey, label, kind: 'outline' },
          { nodes: next } satisfies Outline,
          ctx,
        ),
      coalesceKey ? { coalesceKey } : undefined,
    )

  function add() {
    const text = draft.trim()
    if (!text) return
    const node: OutlineNode = { id: newId(), text, children: [], at: Date.now() }
    save(variant === 'log' ? [node, ...nodes] : [...nodes, node], `Add to ${label}`)
    setDraft('')
  }

  const update = (id: string, change: Partial<OutlineNode>, coalesce = false) =>
    save(
      nodes.map((n) => (n.id === id ? { ...n, ...change } : n)),
      `Edit ${label}`,
      coalesce ? `item:${id}` : undefined,
    )
  const remove = (id: string) =>
    save(
      nodes.filter((n) => n.id !== id),
      `Remove from ${label}`,
    )

  const open = variant === 'check' ? nodes.filter((n) => !n.done) : nodes
  const done = variant === 'check' ? nodes.filter((n) => n.done) : []

  const item = (n: OutlineNode) => (
    <li key={n.id} className={styles.item} data-variant={variant} data-done={n.done || undefined}>
      {variant === 'check' && (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!n.done}
          aria-label={n.done ? 'Mark not done' : 'Mark done'}
          className={styles.tick}
          onClick={() => update(n.id, { done: !n.done })}
        >
          {n.done && <Check size={12} strokeWidth={3} aria-hidden="true" />}
        </button>
      )}
      <div className={styles.body}>
        {variant === 'log' && n.at && (
          <time className={styles.when} dateTime={new Date(n.at).toISOString()}>
            {new Date(n.at).toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year:
                new Date(n.at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
            })}{' '}
            · {timeAgo(n.at)}
          </time>
        )}
        <MentionTextarea
          className={styles.text}
          value={n.text}
          aria-label={variant === 'quote' ? 'Quote' : label}
          onChange={(text) => update(n.id, { text }, true)}
        />
        {variant === 'quote' && (
          <input
            className={styles.cite}
            value={n.cite ?? ''}
            placeholder="Page or where — e.g. p. 42"
            aria-label="Where in the source"
            onChange={(e) => update(n.id, { cite: e.target.value }, true)}
          />
        )}
      </div>
      <button
        type="button"
        className={styles.remove}
        aria-label={`Remove ${n.text.slice(0, 30) || 'item'}`}
        onClick={() => remove(n.id)}
      >
        <Trash2 size={14} />
      </button>
    </li>
  )

  return (
    <div className={styles.list}>
      <div className={styles.add}>
        <Plus size={15} aria-hidden="true" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              add()
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
        />
      </div>
      {nodes.length === 0 && empty && <p className={styles.empty}>{empty}</p>}
      <ul className={styles.items}>{open.map(item)}</ul>
      {done.length > 0 && (
        <>
          <button type="button" className={styles.showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} done ({done.length})
          </button>
          {showDone && <ul className={styles.items}>{done.map(item)}</ul>}
        </>
      )}
    </div>
  )
}
