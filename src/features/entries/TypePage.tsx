import { Plus, Search } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { entitiesOfType } from '../../core/doc'
import { plainText } from '../../core/mentions'
import type { ListView } from '../../core/model/types'
import { createEntity } from '../../core/ops'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { plural, withArticle } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { NotFound } from '../space/SpaceLayout'
import { displayValue } from './display'
import { catStyle } from './parts'
import { useCreateEntry } from './useCreateEntry'
import {
  BoardView,
  ChecklistView,
  DocumentsView,
  GalleryView,
  TableView,
  TimelineView,
  QuickAdd,
  TreeView,
  type ViewProps,
} from './views/views'
import styles from './TypePage.module.css'
import { PageLoading } from '../../ui/PageLoading'
import { storiesOf } from '../../core/projectLinks'

// The characters workspace uses the canvas library; load it only when needed.
const CastWorkspace = lazy(() => import('../cast/CastWorkspace'))

const ROW_VIEWS = new Set<ListView>(['checklist', 'documents', 'tree', 'timeline', 'table'])

const VIEWS: Record<ListView, (p: ViewProps) => React.ReactNode> = {
  gallery: GalleryView,
  table: TableView,
  checklist: ChecklistView,
  board: BoardView,
  documents: DocumentsView,
  tree: TreeView,
  timeline: TimelineView,
}

/**
 * All entries of one type, shown the one way that suits that type best:
 * tasks as a checklist, ideas as a board, places as a tree… (docs/ENTRY-TYPES.md).
 */
export function TypePage() {
  const { typeId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const type = doc.entityTypes[typeId]
  const [filter, setFilter] = useState('')
  const [scope, setScope] = useState<string>('all') // 'all' | space id (shared) | story id
  const stories = storiesOf(doc)
  const query = filter.trim().toLowerCase()
  const createEntry = useCreateEntry()
  const { perform } = useActions()
  const [params] = useSearchParams()

  const entries = useMemo(() => (type ? entitiesOfType(doc, type.id) : []), [doc, type])
  const scoped = scope === 'all' ? entries : entries.filter((e) => e.containerId === scope)
  const visible = query
    ? scoped.filter(
        (e) =>
          e.title.toLowerCase().includes(query) ||
          plainText(e.summary).toLowerCase().includes(query) ||
          e.tags.some((t) => t.toLowerCase().includes(query)) ||
          e.fields.some(
            (f) => f.kind === 'outline' && displayValue(f).toLowerCase().includes(query),
          ),
      )
    : scoped

  if (!type || type.deletedAt !== undefined) {
    return (
      <NotFound
        title="This list couldn’t be found"
        body="The entry type may have been removed."
        to={`/space/${doc.space.id}`}
        back={`Back to ${doc.space.title}`}
      />
    )
  }

  // Characters, research Topics and planning Projects open on their map:
  // directory, map and details together (D43, D44). The usual list view is
  // still one click away.
  const hasMap =
    type.presetKey === 'character' ||
    (doc.space.kind === 'research' && type.presetKey === 'topic') ||
    (doc.space.kind === 'planning' && type.presetKey === 'project')
  if (hasMap && params.get('view') !== 'cards') {
    return (
      <Suspense fallback={<PageLoading label="Opening the map…" />}>
        <CastWorkspace type={type} />
      </Suspense>
    )
  }

  const view = type.listView ?? 'gallery'
  const View = VIEWS[view]
  const create = () => createEntry(doc.space.id, type.id, type.name)
  // Checklist and Board have their own inline "add" rows.
  const inlineAdd = view === 'checklist' || view === 'board'
  const name = type.name.toLowerCase()
  // "Lore" is the same singular and plural: say "entries", "Add lore".
  const uncountable = type.name === type.pluralName
  const aName = uncountable ? name : withArticle(name)
  const quickAdd = (title: string) =>
    perform(`New ${name}`, (ctx, d) => createEntity(d!, { typeId: type.id, title }, ctx))

  return (
    <div className={styles.page} style={catStyle(type.color)}>
      <header className={styles.header}>
        <span className={styles.badge}>
          <EntityIcon name={type.icon} size={22} />
        </span>
        <div className={styles.heading}>
          <h1 className={styles.title}>{type.pluralName}</h1>
          <p className={styles.meta}>
            {uncountable
              ? plural(entries.length, 'entry', 'entries')
              : plural(entries.length, type.name.toLowerCase(), type.pluralName.toLowerCase())}
          </p>
        </div>
        <div className={styles.actions}>
          {/* Every list with entries has the same filter box (R10). */}
          {entries.length > 0 && (
            <label className={styles.filter}>
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
                placeholder={`Filter ${type.pluralName.toLowerCase()}…`}
                aria-label={`Filter ${type.pluralName.toLowerCase()}`}
              />
            </label>
          )}
          {hasMap && (
            <Link to="?" className={styles.workspaceLink}>
              {type.presetKey === 'character' ? 'Relationship map' : 'Connections map'}
            </Link>
          )}
          <Button variant="primary" onClick={create}>
            <Plus size={16} aria-hidden="true" /> New {name}
          </Button>
        </div>
      </header>

      {stories.length > 0 && entries.length > 0 && (
        <div className={styles.scopes} role="radiogroup" aria-label="Show entries from">
          {[
            ['all', 'All'],
            [doc.space.id, 'Shared world'],
            ...stories.map((p) => [p.id, p.title || 'Untitled story']),
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={scope === id}
              className={styles.scope}
              onClick={() => setScope(id!)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {entries.length === 0 && !inlineAdd ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <EntityIcon name={type.icon} size={28} strokeWidth={1.5} />
          </span>
          <h2>No {type.pluralName.toLowerCase()} yet</h2>
          <p>Type a name and press Enter — you can fill in the details whenever you like.</p>
          <div className={styles.emptyAdd}>
            <QuickAdd
              placeholder={
                uncountable ? `Name your first ${name} entry…` : `Name your first ${name}…`
              }
              onAdd={quickAdd}
              autoFocus
            />
          </div>
        </div>
      ) : (
        // Lists of rows sit on one sheet, like every other page (DESIGN-SYSTEM §1:
        // nothing loose on the page); cards, boards and tables are their own surfaces.
        <div className={ROW_VIEWS.has(view) ? styles.sheet : undefined} data-view={view}>
          {!inlineAdd && (
            <div className={styles.addRow}>
              <QuickAdd placeholder={`Add ${aName} — type a name, press Enter`} onAdd={quickAdd} />
            </div>
          )}
          {visible.length === 0 && query ? (
            <p className={styles.noMatch}>Nothing matches “{filter}”.</p>
          ) : (
            <View doc={doc} type={type} entries={visible} />
          )}
        </div>
      )}
    </div>
  )
}
