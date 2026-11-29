/*
 * List views: different ways to see many entries of one type at once.
 * All views receive the same (already filtered) entries.
 */
import { ChevronDown, ChevronRight, MoveRight, Plus } from 'lucide-react'
import { useMemo, useState, type DragEvent } from 'react'
import { Link } from 'react-router'
import {
  dateSort,
  dueDay,
  fieldByKey,
  isDone,
  referrersByKey,
  refsByKey,
} from '../../../core/fields'
import { dayNumber, dayToIso, longDay, parseTaskInput, relativeDay } from '../../../core/realDates'
import { fieldRefs } from '../../../core/graph'
import { plainText } from '../../../core/mentions'
import type { SpaceDoc } from '../../../core/doc'
import type { Entity, EntityType, Field, FieldDef } from '../../../core/model/types'
import { createEntity, setFieldByKey, setFieldValue } from '../../../core/ops'
import { applyPatches } from '../../../core/doc'
import { useActions } from '../../../state/react'
import { timeAgo } from '../../../ui/format'
import { StoredImage, TintedCover } from '../../../ui/ImageSlot'
import { Menu } from '../../../ui/Menu'
import { displayValue, initials } from '../display'
import { DoneToggle } from '../layouts/ChecklistLayout'
import { entryPath } from '../parts'
import styles from './views.module.css'

export interface ViewProps {
  doc: SpaceDoc
  type: EntityType
  entries: Entity[]
}

/** The entry's field matching a type field definition (by key, else by label). */
function fieldFor(entity: Entity, def: FieldDef): Field | undefined {
  return def.key
    ? (entity.fields.find((f) => f.key === def.key) ??
        entity.fields.find((f) => f.label === def.label))
    : entity.fields.find((f) => f.label === def.label)
}

function cellText(doc: SpaceDoc, entity: Entity, field: Field | undefined): string {
  if (!field) return ''
  if (field.kind === 'entityRef') {
    return fieldRefs(doc, entity.id, field.id)
      .map((c) => c.other.title)
      .join(', ')
  }
  return displayValue(field)
}

/** Inline "type a name, press Enter" creator used by several views. */
export function QuickAdd({
  placeholder,
  onAdd,
  autoFocus,
}: {
  placeholder: string
  onAdd: (title: string) => void
  autoFocus?: boolean
}) {
  const [draft, setDraft] = useState('')
  return (
    <div className={styles.quickAdd}>
      <Plus size={15} aria-hidden="true" />
      <input
        value={draft}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && draft.trim()) {
            e.preventDefault()
            onAdd(draft.trim())
            setDraft('')
          }
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Gallery                                                             */
/* ------------------------------------------------------------------ */

export function GalleryView({ doc, type, entries }: ViewProps) {
  return (
    <ul className={styles.gallery}>
      {entries.map((e) => {
        const details = e.fields
          .filter((f) => f.kind !== 'longText' && f.kind !== 'outline')
          .map((f) => cellText(doc, e, f))
          .filter((v) => v && v.length <= 40)
          .slice(0, 2)
        return (
          <li key={e.id}>
            <Link to={entryPath(doc, e.id)} className={styles.card}>
              <div className={styles.cardCover}>
                <StoredImage
                  id={e.imageIds[0]}
                  alt=""
                  className={styles.cardImage}
                  fallback={
                    <TintedCover color={type.color}>
                      <span className={styles.cardInitials}>{initials(e.title)}</span>
                    </TintedCover>
                  }
                />
              </div>
              <span className={styles.cardBody}>
                <span className={styles.cardTitle}>{e.title || 'Untitled'}</span>
                {details.length > 0 && (
                  <span className={styles.cardMeta}>{details.join(' · ')}</span>
                )}
                {e.summary && <span className={styles.clamp2}>{plainText(e.summary)}</span>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */

type Sort = { col: string; dir: 1 | -1 }

export function TableView({ doc, type, entries }: ViewProps) {
  const columns = type.fieldDefs.filter((d) => d.kind !== 'longText' && d.kind !== 'outline')
  const [sort, setSort] = useState<Sort>({ col: 'title', dir: 1 })

  const rows = useMemo(() => {
    const value = (e: Entity): string | number => {
      if (sort.col === 'title') return e.title.toLowerCase()
      const def = columns.find((c) => c.id === sort.col)
      const field = def && fieldFor(e, def)
      if (field?.kind === 'number' && typeof field.value === 'number') return field.value
      if (field?.kind === 'date') return dateSort(e, field.key ?? 'date') ?? Number.MAX_SAFE_INTEGER
      return cellText(doc, e, field).toLowerCase() || '￿' // empty last
    }
    return [...entries].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir
    })
  }, [entries, sort, columns, doc])

  const header = (id: string, label: string) => {
    const active = sort.col === id
    return (
      <th
        key={id}
        scope="col"
        aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          onClick={() => setSort({ col: id, dir: active ? (-sort.dir as 1 | -1) : 1 })}
        >
          {label}
          {active && <span aria-hidden="true">{sort.dir === 1 ? ' ↑' : ' ↓'}</span>}
        </button>
      </th>
    )
  }

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {header('title', 'Name')}
            {columns.map((c) => header(c.id, c.label))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <th scope="row">
                <Link to={entryPath(doc, e.id)}>{e.title || 'Untitled'}</Link>
              </th>
              {columns.map((c) => (
                <td key={c.id}>{cellText(doc, e, fieldFor(e, c))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Checklist                                                           */
/* ------------------------------------------------------------------ */

/** Which bucket a to-do falls in, by its real due date. */
function bucketOf(
  due: number | null,
  today: number,
): 'overdue' | 'today' | 'week' | 'later' | 'none' {
  if (due === null) return 'none'
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  if (due <= today + 6) return 'week'
  return 'later'
}

const BUCKETS = [
  ['overdue', 'Overdue'],
  ['today', 'Today'],
  ['week', 'This week'],
  ['later', 'Later'],
  ['none', 'No date'],
] as const

export function ChecklistView({ doc, type, entries }: ViewProps) {
  const { perform } = useActions()
  const [showDone, setShowDone] = useState(false)
  const now = new Date()
  const today = dayNumber(now)
  const byDue = (a: Entity, b: Entity) =>
    (dueDay(a) ?? Infinity) - (dueDay(b) ?? Infinity) ||
    (dateSort(a, 'due') ?? Infinity) - (dateSort(b, 'due') ?? Infinity) ||
    a.title.localeCompare(b.title)
  const todo = entries.filter((e) => !isDone(e)).sort(byDue)
  const done = entries.filter(isDone).sort((a, b) => b.updatedAt - a.updatedAt)
  const groups = BUCKETS.map(([key, label]) => ({
    key,
    label,
    items: todo.filter((e) => bucketOf(dueDay(e), today) === key),
  })).filter((g) => g.items.length > 0)
  const hasDates = todo.some((e) => dueDay(e) !== null)

  const row = (e: Entity) => {
    const due = dueDay(e)
    const dueField = fieldByKey(e, 'due')
    const priority = fieldByKey(e, 'priority')
    const project = refsByKey(doc, e.id, 'project')[0]
    const late = due !== null && due < today && !isDone(e)
    return (
      <li key={e.id} className={styles.checkRow} data-done={isDone(e) || undefined}>
        <DoneToggle entity={e} />
        <Link to={entryPath(doc, e.id)} className={styles.checkTitle}>
          {e.title || 'Untitled'}
        </Link>
        <span className={styles.chips}>
          {project && <span className={styles.chip}>{project.title}</span>}
          {priority && displayValue(priority) && (
            <span className={styles.chip} data-priority={displayValue(priority)}>
              {displayValue(priority)}
            </span>
          )}
          {due !== null ? (
            <span className={styles.chip} data-late={late || undefined}>
              {relativeDay(due, now)}
            </span>
          ) : (
            dueField &&
            displayValue(dueField) && <span className={styles.chip}>{displayValue(dueField)}</span>
          )}
        </span>
      </li>
    )
  }

  function add(text: string) {
    const { title, due } = parseTaskInput(text)
    perform(`New ${type.name.toLowerCase()}`, (ctx, d) => {
      const made = createEntity(d!, { typeId: type.id, title }, ctx)
      if (due === null) return made.patches
      const after = applyPatches(d!, made.patches)
      const value = { label: longDay(due), sort: due, iso: dayToIso(due) }
      return [
        ...made.patches,
        ...setFieldByKey(
          after,
          made.entity.id,
          { key: 'due', label: 'Due', kind: 'date' },
          value,
          ctx,
        ),
      ]
    })
  }

  return (
    <div className={styles.checklist}>
      <QuickAdd
        placeholder={`Add a ${type.name.toLowerCase()} — try “Call Mum tomorrow”`}
        onAdd={add}
      />
      {hasDates
        ? groups.map((g) => (
            <section key={g.key} className={styles.bucket} data-bucket={g.key} aria-label={g.label}>
              <h2 className={styles.bucketTitle}>
                {g.label} <span>{g.items.length}</span>
              </h2>
              <ul className={styles.checkList}>{g.items.map(row)}</ul>
            </section>
          ))
        : todo.length > 0 && <ul className={styles.checkList}>{todo.map(row)}</ul>}
      {todo.length === 0 && entries.length > 0 && (
        <p className={styles.allDone}>All done. Nice work.</p>
      )}
      {done.length > 0 && (
        <>
          <button
            type="button"
            className={styles.doneToggle}
            aria-expanded={showDone}
            onClick={() => setShowDone(!showDone)}
          >
            {showDone ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            Done ({done.length})
          </button>
          {showDone && <ul className={styles.checkList}>{done.map(row)}</ul>}
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Board                                                               */
/* ------------------------------------------------------------------ */

export function BoardView({ doc, type, entries }: ViewProps) {
  const { perform } = useActions()
  const [over, setOver] = useState<string | null>(null)
  const groupBy = type.listOptions?.groupBy
  const def =
    type.fieldDefs.find((d) => d.kind === 'select' && (d.key === groupBy || d.label === groupBy)) ??
    type.fieldDefs.find((d) => d.kind === 'select')

  if (!def) {
    return (
      <p className={styles.notice}>
        The board groups entries by a choice field, and {type.pluralName.toLowerCase()} don’t have
        one yet. Add a “Choice” field to an entry, or switch to another view.
      </p>
    )
  }

  const NONE = ''
  // Unsorted entries come first, like an inbox waiting to be sorted.
  const columns = [NONE, ...(def.options ?? [])]
  const valueOf = (e: Entity) => {
    const v = fieldFor(e, def)?.value
    return typeof v === 'string' && columns.includes(v) ? v : NONE
  }

  const setGroup = (entityId: string, value: string) =>
    perform(`Move to ${value || 'no ' + def.label.toLowerCase()}`, (ctx, d) => {
      const entity = d!.entities[entityId]!
      const field = fieldFor(entity, def)
      if (field) return setFieldValue(d!, entityId, field.id, value, ctx)
      return def.key
        ? setFieldByKey(
            d!,
            entityId,
            {
              key: def.key,
              label: def.label,
              kind: 'select',
              ...(def.options ? { options: def.options } : {}),
            },
            value,
            ctx,
          )
        : []
    })

  const addTo = (value: string, title: string) =>
    perform(`New ${type.name.toLowerCase()}`, (ctx, d) => {
      const created = createEntity(d!, { typeId: type.id, title }, ctx)
      const field = fieldFor(created.entity, def)
      if (!field || !value) return created.patches
      const after = applyPatches(d!, created.patches)
      return [...created.patches, ...setFieldValue(after, created.entity.id, field.id, value, ctx)]
    })

  const onDrop = (value: string) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    const id = e.dataTransfer.getData('text/x-entry-id')
    if (id && doc.entities[id]) setGroup(id, value)
  }

  return (
    <div className={styles.board}>
      {columns.map((col) => {
        const cards = entries.filter((e) => valueOf(e) === col)
        if (col === NONE && cards.length === 0) return null
        const label = col || `No ${def.label.toLowerCase()}`
        return (
          <section
            key={col || '__none'}
            className={styles.column}
            data-over={over === col || undefined}
            aria-label={label}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(col)
            }}
            onDragLeave={() => setOver((o) => (o === col ? null : o))}
            onDrop={onDrop(col)}
          >
            <header className={styles.columnHeader}>
              <h2>{label}</h2>
              <span className={styles.faint}>{cards.length}</span>
            </header>
            <ul className={styles.columnCards}>
              {cards.map((e) => (
                <li
                  key={e.id}
                  className={styles.boardCard}
                  draggable
                  onDragStart={(ev) => {
                    ev.dataTransfer.setData('text/x-entry-id', e.id)
                    ev.dataTransfer.effectAllowed = 'move'
                  }}
                >
                  <Link to={entryPath(doc, e.id)} className={styles.boardTitle} draggable={false}>
                    {e.title || 'Untitled'}
                  </Link>
                  {e.summary && <span className={styles.clamp2}>{plainText(e.summary)}</span>}
                  <Menu
                    trigger={
                      <button
                        type="button"
                        className={styles.moveButton}
                        aria-label={`Move ${e.title || 'entry'} to another column`}
                      >
                        <MoveRight size={14} />
                      </button>
                    }
                    items={columns
                      .filter((c) => c !== col)
                      .map((c) => ({
                        label: c || `No ${def.label.toLowerCase()}`,
                        onSelect: () => setGroup(e.id, c),
                      }))}
                  />
                </li>
              ))}
            </ul>
            {col !== NONE && (
              <QuickAdd placeholder={`Add to ${label}`} onAdd={(title) => addTo(col, title)} />
            )}
          </section>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

export function DocumentsView({ doc, entries }: ViewProps) {
  const sorted = [...entries].sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <ul className={styles.documents}>
      {sorted.map((e) => {
        const body =
          plainText(e.summary) ||
          e.fields
            .map((f) => (f.kind === 'longText' || f.kind === 'outline' ? displayValue(f) : ''))
            .find(Boolean)
        return (
          <li key={e.id}>
            <Link to={entryPath(doc, e.id)} className={styles.docRow}>
              <span className={styles.docTitle}>{e.title || 'Untitled'}</span>
              <span className={styles.docDate}>{timeAgo(e.updatedAt)}</span>
              {typeof body === 'string' && body && <span className={styles.clamp2}>{body}</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Tree                                                                */
/* ------------------------------------------------------------------ */

export function TreeView({ doc, type, entries }: ViewProps) {
  const visible = new Set(entries.map((e) => e.id))
  const parentInView = (e: Entity) =>
    refsByKey(doc, e.id, 'partOf').some((p) => p.typeId === type.id && visible.has(p.id))
  const roots = entries
    .filter((e) => !parentInView(e))
    .sort((a, b) => a.title.localeCompare(b.title))

  return (
    <ul className={styles.tree} role="tree" aria-label={type.pluralName}>
      {roots.map((e) => (
        <TreeNode
          key={e.id}
          doc={doc}
          entity={e}
          typeId={type.id}
          visible={visible}
          seen={new Set()}
        />
      ))}
    </ul>
  )
}

function TreeNode({
  doc,
  entity,
  typeId,
  visible,
  seen,
}: {
  doc: SpaceDoc
  entity: Entity
  typeId: string
  visible: Set<string>
  seen: Set<string>
}) {
  const [open, setOpen] = useState(true)
  const path = new Set(seen).add(entity.id)
  const children = referrersByKey(doc, entity.id, 'partOf').filter(
    (c) => c.typeId === typeId && visible.has(c.id) && !path.has(c.id),
  )
  return (
    <li role="treeitem" aria-expanded={children.length ? open : undefined} aria-selected={false}>
      <div className={styles.treeRow}>
        {children.length > 0 ? (
          <button
            type="button"
            className={styles.treeToggle}
            aria-label={open ? `Collapse ${entity.title}` : `Expand ${entity.title}`}
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
        ) : (
          <span className={styles.treeLeaf} aria-hidden="true" />
        )}
        <Link to={entryPath(doc, entity.id)} className={styles.treeLink}>
          {entity.title || 'Untitled'}
        </Link>
        {entity.summary && <span className={styles.treeSummary}>{plainText(entity.summary)}</span>}
      </div>
      {open && children.length > 0 && (
        <ul role="group" className={styles.treeChildren}>
          {children.map((c) => (
            <TreeNode
              key={c.id}
              doc={doc}
              entity={c}
              typeId={typeId}
              visible={visible}
              seen={path}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* Timeline (simple chronological list until Stage 4)                  */
/* ------------------------------------------------------------------ */

export function TimelineView({ doc, entries }: ViewProps) {
  const dated = entries
    .map((e) => ({ e, sort: dateSort(e, 'date') }))
    .sort(
      (a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity) || a.e.title.localeCompare(b.e.title),
    )
  return (
    <ol className={styles.timeline}>
      {dated.map(({ e }) => {
        const when = fieldByKey(e, 'date')
        return (
          <li key={e.id}>
            <span className={styles.when}>{(when && displayValue(when)) || 'Undated'}</span>
            <span className={styles.timelineDot} aria-hidden="true" />
            <Link to={entryPath(doc, e.id)} className={styles.timelineTitle}>
              {e.title || 'Untitled'}
            </Link>
            {e.summary && <span className={styles.clamp2}>{plainText(e.summary)}</span>}
          </li>
        )
      })}
    </ol>
  )
}
