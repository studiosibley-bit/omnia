import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { useParams } from 'react-router'
import { useSearchQuery } from '../../app/AppShell'
import { entitiesOfType } from '../../core/doc'
import type { ListView } from '../../core/model/types'
import { useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { plural } from '../../ui/format'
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
  TreeView,
  type ViewProps,
} from './views/views'
import styles from './TypePage.module.css'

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
  const query = useSearchQuery((s) => s.query.trim().toLowerCase())
  const createEntry = useCreateEntry()

  const entries = useMemo(() => (type ? entitiesOfType(doc, type.id) : []), [doc, type])
  const visible = query
    ? entries.filter(
        (e) =>
          e.title.toLowerCase().includes(query) ||
          e.summary.toLowerCase().includes(query) ||
          e.tags.some((t) => t.toLowerCase().includes(query)) ||
          e.fields.some(
            (f) => f.kind === 'outline' && displayValue(f).toLowerCase().includes(query),
          ),
      )
    : entries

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

  const view = type.listView ?? 'gallery'
  const View = VIEWS[view]
  const create = () => createEntry(doc.space.id, type.id, type.name)
  // Views with their own inline "add" don't need the empty-state invitation.
  const inlineAdd = view === 'checklist' || view === 'board'

  return (
    <div className={styles.page} style={catStyle(type.color)}>
      <header className={styles.header}>
        <span className={styles.badge}>
          <EntityIcon name={type.icon} size={22} />
        </span>
        <div className={styles.heading}>
          <h1 className={styles.title}>{type.pluralName}</h1>
          <p className={styles.meta}>
            {plural(entries.length, type.name.toLowerCase(), type.pluralName.toLowerCase())}
          </p>
        </div>
        <div className={styles.actions}>
          <Button variant="primary" onClick={create}>
            <Plus size={16} aria-hidden="true" /> New {type.name.toLowerCase()}
          </Button>
        </div>
      </header>

      {entries.length === 0 && !inlineAdd ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <EntityIcon name={type.icon} size={28} strokeWidth={1.5} />
          </span>
          <h2>No {type.pluralName.toLowerCase()} yet</h2>
          <p>
            Each {type.name.toLowerCase()} gets its own page with{' '}
            {type.fieldDefs
              .slice(0, 3)
              .map((f) => f.label.toLowerCase())
              .join(', ')}{' '}
            and anything else you want to add.
          </p>
          <Button variant="primary" onClick={create}>
            <Plus size={16} aria-hidden="true" /> Create the first one
          </Button>
        </div>
      ) : visible.length === 0 && entries.length > 0 ? (
        <p className={styles.noMatch}>Nothing matches “{query}”.</p>
      ) : (
        <View doc={doc} type={type} entries={visible} />
      )}
    </div>
  )
}
