import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import { CAT_COLORS, type CatColor, type EntityType } from '../../core/model/types'
import { createTypeLike, trashEntityType, updateEntityType } from '../../core/ops'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { EntityIcon } from '../../ui/icons'
import styles from './TypeEditorDialog.module.css'

/** What a new type can work like — each brings its one purpose-built tool. */
const WORKS_LIKE = [
  { key: 'note', label: 'Note', hint: 'Bullets you type straight into' },
  { key: 'task', label: 'Task', hint: 'Tick-box list with due dates' },
  { key: 'character', label: 'Character', hint: 'Portrait, facts, relationships' },
  { key: 'location', label: 'Place', hint: 'Places inside places' },
  { key: 'lore', label: 'Lore', hint: 'Guided questions' },
  { key: 'source', label: 'Source', hint: 'Citation and quotes' },
  { key: 'project', label: 'Project', hint: 'Tasks with progress' },
] as const

/**
 * Rename, recolour, reorder or remove this space's entry types, and make your
 * own ("Recipe", "Spell") by choosing what it works like.
 */
export function TypeEditorDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const doc = useWorkspace((s) => s.doc)
  const { perform } = useActions()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [like, setLike] = useState<string>('note')
  if (!doc) return null

  const types = entityTypesInOrder(doc)
  const counts = new Map<string, number>()
  for (const e of liveEntities(doc)) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1)

  const edit = (t: EntityType, changes: Parameters<typeof updateEntityType>[2], key?: string) =>
    perform(
      'Edit type',
      (ctx, d) => updateEntityType(d!, t.id, changes, ctx),
      key ? { coalesceKey: `${key}:${t.id}` } : undefined,
    )

  function move(i: number, delta: -1 | 1) {
    const a = types[i]
    const b = types[i + delta]
    if (!a || !b) return
    perform('Reorder types', (ctx, d) => [
      ...updateEntityType(d!, a.id, { order: b.order }, ctx),
      ...updateEntityType(d!, b.id, { order: a.order }, ctx),
    ])
  }

  function create() {
    const n = name.trim()
    if (!n) return
    const color = CAT_COLORS[types.length % CAT_COLORS.length]!
    perform(`New type: ${n}`, (ctx, d) =>
      createTypeLike(d!, { name: n, pluralName: /s$/i.test(n) ? n : `${n}s`, color, like }, ctx),
    )
    setName('')
    setAdding(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Entry types"
      description="Rename or recolour types, change their order, or make your own."
      width="md"
      footer={
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      <ul className={styles.list}>
        {types.map((t, i) => {
          const count = counts.get(t.id) ?? 0
          return (
            <li
              key={t.id}
              className={styles.row}
              style={{ '--cat': `var(--color-cat-${t.color})` } as React.CSSProperties}
            >
              <span className={styles.icon}>
                <EntityIcon name={t.icon} size={16} />
              </span>
              <input
                className={styles.name}
                value={t.name}
                aria-label="Name"
                onChange={(e) => edit(t, { name: e.target.value }, 'name')}
              />
              <input
                className={styles.plural}
                value={t.pluralName}
                aria-label={`Plural of ${t.name}`}
                onChange={(e) => edit(t, { pluralName: e.target.value }, 'plural')}
              />
              <select
                className={styles.color}
                value={t.color}
                aria-label={`Colour of ${t.name}`}
                onChange={(e) => edit(t, { color: e.target.value as CatColor })}
              >
                {CAT_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <span className={styles.count}>{count}</span>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Move ${t.name} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Move ${t.name} down`}
                disabled={i === types.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Remove ${t.pluralName}`}
                title={count > 0 ? 'Move or delete its entries first' : `Remove ${t.pluralName}`}
                disabled={count > 0}
                onClick={() =>
                  perform(`Remove ${t.pluralName}`, (ctx, d) => trashEntityType(d!, t.id, ctx))
                }
              >
                <Trash2 size={14} />
              </button>
            </li>
          )
        })}
      </ul>

      {adding ? (
        <div className={styles.add}>
          <input
            className={styles.newName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), create())}
            placeholder="Name, e.g. Recipe or Spell"
            aria-label="New type name"
            autoFocus
          />
          <p className={styles.likeLabel}>Works like…</p>
          <div className={styles.likes} role="radiogroup" aria-label="Works like">
            {WORKS_LIKE.map((w) => (
              <button
                key={w.key}
                type="button"
                role="radio"
                aria-checked={like === w.key}
                className={styles.like}
                onClick={() => setLike(w.key)}
              >
                <span className={styles.likeName}>{w.label}</span>
                <span className={styles.likeHint}>{w.hint}</span>
              </button>
            ))}
          </div>
          <div className={styles.addActions}>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={create} disabled={!name.trim()}>
              Create type
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus size={15} aria-hidden="true" /> New type
        </Button>
      )}
    </Dialog>
  )
}
