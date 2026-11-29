import {
  ArrowLeft,
  Check,
  CloudAlert,
  Feather,
  LayoutDashboard,
  LoaderCircle,
  Moon,
  Palette,
  Redo2,
  Search,
  Sun,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { NavLink, Outlet, useMatch } from 'react-router'
import { create } from 'zustand'
import { useActions, useWorkspace } from '../state/react'
import { Button } from '../ui/Button'
import { EntityIcon, SPACE_KIND_ICONS } from '../ui/icons'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../core/doc'
import { toast, Toaster } from '../ui/toast'
import {
  applyThemePreference,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
} from './theme'
import styles from './AppShell.module.css'

/** The current search text in the top bar (pages decide what it filters). */
export const useSearchQuery = create<{ query: string; set: (q: string) => void }>()((set) => ({
  query: '',
  set: (query) => set({ query }),
}))

export function AppShell() {
  const spaceMatch = useMatch('/space/:spaceId/*')
  const doc = useWorkspace((s) => s.doc)
  const inSpace = spaceMatch && doc && doc.space.id === spaceMatch.params.spaceId
  useUndoShortcuts()
  useErrorToasts()

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Main navigation">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            <Feather size={16} strokeWidth={2} />
          </span>
          Story Studio
        </div>

        <nav className={styles.nav}>
          {inSpace ? (
            <>
              <NavLink to="/" className={styles.backLink}>
                <ArrowLeft size={15} aria-hidden="true" /> All spaces
              </NavLink>
              <SpaceHeading title={doc.space.title} kind={doc.space.kind} />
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

        {import.meta.env.DEV && (
          <nav className={styles.navFooter} aria-label="Developer">
            <ul className={styles.navList}>
              <li>
                <NavLink to="/design" className={styles.navItem}>
                  <Palette size={17} strokeWidth={1.75} aria-hidden="true" />
                  Design system
                </NavLink>
              </li>
            </ul>
          </nav>
        )}
      </aside>

      <div className={styles.content}>
        <header className={styles.topbar}>
          <SearchBox />
          <div className={styles.topActions}>
            <SaveIndicator />
            <UndoRedo />
            <ThemeToggle />
          </div>
        </header>
        <main className={styles.main}>
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  )
}

function SpaceNav({ doc }: { doc: SpaceDoc }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of liveEntities(doc)) map.set(e.typeId, (map.get(e.typeId) ?? 0) + 1)
    return map
  }, [doc])
  const base = `/space/${doc.space.id}`
  return (
    <ul className={styles.navList}>
      <li>
        <NavLink to={base} end className={styles.navItem}>
          <LayoutDashboard size={17} strokeWidth={1.75} aria-hidden="true" />
          Overview
        </NavLink>
      </li>
      <li className={styles.navGroupLabel} aria-hidden="true">
        Entries
      </li>
      {entityTypesInOrder(doc).map((type) => (
        <li key={type.id}>
          <TypeNavLink
            to={`${base}/type/${type.id}`}
            typeId={type.id}
            icon={type.icon}
            color={type.color}
            label={type.pluralName}
            count={counts.get(type.id) ?? 0}
          />
        </li>
      ))}
    </ul>
  )
}

/** Highlighted on the type's list page and on any entry of that type. */
function TypeNavLink({
  to,
  typeId,
  icon,
  color,
  label,
  count,
}: {
  to: string
  typeId: string
  icon: string
  color: string
  label: string
  count: number
}) {
  const entryMatch = useMatch('/space/:spaceId/entry/:entryId')
  const entryType = useWorkspace((s) =>
    entryMatch ? s.doc?.entities[entryMatch.params.entryId ?? '']?.typeId : undefined,
  )
  return (
    <NavLink
      to={to}
      className={styles.navItem}
      data-active={entryType === typeId || undefined}
      style={{ '--cat': `var(--color-cat-${color})` } as CSSProperties}
    >
      <EntityIcon name={icon} size={17} strokeWidth={1.75} className={styles.typeIcon} />
      <span className={styles.navLabel}>{label}</span>
      {count > 0 && <span className={styles.navCount}>{count}</span>}
    </NavLink>
  )
}

function SpaceHeading({ title, kind }: { title: string; kind: keyof typeof SPACE_KIND_ICONS }) {
  const Icon = SPACE_KIND_ICONS[kind]
  return (
    <div className={styles.spaceHeading}>
      <Icon size={16} aria-hidden="true" />
      <span>{title}</span>
    </div>
  )
}

function SearchBox() {
  const { query, set } = useSearchQuery()
  return (
    <label className={styles.search}>
      <Search size={16} aria-hidden="true" />
      <span className="visually-hidden">Filter</span>
      <input
        type="search"
        placeholder="Filter…"
        value={query}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && set('')}
      />
    </label>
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
  const canUndo = useWorkspace((s) => s.history.past.length > 0)
  const canRedo = useWorkspace((s) => s.history.future.length > 0)
  const { undo, redo } = useActions()
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const mod = isMac ? '⌘' : 'Ctrl+'
  return (
    <>
      <Button
        variant="ghost"
        iconOnly
        aria-label="Undo"
        title={`Undo (${mod}Z)`}
        disabled={!canUndo}
        onClick={() => announce('Undid', undo())}
      >
        <Undo2 size={17} />
      </Button>
      <Button
        variant="ghost"
        iconOnly
        aria-label="Redo"
        title={`Redo (${mod}${isMac ? '⇧Z' : 'Y'})`}
        disabled={!canRedo}
        onClick={() => announce('Redid', redo())}
      >
        <Redo2 size={17} />
      </Button>
    </>
  )
}

function announce(verb: string, label: string | null) {
  if (label) toast(`${verb}: ${label}`)
}

/** ⌘Z / ⌘⇧Z / Ctrl+Y — but leave text fields alone so their own undo works while typing. */
function useUndoShortcuts() {
  const { undo, redo } = useActions()
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        announce('Undid', undo())
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        announce('Redid', redo())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])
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
