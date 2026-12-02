import { FileText, Folder, GitFork, LayoutDashboard, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { purgeMap, restoreMap } from '../../core/maps'
import type { Entity, MindMap, WritingDoc } from '../../core/model/types'
import { purgeDocument, restoreDocumentTree } from '../../core/writing'
import { purgeEntity, restoreEntity } from '../../core/ops'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/Dialog'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { toast } from '../../ui/toast'
import styles from './TrashPage.module.css'

type Trashed =
  | { kind: 'entry'; item: Entity }
  | { kind: 'map'; item: MindMap }
  | { kind: 'document'; item: WritingDoc }

const countLabel = (n: number) => plural(n, 'item', 'items')

/** Entries and maps moved to the trash in this space: bring them back, or delete them for good. */
export function TrashPage() {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const [confirm, setConfirm] = useState<Trashed[] | null>(null)
  const trashed: Trashed[] = [
    ...Object.values(doc.entities)
      .filter((e) => e.deletedAt !== undefined)
      .map((item) => ({ kind: 'entry' as const, item })),
    ...Object.values(doc.maps)
      .filter((m) => m.deletedAt !== undefined)
      .map((item) => ({ kind: 'map' as const, item })),
    // Writing (D67): a trashed folder shows once; its contents come back with it.
    ...Object.values(doc.documents ?? {})
      .filter((d) => {
        if (d.deletedAt === undefined) return false
        const parent = d.parentId ? doc.documents[d.parentId] : undefined
        return !parent || parent.deletedAt !== d.deletedAt
      })
      .map((item) => ({ kind: 'document' as const, item })),
  ].sort((a, b) => b.item.deletedAt! - a.item.deletedAt!)

  function purge(items: Trashed[]) {
    perform(items.length === 1 ? 'Delete forever' : 'Empty trash', (_ctx, d) =>
      items.flatMap((t) =>
        t.kind === 'entry'
          ? d!.entities[t.item.id]
            ? purgeEntity(d!, t.item.id)
            : []
          : t.kind === 'document'
            ? d!.documents[t.item.id]
              ? purgeDocument(d!, t.item.id)
              : []
            : d!.maps[t.item.id]
              ? purgeMap(d!, t.item.id)
              : [],
      ),
    )
    toast(
      items.length === 1
        ? `Deleted “${items[0]!.item.title || 'Untitled'}” forever`
        : `Deleted ${countLabel(items.length)} forever`,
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
              : `${countLabel(trashed.length)} · restore anything, or delete it for good`}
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
          When you move an entry, a map or a piece of writing to the trash it waits here, so nothing
          is ever lost by accident.
        </p>
      ) : (
        <ul className={styles.list}>
          {trashed.map((t) => {
            const type = t.kind === 'entry' ? doc.entityTypes[t.item.typeId] : undefined
            const MapIcon =
              t.kind === 'map' && t.item.style === 'whiteboard' ? LayoutDashboard : GitFork
            return (
              <li key={t.item.id} className={styles.row}>
                {t.kind === 'entry' ? (
                  <EntityIcon
                    name={type?.icon ?? 'StickyNote'}
                    size={16}
                    style={{ color: `var(--color-cat-${type?.color ?? 'violet'})` }}
                  />
                ) : t.kind === 'document' ? (
                  t.item.role === 'folder' ? (
                    <Folder size={16} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
                  ) : (
                    <FileText
                      size={16}
                      style={{ color: 'var(--color-accent)' }}
                      aria-hidden="true"
                    />
                  )
                ) : (
                  <MapIcon size={16} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
                )}
                <span className={styles.name}>{t.item.title || 'Untitled'}</span>
                <span className={styles.rowMeta}>
                  {t.kind === 'entry'
                    ? type?.name
                    : t.kind === 'document'
                      ? t.item.role === 'folder'
                        ? 'Folder of writing'
                        : 'Document'
                      : 'Map'}{' '}
                  · deleted {timeAgo(t.item.deletedAt!)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    perform('Restore', (ctx, d) =>
                      t.kind === 'entry'
                        ? restoreEntity(d!, t.item.id, ctx)
                        : t.kind === 'document'
                          ? restoreDocumentTree(d!, t.item.id, ctx)
                          : restoreMap(d!, t.item.id, ctx),
                    )
                  }
                >
                  <RotateCcw size={14} aria-hidden="true" /> Restore
                </Button>
                <Button size="sm" variant="danger" onClick={() => setConfirm([t])}>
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
            ? `${countLabel(confirm.length)} will be deleted permanently, along with their links. Your daily snapshots still hold copies for a while.`
            : `“${confirm?.[0]?.item.title || 'Untitled'}” will be deleted permanently${confirm?.[0]?.kind === 'map' ? ', with its cards' : ', along with its links'}. Your daily snapshots still hold a copy for a while.`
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
