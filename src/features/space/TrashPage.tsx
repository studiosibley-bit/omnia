import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Entity } from '../../core/model/types'
import { purgeEntity, restoreEntity } from '../../core/ops'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/Dialog'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { toast } from '../../ui/toast'
import styles from './TrashPage.module.css'

/** Entries moved to the trash in this space: bring them back, or delete them for good. */
export function TrashPage() {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const [confirm, setConfirm] = useState<Entity[] | null>(null)
  const trashed = Object.values(doc.entities)
    .filter((e) => e.deletedAt !== undefined)
    .sort((a, b) => b.deletedAt! - a.deletedAt!)

  function purge(entries: Entity[]) {
    perform(entries.length === 1 ? 'Delete forever' : 'Empty trash', (_ctx, d) =>
      entries.flatMap((e) => (d!.entities[e.id] ? purgeEntity(d!, e.id) : [])),
    )
    toast(
      entries.length === 1
        ? `Deleted “${entries[0]!.title || 'Untitled'}” forever`
        : `Deleted ${plural(entries.length, 'entry', 'entries')} forever`,
    )
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Trash</h1>
          <p className={styles.meta}>
            {trashed.length === 0
              ? 'Nothing here.'
              : `${plural(trashed.length, 'entry', 'entries')} · restore anything, or delete it for good`}
          </p>
        </div>
        {trashed.length > 0 && (
          <Button variant="danger" onClick={() => setConfirm(trashed)}>
            <Trash2 size={15} aria-hidden="true" /> Empty trash
          </Button>
        )}
      </header>

      {trashed.length === 0 ? (
        <p className={styles.empty}>
          When you move an entry to the trash it waits here, so nothing is ever lost by accident.
        </p>
      ) : (
        <ul className={styles.list}>
          {trashed.map((e) => {
            const t = doc.entityTypes[e.typeId]
            return (
              <li key={e.id} className={styles.row}>
                <EntityIcon
                  name={t?.icon ?? 'StickyNote'}
                  size={16}
                  style={{ color: `var(--color-cat-${t?.color ?? 'violet'})` }}
                />
                <span className={styles.name}>{e.title || 'Untitled'}</span>
                <span className={styles.rowMeta}>
                  {t?.name} · deleted {timeAgo(e.deletedAt!)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => perform('Restore', (ctx, d) => restoreEntity(d!, e.id, ctx))}
                >
                  <RotateCcw size={14} aria-hidden="true" /> Restore
                </Button>
                <Button size="sm" variant="danger" onClick={() => setConfirm([e])}>
                  Delete forever
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm && confirm.length > 1 ? 'Empty the trash?' : 'Delete forever?'}
        description={
          confirm && confirm.length > 1
            ? `${plural(confirm.length, 'entry', 'entries')} will be deleted permanently, along with their links. Your daily snapshots still hold copies for a while.`
            : `“${confirm?.[0]?.title || 'Untitled'}” will be deleted permanently, along with its links. Your daily snapshots still hold a copy for a while.`
        }
        confirmLabel={confirm && confirm.length > 1 ? 'Empty trash' : 'Delete forever'}
        danger
        onConfirm={() => {
          if (confirm) purge(confirm)
          setConfirm(null)
        }}
      />
    </div>
  )
}
