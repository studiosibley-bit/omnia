import {
  ArrowLeft,
  Check,
  CloudAlert,
  LayoutDashboard,
  LoaderCircle,
  Moon,
  Palette,
  Keyboard,
  BookOpen,
  Download,
  Ellipsis,
  GitFork,
  Pencil,
  History,
  Shapes,
  Trash2,
  PenLine,
  Plus,
  Redo2,
  Search,
  Sun,
  Undo2,
  ShieldCheck,
  Settings,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { useActions, useWorkspace, useWorkspaceStore } from '../state/react'
import { CommandPalette, usePalette } from '../features/palette/CommandPalette'
import { useCreateEntry } from '../features/entries/useCreateEntry'
import { Button } from '../ui/Button'
import { EntityIcon, SPACE_KIND_ICONS } from '../ui/icons'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../core/doc'
import { toast, Toaster } from '../ui/toast'
import { Menu } from '../ui/Menu'
import { plural } from '../ui/format'
import { ShortcutsDialog, useShortcutsHelp } from '../ui/ShortcutsDialog'
import { saveFile, today } from '../ui/download'
import { backupDue, safeName } from '../core/exchange'
import { trashItems } from '../core/trash'
import { undoSubject } from '../core/undoSubject'
import { createProject } from '../core/ops'
import { liveMaps, storyOfMap } from '../core/maps'
import { mapFamilies } from '../core/atlas'
import { NewMapDialog } from '../features/maps/NewMapDialog'
import type { Space } from '../core/model/types'
import { SnapshotsDialog } from '../features/space/SnapshotsDialog'
import { TypeEditorDialog } from '../features/space/TypeEditorDialog'
import { RenameSpaceDialog } from '../features/space/RenameSpaceDialog'
import {
  applyThemePreference,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
} from './theme'
import { SprintButton } from '../features/sprint/Sprint'
import { IdeaCapture } from '../features/capture/IdeaCapture'
import { THEME_EVENT } from '../features/settings/SettingsPage'
import styles from './AppShell.module.css'
import { storiesOf } from '../core/projectLinks'
import { pageTitle } from './pageTitle'
import { findUpdate } from '../ui/updates'
import { useAutoBackup } from '../state/autoBackup'
import { browserStorage, loadSidebarHidden, saveSidebarHidden } from './preferences'

export function AppShell() {
  const spaceMatch = useMatch('/space/:spaceId/*')
  const doc = useWorkspace((s) => s.doc)
  const inSpace = spaceMatch && doc && doc.space.id === spaceMatch.params.spaceId
  const onMap = useMatch('/space/:spaceId/map/:mapId')
  const onWriting = useMatch('/space/:spaceId/write/:docId')
  useUndoShortcuts()
  useAutoBackup()
  useErrorToasts()
  usePaletteShortcut()
  useUpdateOffer()
  const arrived = usePageTitle()
  const sidebar = useSidebarToggle()

  return (
    <div className={styles.shell} data-sidebar={sidebar.hidden ? 'hidden' : undefined}>
      {/* Past the sidebar and top bar in one key press (K1, D95). */}
      <a
        href="#main"
        className={styles.skip}
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <aside className={styles.sidebar} aria-label="Main navigation">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            {/* Omnia's mark (D98): an O for "everything", with a star of an idea. */}
            <svg width="16" height="16" viewBox="0 0 16 16">
              <circle
                cx="7.5"
                cy="8.5"
                r="4.6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <path d="M12 1.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#ffd36b" />
            </svg>
          </span>
          Omnia
        </div>

        <nav className={styles.nav}>
          {inSpace ? (
            <>
              <NavLink to="/" className={styles.backLink}>
                <ArrowLeft size={15} aria-hidden="true" /> All spaces
              </NavLink>
              <SpaceHeading space={doc.space} />
              <SpaceNav doc={doc} />
            </>
          ) : (
            <ul className={styles.navList}>
              <li>
                <NavLink to="/" end className={styles.navItem}>
                  <LayoutDashboard size={17} strokeWidth={1.75} aria-hidden="true" />
                  Spaces
                </NavLink>
              </li>
            </ul>
          )}
        </nav>

        <nav className={styles.navFooter} aria-label="App">
          <ul className={styles.navList}>
            <li>
              <NavLink to="/settings" className={styles.navItem}>
                <Settings size={17} strokeWidth={1.75} aria-hidden="true" />
                Settings
              </NavLink>
            </li>
            {import.meta.env.DEV && (
              <li>
                <NavLink to="/design" className={styles.navItem}>
                  <Palette size={17} strokeWidth={1.75} aria-hidden="true" />
                  Design system
                </NavLink>
              </li>
            )}
          </ul>
        </nav>
      </aside>

      <div className={styles.content}>
        <header className={styles.topbar}>
          <SidebarButton {...sidebar} />
          <SearchButton />
          <div className={styles.topActions}>
            <IdeaCapture />
            <SprintButton />
            <BackupNudge />
            <SaveIndicator />
            <UndoRedo />
            <HelpButton />
            <ThemeToggle />
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className={styles.main}
          data-bleed={onMap || onWriting ? true : undefined}
        >
          <Outlet />
        </main>
        <p className="visually-hidden" role="status" aria-live="polite">
          {arrived}
        </p>
      </div>
      <Toaster />
      <CommandPalette />
      <ShortcutsDialog />
    </div>
  )
}

/**
 * Keeps the window's title on the page you're on (K2, D95), and returns the
 * title as of the last move to a new page, for screen readers to announce.
 * Renaming the page you're on changes the window title but isn't re-announced.
 */
function usePageTitle(): string {
  const { pathname } = useLocation()
  const doc = useWorkspace((s) => s.doc)
  const title = pageTitle(pathname, doc)
  const [seen, setSeen] = useState({ pathname, title })
  if (seen.pathname !== pathname || (seen.title === 'Omnia' && title !== seen.title)) {
    setSeen({ pathname, title })
  }
  useEffect(() => {
    document.title = title
  }, [title])
  return seen.title === 'Omnia' ? '' : seen.title
}

/**
 * In the desktop app, look for a new version once a launch (D100) and offer it.
 * Quiet when offline or already up to date; Settings can check again.
 */
function useUpdateOffer() {
  useEffect(() => {
    let live = true
    const wait = setTimeout(() => {
      findUpdate()
        .then((u) => {
          if (!live || !u) return
          toast(`A new version of Omnia (${u.version}) is ready.`, {
            action: {
              label: 'Update and restart',
              run: () =>
                void u
                  .install()
                  .catch(() =>
                    toast('Couldn’t update just now. Try again from Settings.', { tone: 'error' }),
                  ),
            },
          })
        })
        .catch(() => undefined)
    }, 4000)
    return () => {
      live = false
      clearTimeout(wait)
    }
  }, [])
}

function SpaceNav({ doc }: { doc: SpaceDoc }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of liveEntities(doc)) map.set(e.typeId, (map.get(e.typeId) ?? 0) + 1)
    return map
  }, [doc])
  const base = `/space/${doc.space.id}`
  // Counted as the Trash lists them: a story's writing goes under the story (D83).
  const trashed = trashItems(doc, () => '').length
  const writingCount = Object.values(doc.documents ?? {}).filter(
    (d) => d.deletedAt === undefined && d.role === 'document' && !d.archived && !d.template,
  ).length
  return (
    <ul className={styles.navList}>
      <li>
        <NavLink to={base} end className={styles.navItem}>
          <LayoutDashboard size={17} strokeWidth={1.75} aria-hidden="true" />
          Overview
        </NavLink>
      </li>
      <li>
        <NavLink to={`${base}/write`} className={styles.navItem}>
          <PenLine size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className={styles.navLabel}>Writing</span>
          {writingCount > 0 && <span className={styles.navCount}>{writingCount}</span>}
        </NavLink>
      </li>
      {doc.space.kind === 'story' && <StoriesNav doc={doc} />}
      <MapsNav doc={doc} />
      <li className={styles.navGroupLabel} aria-hidden="true">
        Entries
      </li>
      {entityTypesInOrder(doc).map((type) => (
        <li key={type.id}>
          <TypeNavLink
            spaceId={doc.space.id}
            typeId={type.id}
            typeName={type.name}
            icon={type.icon}
            color={type.color}
            label={type.pluralName}
            count={counts.get(type.id) ?? 0}
          />
        </li>
      ))}
      <li>
        <NavLink to={`${base}/trash`} className={`${styles.navItem} ${styles.trashLink}`}>
          <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className={styles.navLabel}>Trash</span>
          {trashed > 0 && <span className={styles.navCount}>{trashed}</span>}
        </NavLink>
      </li>
    </ul>
  )
}

/**
 * Maps in this space (any kind of space). Inner maps (maps opened from an
 * object on another map) sit under their map, shown while you're in that
 * family, so a world of towns and buildings doesn't make a long list (M6).
 */
function MapsNav({ doc }: { doc: SpaceDoc }) {
  const [creating, setCreating] = useState(false)
  const maps = liveMaps(doc)
  const { roots, children, parent } = mapFamilies(doc, maps)
  const base = `/space/${doc.space.id}`
  const here = useMatch('/space/:spaceId/map/:mapId')?.params.mapId
  // New map from the sidebar, on a story's page or one of its maps: for that story (D90).
  const onStory = useMatch('/space/:spaceId/story/:storyId/*')?.params.storyId
  const hereStory = onStory ?? (here ? doc.maps[here]?.storyId : undefined) ?? null
  // The current map and the maps above it show their inner maps.
  const open = new Set<string>()
  for (let at = here; at && !open.has(at); at = parent.get(at)) open.add(at)
  // With two or more stories that have maps, each story's maps sit under its name (M3, D90).
  const byStory = new Map<string, typeof maps>()
  for (const m of roots) {
    const key = storyOfMap(doc, m)?.id ?? ''
    byStory.set(key, [...(byStory.get(key) ?? []), m])
  }
  const groups = [
    ...storiesOf(doc)
      .filter((s) => byStory.has(s.id))
      .map((s) => [s, byStory.get(s.id)!] as const),
    ...(byStory.has('') ? [[undefined, byStory.get('')!] as const] : []),
  ]
  const row = (m: (typeof maps)[number], depth: number): ReactNode => {
    const inner = children.get(m.id) ?? []
    return (
      <li key={m.id}>
        <NavLink
          to={`${base}/map/${m.id}`}
          className={styles.navItem}
          style={depth ? ({ '--depth': depth } as CSSProperties) : undefined}
          data-inner={depth ? '' : undefined}
        >
          {m.style === 'branches' ? (
            <GitFork size={17} strokeWidth={1.75} aria-hidden="true" />
          ) : m.style === 'atlas' ? (
            <MapIcon size={17} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <LayoutDashboard size={17} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className={styles.navLabel} title={m.title}>
            {m.title || 'Untitled map'}
          </span>
          {inner.length > 0 && !open.has(m.id) && (
            <span className={styles.navCount} title={plural(inner.length, 'map') + ' inside'}>
              {inner.length}
            </span>
          )}
        </NavLink>
        {inner.length > 0 && open.has(m.id) && (
          <ul className={styles.navNested} aria-label={`Maps inside ${m.title || 'Untitled map'}`}>
            {inner.map((c) => row(c, depth + 1))}
          </ul>
        )}
      </li>
    )
  }
  return (
    <>
      <li className={styles.navGroupLabel}>
        <span aria-hidden="true">Maps</span>
        <button
          type="button"
          className={styles.groupAdd}
          aria-label="New map"
          onClick={() => setCreating(true)}
        >
          <Plus size={13} />
        </button>
        <NewMapDialog
          open={creating}
          onOpenChange={setCreating}
          spaceId={doc.space.id}
          storyId={hereStory && doc.projects[hereStory] ? hereStory : null}
        />
      </li>
      {groups.length < 2
        ? roots.map((m) => row(m, 0))
        : groups.map(([story, list]) => (
            <li key={story?.id ?? 'none'}>
              <span className={styles.navSubLabel} title={story ? story.title : undefined}>
                {story ? story.title || 'Untitled story' : 'Not in a story'}
              </span>
              <ul
                className={styles.navGroup}
                aria-label={story ? `Maps for ${story.title || 'Untitled story'}` : 'Other maps'}
              >
                {list.map((m) => row(m, 0))}
              </ul>
            </li>
          ))}
    </>
  )
}

/** A story world's stories (books, films…), each with its own page. */
function StoriesNav({ doc }: { doc: SpaceDoc }) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const stories = storiesOf(doc)
  const base = `/space/${doc.space.id}`
  function add() {
    const r = perform('New story', (ctx, d) =>
      createProject(d!, { title: 'Untitled story', kind: 'novel' }, ctx),
    )
    if (r) navigate(`${base}/story/${r.project.id}`)
  }
  return (
    <>
      <li className={styles.navGroupLabel}>
        <span aria-hidden="true">Stories</span>
        <button type="button" className={styles.groupAdd} aria-label="New story" onClick={add}>
          <Plus size={13} />
        </button>
      </li>
      {stories.map((p) => (
        <li key={p.id}>
          <NavLink to={`${base}/story/${p.id}`} className={styles.navItem}>
            <BookOpen size={17} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.navLabel} title={p.title}>
              {p.title || 'Untitled story'}
            </span>
          </NavLink>
        </li>
      ))}
    </>
  )
}

/** Highlighted on the type's list page and on any entry of that type. */
function TypeNavLink({
  spaceId,
  typeId,
  typeName,
  icon,
  color,
  label,
  count,
}: {
  spaceId: string
  typeId: string
  typeName: string
  icon: string
  color: string
  label: string
  count: number
}) {
  const entryMatch = useMatch('/space/:spaceId/entry/:entryId')
  const entryType = useWorkspace((s) =>
    entryMatch ? s.doc?.entities[entryMatch.params.entryId ?? '']?.typeId : undefined,
  )
  const createEntry = useCreateEntry()
  return (
    <div
      className={styles.typeRow}
      style={{ '--cat': `var(--color-cat-${color})` } as CSSProperties}
    >
      <NavLink
        to={`/space/${spaceId}/type/${typeId}`}
        className={styles.navItem}
        data-active={entryType === typeId || undefined}
      >
        <EntityIcon name={icon} size={17} strokeWidth={1.75} className={styles.typeIcon} />
        <span className={styles.navLabel} title={typeof label === 'string' ? label : undefined}>
          {label}
        </span>
        {count > 0 && <span className={styles.navCount}>{count}</span>}
      </NavLink>
      <button
        type="button"
        className={styles.quickAdd}
        aria-label={`New ${typeName.toLowerCase()}`}
        title={`New ${typeName.toLowerCase()}`}
        onClick={() => createEntry(spaceId, typeId, typeName)}
      >
        <Plus size={14} />
      </button>
    </div>
  )
}

function SpaceHeading({ space }: { space: Space }) {
  const Icon = SPACE_KIND_ICONS[space.kind]
  const navigate = useNavigate()
  const { exportSpaceFile, backupAll } = useActions()
  const [snapshots, setSnapshots] = useState(false)
  const [types, setTypes] = useState(false)
  const [renaming, setRenaming] = useState(false)

  async function backUpAll() {
    if (!(await saveFile(await backupAll(), `Omnia backup ${today()}.zip`))) return
    toast('Backed up every space. Keep that file somewhere safe — you can import it any time.')
  }

  async function exportNow() {
    const bytes = await exportSpaceFile(space.id)
    if (!(await saveFile(bytes, `${safeName(space.title)}.storyworld`))) return
    toast('Exported. Keep the file somewhere safe — you can import it any time.')
  }

  return (
    <div className={styles.spaceHeading}>
      <Icon size={16} aria-hidden="true" />
      <span>{space.title}</span>
      <Menu
        trigger={
          <button type="button" className={styles.spaceMenu} aria-label={`${space.title} options`}>
            <Ellipsis size={15} />
          </button>
        }
        items={[
          {
            label: 'Rename…',
            icon: Pencil,
            opensDialog: true,
            onSelect: () => setRenaming(true),
          },
          {
            label: 'Entry types…',
            icon: Shapes,
            opensDialog: true,
            onSelect: () => setTypes(true),
          },
          { label: 'Back up everything', icon: ShieldCheck, onSelect: () => void backUpAll() },
          { label: 'Export this space…', icon: Download, onSelect: () => void exportNow() },
          {
            label: 'Snapshots…',
            icon: History,
            opensDialog: true,
            onSelect: () => setSnapshots(true),
          },
          { label: 'Trash', icon: Trash2, onSelect: () => navigate(`/space/${space.id}/trash`) },
        ]}
      />
      <SnapshotsDialog space={space} open={snapshots} onOpenChange={setSnapshots} />
      <TypeEditorDialog open={types} onOpenChange={setTypes} />
      <RenameSpaceDialog space={renaming ? space : null} onClose={() => setRenaming(false)} />
    </div>
  )
}

/**
 * Hide or show the main sidebar (writer review P1-7, D108): ⌘\ / Ctrl+\ on
 * any page, even while typing, or the button at the left of the top bar.
 * Remembered on this computer.
 */
function useSidebarToggle() {
  const [hidden, setHidden] = useState(() => loadSidebarHidden(browserStorage()))
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      if (e.key !== '\\' && e.code !== 'Backslash') return
      e.preventDefault()
      setHidden((h) => {
        saveSidebarHidden(browserStorage(), !h)
        return !h
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const toggle = () => {
    saveSidebarHidden(browserStorage(), !hidden)
    setHidden(!hidden)
  }
  return { hidden, toggle }
}

function SidebarButton({ hidden, toggle }: { hidden: boolean; toggle: () => void }) {
  const mod = navigator.platform.toLowerCase().includes('mac') ? '⌘' : 'Ctrl+'
  const label = hidden ? 'Show the sidebar' : 'Hide the sidebar'
  return (
    <Button
      variant="ghost"
      iconOnly
      className={styles.sidebarToggle}
      aria-label={label}
      aria-expanded={!hidden}
      title={`${label} (${mod}\\)`}
      onClick={toggle}
    >
      {hidden ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
    </Button>
  )
}

function SearchButton() {
  const setOpen = usePalette((s) => s.setOpen)
  const isMac = navigator.platform.toLowerCase().includes('mac')
  return (
    <button type="button" className={styles.search} onClick={() => setOpen(true)}>
      <Search size={16} aria-hidden="true" />
      <span className={styles.searchLabel}>Search or jump…</span>
      <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
    </button>
  )
}

function HelpButton() {
  const setOpen = useShortcutsHelp((s) => s.setOpen)
  return (
    <Button
      variant="ghost"
      iconOnly
      aria-label="Keyboard shortcuts"
      title="Keyboard shortcuts (?)"
      onClick={() => setOpen(true)}
    >
      <Keyboard size={17} />
    </Button>
  )
}

/** ⌘K / Ctrl+K opens the palette from anywhere, even while typing. "?" shows shortcuts. */
function usePaletteShortcut() {
  const setOpen = usePalette((s) => s.setOpen)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!usePalette.getState().open)
        return
      }
      const target = e.target as HTMLElement | null
      const typing = target?.closest?.('input, textarea, select, [contenteditable="true"]')
      if (e.key === '?' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        useShortcutsHelp.getState().setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])
}

/**
 * When a backup is due (a week of changes since the last one), a small
 * "Back up" button shows in the top bar on every page — not only in the
 * library — so the reminder is seen while you write.
 */
function BackupNudge() {
  const { backupAll, getSetting } = useActions()
  const lastSave = useWorkspace((s) => s.save.status)
  const [days, setDays] = useState<number | 'never' | null>(null)
  useEffect(() => {
    let alive = true
    const check = () =>
      void Promise.all([
        getSetting<number>('lastBackupAt'),
        getSetting<number>('lastEditAt'),
        getSetting<number>('backupSnoozedUntil'),
      ]).then(([lastBackupAt, lastEditAt, snoozedUntil]) => {
        if (!alive) return
        const now = Date.now()
        setDays(
          backupDue({ lastBackupAt, lastEditAt, snoozedUntil, now })
            ? lastBackupAt
              ? Math.floor((now - lastBackupAt) / 86_400_000)
              : 'never'
            : null,
        )
      })
    check()
    const t = window.setInterval(check, 10 * 60_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [getSetting, lastSave])
  if (days === null) return null
  return (
    <button
      type="button"
      className={styles.backupNudge}
      title={
        days === 'never'
          ? 'You haven’t backed up yet. One file with everything in it.'
          : `It’s been ${days} days since your last backup. One file with everything in it.`
      }
      onClick={async () => {
        if (!(await saveFile(await backupAll(), `Omnia backup ${today()}.zip`))) return
        setDays(null)
        toast('Backed up. Keep that file somewhere safe — a USB stick or cloud drive.')
      }}
    >
      <ShieldCheck size={14} aria-hidden="true" /> Back up
    </button>
  )
}

function SaveIndicator() {
  const save = useWorkspace((s) => s.save)
  const content =
    save.status === 'saving' ? (
      <>
        <LoaderCircle size={14} className={styles.spin} aria-hidden="true" /> Saving…
      </>
    ) : save.status === 'error' ? (
      <>
        <CloudAlert size={14} aria-hidden="true" /> Not saved — retrying
      </>
    ) : (
      <>
        <Check size={14} aria-hidden="true" /> Saved
      </>
    )
  return (
    <span
      className={styles.save}
      data-status={save.status}
      role="status"
      aria-live="polite"
      title={save.error}
    >
      {content}
    </span>
  )
}

function UndoRedo() {
  const doc = useWorkspace((s) => s.doc)
  const last = useWorkspace((s) => s.history.past.at(-1))
  const next = useWorkspace((s) => s.history.future[0])
  const step = useStep()
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const mod = isMac ? '⌘' : 'Ctrl+'
  // Name what each button would do (S3, D84).
  const undoText = last && doc ? `Undo ${undoSubject(last, doc).text}` : 'Nothing to undo'
  const redoText = next && doc ? `Redo ${undoSubject(next, doc).text}` : 'Nothing to redo'
  return (
    <>
      <Button
        variant="ghost"
        iconOnly
        aria-label="Undo"
        aria-description={undoText}
        title={last ? `${undoText} (${mod}Z)` : undoText}
        disabled={!last}
        onClick={() => step('undo')}
      >
        <Undo2 size={17} />
      </Button>
      <Button
        variant="ghost"
        iconOnly
        aria-label="Redo"
        aria-description={redoText}
        title={next ? `${redoText} (${mod}${isMac ? '⇧Z' : 'Y'})` : redoText}
        disabled={!next}
        onClick={() => step('redo')}
      >
        <Redo2 size={17} />
      </Button>
    </>
  )
}

/**
 * Undo or redo one step and say what it was. If the change is on another
 * page, the message offers to show it, so nothing changes out of sight.
 */
function useStep() {
  const store = useWorkspaceStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (which: 'undo' | 'redo') => {
    const before = store.getState()
    const entry = which === 'undo' ? before.history.past.at(-1) : before.history.future[0]
    const label = which === 'undo' ? before.undo() : before.redo()
    const doc = store.getState().doc
    if (!entry || !label || !doc) return
    const subject = undoSubject(entry, doc)
    const elsewhere = subject.path && subject.path !== pathname ? subject.path : undefined
    toast(
      `${which === 'undo' ? 'Undid' : 'Redid'}: ${subject.text}`,
      elsewhere ? { action: { label: 'Show', run: () => navigate(elsewhere) } } : undefined,
    )
  }
}

/** ⌘Z / ⌘⇧Z / Ctrl+Y — but leave text fields alone so their own undo works while typing. */
function useUndoShortcuts() {
  const step = useStep()
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input, textarea, [contenteditable="true"]')) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        step('undo')
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        step('redo')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])
}

function useErrorToasts() {
  const lastError = useWorkspace((s) => s.lastError)
  const { clearError } = useActions()
  useEffect(() => {
    if (lastError) {
      toast(lastError, { tone: 'error' })
      clearError()
    }
  }, [lastError, clearError])
}

function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    resolveTheme(
      loadThemePreference(safeStorage()),
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true,
    ),
  )
  // Follow a change made in Settings.
  useEffect(() => {
    const sync = () =>
      setTheme(
        resolveTheme(
          loadThemePreference(safeStorage()),
          window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true,
        ),
      )
    window.addEventListener(THEME_EVENT, sync)
    return () => window.removeEventListener(THEME_EVENT, sync)
  }, [])
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyThemePreference(document.documentElement, next)
    saveThemePreference(safeStorage(), next)
  }
  return (
    <Button
      variant="ghost"
      iconOnly
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </Button>
  )
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
