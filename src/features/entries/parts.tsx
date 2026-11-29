/*
 * The building blocks every entry layout is assembled from. Layouts decide
 * arrangement and emphasis; these pieces own editing behaviour, so a title or
 * a field works identically whichever layout it appears in.
 */
import { ArrowDown, ArrowLeft, ArrowUp, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type CSSProperties, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { Connection } from '../../core/graph'
import type { Entity, EntityType, Field } from '../../core/model/types'
import {
  addField,
  finishEntityTitle,
  moveField,
  removeField,
  restoreEntity,
  trashEntity,
  updateEntity,
  updateField,
} from '../../core/ops'
import { useActions, useWorkspaceStore } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { FieldDialog, type FieldDraft } from './FieldDialog'
import { FieldEditor } from './FieldEditor'
import { TagInput } from './TagInput'
import styles from './parts.module.css'

export interface EntryProps {
  doc: SpaceDoc
  entity: Entity
  type: EntityType | undefined
  titleRef: RefObject<HTMLTextAreaElement | null>
  summaryRef: RefObject<HTMLTextAreaElement | null>
  connections: Connection[]
}

export const typeName = (type: EntityType | undefined) => type?.name ?? 'Entry'
export const listPath = (doc: SpaceDoc, entity: Entity) =>
  `/space/${doc.space.id}/type/${entity.typeId}`
export const entryPath = (doc: SpaceDoc, id: string) => `/space/${doc.space.id}/entry/${id}`
export const catStyle = (color: string | undefined) =>
  ({ '--cat': `var(--color-cat-${color ?? 'violet'})` }) as CSSProperties

/** Short fields go in a fact sheet; long text reads as sections. */
export const isSection = (f: Field) => f.kind === 'longText' || f.kind === 'outline'

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */

export function EntryHeader({ doc, entity, type }: Pick<EntryProps, 'doc' | 'entity' | 'type'>) {
  const { perform } = useActions()
  const store = useWorkspaceStore()
  const navigate = useNavigate()
  const name = typeName(type).toLowerCase()
  const back = listPath(doc, entity)

  function moveToTrash() {
    perform(`Delete ${name}`, (ctx, d) => trashEntity(d!, entity.id, ctx))
    navigate(back)
    toast(`Moved “${entity.title || 'Untitled'}” to the trash`, {
      action: {
        label: 'Undo',
        run: () =>
          perform(`Restore ${name}`, (ctx) => {
            const d = store.getState().doc
            return d?.entities[entity.id] ? restoreEntity(d, entity.id, ctx) : []
          }),
      },
    })
  }

  return (
    <nav className={styles.breadcrumb} aria-label="Breadcrumb">
      <Link to={back} className={styles.back} aria-label={`Back to ${type?.pluralName ?? 'list'}`}>
        <ArrowLeft size={16} />
      </Link>
      <Link to={back}>{type?.pluralName ?? 'Entries'}</Link>
      <span aria-hidden="true">›</span>
      <span aria-current="page" className={styles.crumbCurrent}>
        {entity.title || 'Untitled'}
      </span>
      <span className={styles.spacer} />
      <Menu
        trigger={
          <Button variant="ghost" size="sm" iconOnly aria-label="Entry options">
            <Ellipsis size={16} />
          </Button>
        }
        items={[{ label: 'Move to trash', icon: Trash2, onSelect: moveToTrash, danger: true }]}
      />
    </nav>
  )
}

/* ------------------------------------------------------------------ */
/* Title, summary, tags                                                */
/* ------------------------------------------------------------------ */

function useEntityEdit(entity: Entity) {
  const { perform } = useActions()
  return (label: string, key: string, changes: Parameters<typeof updateEntity>[2]) =>
    perform(label, (ctx, d) => updateEntity(d!, entity.id, changes, ctx), {
      coalesceKey: `${key}:${entity.id}`,
    })
}

export function TitleEditor({
  entity,
  type,
  titleRef,
  summaryRef,
  className,
  onEnter,
}: Pick<EntryProps, 'entity' | 'type' | 'titleRef' | 'summaryRef'> & {
  className?: string
  /** Where Enter goes (default: the summary). */
  onEnter?: () => void
}) {
  const { perform } = useActions()
  const edit = useEntityEdit(entity)
  return (
    <AutoTextarea
      ref={titleRef}
      singleLine
      className={`${styles.title} ${className ?? ''}`}
      value={entity.title}
      aria-label={`${typeName(type)} name`}
      placeholder={`Untitled ${typeName(type).toLowerCase()}`}
      onChange={(title) => edit('Rename', 'title', { title })}
      onEnter={onEnter ?? (() => summaryRef.current?.focus())}
      onBlur={() =>
        perform('Rename', (ctx, d) => finishEntityTitle(d!, entity.id, ctx), {
          coalesceKey: `title:${entity.id}`,
        })
      }
    />
  )
}

export function SummaryEditor({
  entity,
  summaryRef,
  placeholder = 'Add a one-line summary…',
  className,
}: Pick<EntryProps, 'entity' | 'summaryRef'> & { placeholder?: string; className?: string }) {
  const edit = useEntityEdit(entity)
  return (
    <AutoTextarea
      ref={summaryRef}
      className={`${styles.summary} ${className ?? ''}`}
      value={entity.summary}
      aria-label="Summary"
      placeholder={placeholder}
      onChange={(summary) => edit('Edit summary', 'summary', { summary })}
    />
  )
}

export function TagsEditor({ entity, label = 'Tags' }: { entity: Entity; label?: string }) {
  const edit = useEntityEdit(entity)
  return (
    <div className={styles.tagRow}>
      <TagInput
        label={label}
        tags={entity.tags}
        placeholder={label === 'Tags' ? 'Add a tag…' : `Add ${label.toLowerCase()}…`}
        onChange={(tags) => edit(`Edit ${label.toLowerCase()}`, 'tags', { tags })}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Fields                                                              */
/* ------------------------------------------------------------------ */

type FieldVariant = 'rows' | 'facts' | 'sections'

/**
 * A group of fields shown one of three ways:
 *  - rows:     label column + value (the standard form)
 *  - facts:    compact fact sheet (label above value, two columns)
 *  - sections: reading sections with a heading per field
 */
export function FieldList({
  doc,
  entity,
  fields,
  variant = 'rows',
  showAdd = false,
  sectionIdPrefix,
}: {
  doc: SpaceDoc
  entity: Entity
  fields: Field[]
  variant?: FieldVariant
  showAdd?: boolean
  sectionIdPrefix?: string
}) {
  const [dialog, setDialog] = useState<
    { mode: 'add' } | { mode: 'edit'; field: Field; initial: FieldDraft } | null
  >(null)
  const { perform } = useActions()

  function save(draft: FieldDraft) {
    if (dialog?.mode === 'edit') {
      const { field } = dialog
      perform('Edit field', (ctx, d) =>
        updateField(
          d!,
          entity.id,
          field.id,
          { label: draft.label, ...(draft.options ? { options: draft.options } : {}) },
          ctx,
        ),
      )
    } else {
      perform('Add field', (ctx, d) => addField(d!, entity.id, draft, ctx))
    }
  }

  const listClass = {
    rows: styles.rows,
    facts: styles.facts,
    sections: styles.sections,
  }[variant]

  return (
    <>
      {fields.length > 0 && (
        <div className={listClass}>
          {fields.map((field) => {
            const labelId = `label-${field.id}`
            const menu = (
              <FieldMenu
                entity={entity}
                field={field}
                onEdit={() =>
                  setDialog({
                    mode: 'edit',
                    field,
                    initial: {
                      label: field.label,
                      kind: field.kind,
                      ...(field.options ? { options: field.options } : {}),
                    },
                  })
                }
              />
            )
            const editor = <FieldEditor doc={doc} entity={entity} field={field} labelId={labelId} />
            if (variant === 'sections') {
              return (
                <section
                  key={field.id}
                  className={styles.section}
                  id={sectionIdPrefix ? `${sectionIdPrefix}-${field.id}` : undefined}
                >
                  <h2 className={styles.sectionHeading}>
                    <span id={labelId}>{field.label}</span>
                    {menu}
                  </h2>
                  {editor}
                </section>
              )
            }
            return (
              <div key={field.id} className={variant === 'facts' ? styles.fact : styles.row}>
                <div className={styles.fieldLabel}>
                  <span id={labelId}>{field.label}</span>
                  {menu}
                </div>
                <div className={styles.fieldValue}>{editor}</div>
              </div>
            )
          })}
        </div>
      )}
      {showAdd && (
        <div className={styles.addField}>
          <Button variant="ghost" size="sm" onClick={() => setDialog({ mode: 'add' })}>
            <Plus size={14} aria-hidden="true" /> Add field
          </Button>
        </div>
      )}
      <FieldDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        initial={dialog?.mode === 'edit' ? dialog.initial : undefined}
        onSave={save}
      />
    </>
  )
}

function FieldMenu({
  entity,
  field,
  onEdit,
}: {
  entity: Entity
  field: Field
  onEdit: () => void
}) {
  const { perform } = useActions()
  const store = useWorkspaceStore()
  const i = entity.fields.findIndex((f) => f.id === field.id)
  const move = (to: number) =>
    perform('Move field', (ctx, d) => moveField(d!, entity.id, field.id, to, ctx))

  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          className={styles.fieldMenu}
          aria-label={`Options for ${field.label}`}
        >
          <Ellipsis size={14} />
        </button>
      }
      items={[
        {
          label: field.kind === 'select' ? 'Rename or edit choices' : 'Rename',
          icon: Pencil,
          opensDialog: true,
          onSelect: onEdit,
        },
        ...(i > 0 ? [{ label: 'Move up', icon: ArrowUp, onSelect: () => move(i - 1) }] : []),
        ...(i < entity.fields.length - 1
          ? [{ label: 'Move down', icon: ArrowDown, onSelect: () => move(i + 1) }]
          : []),
        {
          label: 'Remove field',
          icon: Trash2,
          danger: true,
          onSelect: () => {
            perform(`Remove ${field.label}`, (ctx, d) => removeField(d!, entity.id, field.id, ctx))
            toast(`Removed “${field.label}”`, {
              action: { label: 'Undo', run: () => store.getState().undo() },
            })
          },
        },
      ]}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Aside cards                                                         */
/* ------------------------------------------------------------------ */

export function Card({
  title,
  children,
  action,
}: {
  title: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  const id = `card-${title.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <section className={styles.card} aria-labelledby={id}>
      <header className={styles.cardHeader}>
        <h2 id={id} className={styles.cardTitle}>
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  )
}

export function ConnectionsCard({
  doc,
  connections,
  title = 'Connections',
}: {
  doc: SpaceDoc
  connections: Connection[]
  title?: string
}) {
  const out = connections.filter((c) => c.direction === 'out')
  const incoming = connections.filter((c) => c.direction === 'in')
  return (
    <Card title={title}>
      {connections.length === 0 ? (
        <p className={styles.cardEmpty}>
          Nothing connected yet. Fields like “Part of” or “Leader” link entries together, and the
          link shows up on both entries automatically.
        </p>
      ) : (
        <>
          <ConnectionList doc={doc} title="Links to" items={out} />
          <ConnectionList doc={doc} title="Linked from" items={incoming} />
        </>
      )}
    </Card>
  )
}

function ConnectionList({
  doc,
  title,
  items,
}: {
  doc: SpaceDoc
  title: string
  items: Connection[]
}) {
  if (items.length === 0) return null
  return (
    <div className={styles.connGroup}>
      <h3 className={styles.connHeading}>{title}</h3>
      <ul className={styles.connList}>
        {items.map(({ link, other }) => (
          <li key={link.id}>
            <span className={styles.connKind}>{link.kind}</span>
            <EntryLink doc={doc} entity={other} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A link to an entry with its type icon in the type's colour. */
export function EntryLink({
  doc,
  entity,
  className,
}: {
  doc: SpaceDoc
  entity: Entity
  className?: string
}) {
  const t = doc.entityTypes[entity.typeId]
  return (
    <Link
      to={entryPath(doc, entity.id)}
      className={`${styles.entryLink} ${className ?? ''}`}
      style={catStyle(t?.color)}
    >
      <EntityIcon name={t?.icon ?? 'StickyNote'} size={14} />
      {entity.title || 'Untitled'}
    </Link>
  )
}

export function AboutCard({ doc, entity, type }: Pick<EntryProps, 'doc' | 'entity' | 'type'>) {
  return (
    <Card title="About this entry">
      <dl className={styles.about}>
        <div>
          <dt>Type</dt>
          <dd>
            <Link to={listPath(doc, entity)}>{typeName(type)}</Link>
          </dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{timeAgo(entity.createdAt)}</dd>
        </div>
        <div>
          <dt>Edited</dt>
          <dd>{timeAgo(entity.updatedAt)}</dd>
        </div>
      </dl>
    </Card>
  )
}

export function Eyebrow({ type }: { type: EntityType | undefined }) {
  return (
    <p className={styles.eyebrow}>
      <EntityIcon name={type?.icon ?? 'StickyNote'} size={14} />
      {typeName(type)}
    </p>
  )
}
