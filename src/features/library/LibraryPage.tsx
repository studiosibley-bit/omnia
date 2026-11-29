import { Ellipsis, FolderOpen, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Space, SpaceKind } from '../../core/model/types'
import { restoreSpace, trashSpace, updateSpace } from '../../core/ops'
import { SPACE_KIND_INFO } from '../../core/presets'
import { useActions, useWorkspaceShallow, useWorkspaceStore } from '../../state/react'
import { liveSpaces, trashedSpaces } from '../../state/workspace'
import { Button } from '../../ui/Button'
import { ConfirmDialog, Dialog } from '../../ui/Dialog'
import { plural, timeAgo } from '../../ui/format'
import { SPACE_KIND_ICONS } from '../../ui/icons'
import { StoredImage, TintedCover } from '../../ui/ImageSlot'
import { Menu } from '../../ui/Menu'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { NewSpaceDialog } from './NewSpaceDialog'
import styles from './LibraryPage.module.css'

export function LibraryPage() {
  const spaces = useWorkspaceShallow(liveSpaces)
  const trashed = useWorkspaceShallow(trashedSpaces)
  const { closeSpace } = useActions()

  const [creating, setCreating] = useState<SpaceKind | null>(null)
  const [renaming, setRenaming] = useState<Space | null>(null)
  const [purging, setPurging] = useState<Space | null>(null)

  // Leaving a space: save it and release it from memory.
  useEffect(() => {
    void closeSpace()
  }, [closeSpace])

  const visible = spaces

  return (
    <div className={styles.page}>
      {spaces.length === 0 && trashed.length === 0 ? (
        <Welcome onCreate={setCreating} />
      ) : (
        <>
          <header className={styles.header}>
            <div>
              <p className={styles.eyebrow}>Your library</p>
              <h1 className={styles.title}>Spaces</h1>
              <p className={styles.subtitle}>
                {plural(spaces.length, 'space')} · everything stays on this computer
              </p>
            </div>
            <Button variant="primary" onClick={() => setCreating('story')}>
              <Plus size={16} aria-hidden="true" /> New space
            </Button>
          </header>

          {visible.length > 0 ? (
            <ul className={styles.grid}>
              {visible.map((space) => (
                <li key={space.id}>
                  <SpaceCard space={space} onRename={() => setRenaming(space)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No spaces yet — create one to begin.</p>
          )}

          {trashed.length > 0 && <Trash spaces={trashed} onPurge={setPurging} />}
        </>
      )}

      <NewSpaceDialog
        open={creating !== null}
        initialKind={creating ?? 'story'}
        onOpenChange={(o) => !o && setCreating(null)}
      />
      <RenameDialog space={renaming} onClose={() => setRenaming(null)} />
      <PurgeDialog space={purging} onClose={() => setPurging(null)} />
    </div>
  )
}

/* ---------- First run ---------- */

function Welcome({ onCreate }: { onCreate: (kind: SpaceKind) => void }) {
  const kinds: SpaceKind[] = ['story', 'planning', 'research']
  return (
    <section className={styles.welcome} aria-labelledby="welcome-title">
      <p className={styles.eyebrow}>Welcome</p>
      <h1 id="welcome-title" className={styles.welcomeTitle}>
        Where would you like to begin?
      </h1>
      <p className={styles.welcomeLead}>
        Story Studio keeps everything you imagine — people, places, plans, ideas — connected in one
        place. Your work is stored only on this computer.
      </p>
      <ul className={styles.starters}>
        {kinds.map((k) => {
          const info = SPACE_KIND_INFO[k]
          const Icon = SPACE_KIND_ICONS[k]
          return (
            <li key={k}>
              <button
                type="button"
                className={styles.starter}
                style={{ '--cat': `var(--color-cat-${info.color})` } as CSSProperties}
                onClick={() => onCreate(k)}
              >
                <span className={styles.starterIcon}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span className={styles.starterLabel}>{info.label}</span>
                <span className={styles.starterDesc}>{info.description}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ---------- Space card ---------- */

function SpaceCard({ space, onRename }: { space: Space; onRename: () => void }) {
  const store = useWorkspaceStore()
  const { perform } = store.getState()
  const navigate = useNavigate()
  const info = SPACE_KIND_INFO[space.kind]
  const Icon = SPACE_KIND_ICONS[space.kind]

  function moveToTrash() {
    perform('Delete space', (ctx) => trashSpace(space, ctx))
    toast(`Moved “${space.title}” to the trash`, {
      action: {
        label: 'Undo',
        run: () =>
          perform('Restore space', (ctx) => {
            const current = store.getState().spaces.find((s) => s.id === space.id)
            return current ? restoreSpace(current, ctx) : []
          }),
      },
    })
  }

  return (
    <article
      className={styles.card}
      style={{ '--cat': `var(--color-cat-${space.color})` } as CSSProperties}
    >
      <Link to={`/space/${space.id}`} className={styles.cardLink}>
        <div className={styles.cover}>
          <StoredImage
            id={space.coverImageId}
            alt=""
            className={styles.coverImage}
            fallback={
              <TintedCover color={space.color}>
                <Icon size={32} strokeWidth={1.25} />
              </TintedCover>
            }
          />
        </div>
        <div className={styles.cardBody}>
          <h2 className={styles.cardTitle}>{space.title}</h2>
          <p className={styles.cardMeta}>
            <span className={styles.dot} aria-hidden="true" />
            {info.label}
            <span aria-hidden="true">·</span>
            <span>Edited {timeAgo(space.updatedAt)}</span>
          </p>
        </div>
      </Link>
      <div className={styles.cardMenu}>
        <Menu
          trigger={
            <Button variant="ghost" size="sm" iconOnly aria-label={`Options for ${space.title}`}>
              <Ellipsis size={16} />
            </Button>
          }
          items={[
            { label: 'Open', icon: FolderOpen, onSelect: () => navigate(`/space/${space.id}`) },
            { label: 'Rename', icon: Pencil, onSelect: onRename, opensDialog: true },
            { label: 'Move to trash', icon: Trash2, onSelect: moveToTrash, danger: true },
          ]}
        />
      </div>
    </article>
  )
}

/* ---------- Trash ---------- */

function Trash({ spaces, onPurge }: { spaces: Space[]; onPurge: (s: Space) => void }) {
  const { perform } = useActions()
  return (
    <section className={styles.trash} aria-labelledby="trash-title">
      <h2 id="trash-title" className={styles.trashTitle}>
        <Trash2 size={15} aria-hidden="true" /> Trash
      </h2>
      <ul className={styles.trashList}>
        {spaces.map((space) => (
          <li key={space.id} className={styles.trashRow}>
            <span className={styles.trashName}>{space.title}</span>
            <span className={styles.trashMeta}>Deleted {timeAgo(space.deletedAt!)}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => perform('Restore space', (ctx) => restoreSpace(space, ctx))}
            >
              <RotateCcw size={14} aria-hidden="true" /> Restore
            </Button>
            <Button size="sm" variant="danger" onClick={() => onPurge(space)}>
              Delete forever
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------- Dialogs ---------- */

function RenameDialog({ space, onClose }: { space: Space | null; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const { perform } = useActions()
  useEffect(() => {
    if (space) setTitle(space.title)
  }, [space])

  return (
    <Dialog
      open={space !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Rename space"
      onSubmit={() => {
        if (space) perform('Rename space', (ctx) => updateSpace(space, { title }, ctx))
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Rename
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        maxLength={120}
      />
    </Dialog>
  )
}

function PurgeDialog({ space, onClose }: { space: Space | null; onClose: () => void }) {
  const { purgeSpace } = useActions()
  return (
    <ConfirmDialog
      open={space !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Delete forever?"
      description={
        <>
          “{space?.title}” and everything in it will be permanently deleted from this computer. This
          can’t be undone. If you might want it later, export a backup first.
        </>
      }
      confirmLabel="Delete forever"
      danger
      onConfirm={() => {
        if (space) {
          void purgeSpace(space.id).then(() => toast(`Deleted “${space.title}” permanently`))
        }
        onClose()
      }}
    />
  )
}
