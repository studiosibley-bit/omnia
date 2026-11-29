import {
  Download,
  Ellipsis,
  FolderOpen,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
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
import { pickFile, saveFile, today } from '../../ui/download'
import { backupDue, ImportError, safeName } from '../../core/exchange'
import { buildSampleWorld } from '../../core/sample'
import { NewSpaceDialog } from './NewSpaceDialog'
import styles from './LibraryPage.module.css'

export function LibraryPage() {
  const spaces = useWorkspaceShallow(liveSpaces)
  const trashed = useWorkspaceShallow(trashedSpaces)
  const { closeSpace, importSpaceFile, backupAll, getSetting, setSetting, perform } = useActions()
  const navigate = useNavigate()

  // Backup reminder: a week of changes without a backup (D26).
  const [reminder, setReminder] = useState<number | 'never' | null>(null)
  useEffect(() => {
    let alive = true
    void Promise.all([
      getSetting<number>('lastBackupAt'),
      getSetting<number>('lastEditAt'),
      getSetting<number>('backupSnoozedUntil'),
    ]).then(([lastBackupAt, lastEditAt, snoozedUntil]) => {
      if (!alive) return
      const now = Date.now()
      if (!backupDue({ lastBackupAt, lastEditAt, snoozedUntil, now })) return setReminder(null)
      setReminder(lastBackupAt ? Math.floor((now - lastBackupAt) / 86_400_000) : 'never')
    })
    return () => {
      alive = false
    }
  }, [getSetting])

  async function backUpNow() {
    const bytes = await backupAll()
    saveFile(bytes, `Story Studio backup ${today()}.zip`)
    setReminder(null)
    toast('Backed up. Keep that file somewhere safe — you can import it any time.')
  }

  async function snooze() {
    await setSetting('backupSnoozedUntil', Date.now() + 3 * 86_400_000)
    setReminder(null)
  }

  function openSample() {
    const r = perform('Create sample world', (ctx) => buildSampleWorld(ctx))
    if (r) {
      toast('Here’s a sample world to explore. Change anything, or delete it when you’re ready.')
      navigate(`/space/${r.space.id}`)
    }
  }

  async function importNow() {
    const file = await pickFile('.storyworld,.zip')
    if (!file) return
    try {
      const added = await importSpaceFile(file.bytes)
      if (added.length === 1) {
        toast(`Imported “${added[0]!.title}”`)
        navigate(`/space/${added[0]!.id}`)
      } else {
        toast(`Imported ${plural(added.length, 'space')}`)
      }
    } catch (err) {
      toast(err instanceof ImportError ? err.message : 'That file couldn’t be imported.', {
        tone: 'error',
      })
    }
  }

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
        <Welcome onCreate={setCreating} onSample={openSample} onRestore={importNow} />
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
            <div className={styles.headerActions}>
              <Button variant="ghost" onClick={importNow}>
                <Upload size={15} aria-hidden="true" /> Import
              </Button>
              <Button variant="secondary" onClick={backUpNow}>
                <ShieldCheck size={15} aria-hidden="true" /> Back up
              </Button>
              <Button variant="primary" onClick={() => setCreating('story')}>
                <Plus size={16} aria-hidden="true" /> New space
              </Button>
            </div>
          </header>

          {reminder && (
            <div className={styles.reminder} role="status">
              <ShieldCheck size={18} aria-hidden="true" />
              <p>
                {reminder === 'never'
                  ? 'You haven’t backed up yet.'
                  : `It’s been ${reminder} days since your last backup.`}{' '}
                A backup is one file with everything in it — keep it on a USB stick or cloud drive.
              </p>
              <Button size="sm" variant="primary" onClick={backUpNow}>
                Back up now
              </Button>
              <Button size="sm" variant="ghost" onClick={snooze}>
                Later
              </Button>
            </div>
          )}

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

function Welcome({
  onCreate,
  onSample,
  onRestore,
}: {
  onCreate: (kind: SpaceKind) => void
  onSample: () => void
  onRestore: () => void
}) {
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
      <div className={styles.welcomeMore}>
        <Button variant="secondary" onClick={onSample}>
          <Sparkles size={15} aria-hidden="true" /> Explore a sample world
        </Button>
        <Button variant="ghost" onClick={onRestore}>
          <Upload size={15} aria-hidden="true" /> Restore from a backup
        </Button>
      </div>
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

  async function exportNow() {
    const bytes = await store.getState().exportSpaceFile(space.id)
    saveFile(bytes, `${safeName(space.title)}.storyworld`)
  }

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
            { label: 'Export…', icon: Download, onSelect: () => void exportNow() },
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
