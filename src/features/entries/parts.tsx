/*
 * The building blocks every entry layout is assembled from. Layouts decide
 * arrangement and emphasis; these pieces own editing behaviour, so a title or
 * a field works identically whichever layout it appears in.
 */
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Ellipsis,
  FileText,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type RefObject,
  type HTMLAttributes,
} from 'react'
import { Link, useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { connectionsOf, fieldRefs, mentionedInWriting, type Connection } from '../../core/graph'
import { fieldSuggestions } from '../../core/fieldSuggestions'
import { mapsWithEntity } from '../../core/maps'
import { ownMapsOf } from '../../core/atlas'
import { mentionedIds, readText } from '../../core/mentions'
import { scenesWithEntity } from '../../core/plans'
import { appearancesOf, linkMentions } from '../../core/appearances'
import { isOutline } from '../../core/outline'
import { entityTypesInOrder } from '../../core/doc'
import {
  connectionRole,
  hierarchyRole,
  isHierarchy,
  GROUP_LABELS,
  relationGroup,
  type RelationGroup,
} from '../../core/relations'
import { displayValue } from './display'
import type { Entity, EntityType, Field } from '../../core/model/types'
import {
  addField,
  addLink,
  duplicateEntity,
  finishEntityTitle,
  moveField,
  removeField,
  removeLink,
  restoreEntity,
  trashEntity,
  updateEntity,
  updateField,
} from '../../core/ops'
import { useActions, useWorkspaceStore } from '../../state/react'
import type { ReactNode } from 'react'
import { Button } from '../../ui/Button'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { Menu } from '../../ui/Menu'
import { Panel } from '../../ui/Panel'
import { StoredImage } from '../../ui/ImageSlot'
import { AddRelationship } from './AddRelationship'
import { initials } from './display'
import { toast } from '../../ui/toast'
import { FieldDialog, type FieldDraft } from './FieldDialog'
import { FieldEditor } from './FieldEditor'
import { TagInput } from './TagInput'
import { MentionTextarea } from '../mentions/MentionTextarea'
import styles from './parts.module.css'
import { storiesOf } from '../../core/projectLinks'

export interface EntryProps {
  doc: SpaceDoc
  entity: Entity
  type: EntityType | undefined
  titleRef: RefObject<HTMLTextAreaElement | null>
  summaryRef: RefObject<HTMLTextAreaElement | null>
  connections: Connection[]
  /** Entries whose text @-mentions this one. */
  mentions: Entity[]
}

export const typeName = (type: EntityType | undefined) => type?.name ?? 'Entry'
export const listPath = (doc: SpaceDoc, entity: Entity) =>
  `/space/${doc.space.id}/type/${entity.typeId}`
export const entryPath = (doc: SpaceDoc, id: string) => `/space/${doc.space.id}/entry/${id}`
export const catStyle = (color: string | undefined) =>
  ({ '--cat': `var(--color-cat-${color ?? 'violet'})` }) as CSSProperties

/** Does this field have nothing in it yet? */
export function isEmptyField(doc: SpaceDoc, entity: Entity, f: Field): boolean {
  switch (f.kind) {
    case 'entityRef':
      return fieldRefs(doc, entity.id, f.id).length === 0
    case 'checkbox':
      return f.value !== true
    case 'outline':
      return !isOutline(f.value) || f.value.nodes.length === 0
    default:
      return displayValue(f) === ''
  }
}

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

  function duplicate() {
    const r = perform(`Duplicate ${name}`, (ctx, d) => duplicateEntity(d!, entity.id, ctx))
    if (!r) return
    navigate(`/space/${doc.space.id}/entry/${r.entity.id}`)
    toast(`Made a copy of “${entity.title || 'Untitled'}”`)
  }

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
        items={[
          { label: 'Duplicate', icon: Copy, onSelect: duplicate },
          { label: 'Move to trash', icon: Trash2, onSelect: moveToTrash, danger: true },
        ]}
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
    <MentionTextarea
      ref={titleRef}
      singleLine
      className={`${styles.title} ${className ?? ''}`}
      value={entity.title}
      aria-label={`${typeName(type)} name`}
      placeholder={`Untitled ${typeName(type).toLowerCase()}`}
      onChange={(stored) => {
        // Names stay plain text; an @-mention in a name becomes a connection
        // ("Call @Ana" → Ana shows in Connections, and the task on Ana's page).
        edit('Rename', 'title', {
          title: stored.replace(/@\[([^\]\n]*)\]\([A-Za-z0-9_-]+\)/g, '$1'),
        })
        for (const id of mentionedIds(stored)) {
          perform('Connect', (ctx, d) =>
            id === entity.id || connectionsOf(d!, entity.id).some((c) => c.other.id === id)
              ? []
              : addLink(d!, { fromId: entity.id, toId: id, kind: 'involves' }, ctx).patches,
          )
        }
      }}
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
    <MentionTextarea
      ref={summaryRef}
      className={`${styles.summary} ${className ?? ''}`}
      value={entity.summary}
      aria-label="Summary"
      placeholder={placeholder}
      onChange={(summary) => edit('Edit summary', 'summary', { summary })}
    />
  )
}

/**
 * Other names an entry goes by (D104). Typing "@Gran" in writing then finds
 * Wren, and the text keeps saying "Gran".
 */
export function AliasesEditor({ entity }: { entity: Entity }) {
  const edit = useEntityEdit(entity)
  return (
    <div className={styles.aliasRow}>
      <span className={styles.aliasLabel}>Also called</span>
      <TagInput
        label="Also called"
        tags={entity.aliases ?? []}
        placeholder="A nickname, title or short name…"
        onChange={(aliases) => edit('Edit other names', 'aliases', { aliases })}
      />
    </div>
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
 * Which empty fields the user has opened on this page. Shared by all field
 * groups of an entry, so a field added from one group opens in whichever
 * group it belongs to.
 */
export const RevealContext = createContext<{
  revealed: ReadonlySet<string>
  reveal: (id: string) => void
}>({ revealed: new Set(), reveal: () => {} })

export function RevealProvider({ children }: { children: React.ReactNode }) {
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set())
  const value = useMemo(
    () => ({ revealed, reveal: (id: string) => setRevealed((r) => new Set(r).add(id)) }),
    [revealed],
  )
  return <RevealContext.Provider value={value}>{children}</RevealContext.Provider>
}

/**
 * A group of fields, always shown the same way (D40): the field's name in a
 * quiet column on the left, its value on the right, a thin line between rows.
 * Short facts and long paragraphs look alike, so a page reads as one list.
 * `title` gives the group a heading in the same style as the page's other
 * blocks ("Details"). `variant` is kept for callers; it no longer changes the look.
 */
export function FieldList({
  doc,
  entity,
  fields,
  variant: _variant = 'rows',
  showAdd = false,
  sectionIdPrefix,
  title,
}: {
  title?: string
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
      // A second "Phone" goes right after the first.
      const same = entity.fields
        .map((f) => f.label.toLowerCase())
        .lastIndexOf(draft.label.toLowerCase())
      const added = perform('Add field', (ctx, d) =>
        addField(d!, entity.id, { ...draft, ...(same >= 0 ? { index: same + 1 } : {}) }, ctx),
      )
      if (added) reveal(added.field.id) // a new field opens, ready to fill in
    }
  }

  // Calm pages: filled fields show; empty ones fold into a row of "+ Label"
  // chips. Clicking a chip opens that field (it stays open while you're here).
  const { revealed, reveal: revealShared } = useContext(RevealContext)
  const [focusId, setFocusId] = useState<string | null>(null)
  const shown = fields.filter((f) => revealed.has(f.id) || !isEmptyField(doc, entity, f))
  const hidden = fields.filter((f) => !shown.includes(f))

  useEffect(() => {
    if (!focusId) return
    const row = document.getElementById(`field-${focusId}`)
    const target = row?.querySelector<HTMLElement>(
      '[aria-labelledby], textarea, input, select, button:not([aria-label^="Options"])',
    )
    target?.focus()
    setFocusId(null)
  }, [focusId])

  function reveal(id: string) {
    revealShared(id)
    setFocusId(id)
  }

  if (title && shown.length === 0 && hidden.length === 0 && !showAdd) return null
  const content = (
    <>
      {shown.length > 0 && (
        <div className={styles.rows}>
          {shown.map((field) => {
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
            return (
              <div
                key={field.id}
                id={`field-${field.id}`}
                className={styles.row}
                data-section-id={
                  sectionIdPrefix && isSection(field) ? `${sectionIdPrefix}-${field.id}` : undefined
                }
              >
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
      {(hidden.length > 0 || showAdd) && (
        <div className={styles.chips} aria-label="More fields">
          {hidden.map((f) => (
            <button key={f.id} type="button" className={styles.chip} onClick={() => reveal(f.id)}>
              <Plus size={12} aria-hidden="true" /> {f.label}
            </button>
          ))}
          {showAdd && (
            <button
              type="button"
              className={`${styles.chip} ${styles.chipNew}`}
              onClick={() => setDialog({ mode: 'add' })}
            >
              <Plus size={12} aria-hidden="true" /> Add field
            </button>
          )}
        </div>
      )}
      <FieldDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        initial={dialog?.mode === 'edit' ? dialog.initial : undefined}
        suggestions={fieldSuggestions(doc.entityTypes[entity.typeId]?.presetKey)}
        typeName={doc.entityTypes[entity.typeId]?.pluralName}
        onSave={save}
      />
    </>
  )
  return title ? (
    <Block title={title}>{content}</Block>
  ) : (
    <div className={styles.fieldGroup}>{content}</div>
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
/* Blocks: the parts of a page's main sheet (docs/DESIGN-SYSTEM.md)    */
/* ------------------------------------------------------------------ */

/** One part of the main sheet — a heading, then content; a line separates blocks. */
export function Block({
  title,
  count,
  action,
  children,
  className,
  ...rest
}: {
  title?: string
  count?: number
  action?: ReactNode
  children: ReactNode
  className?: string
} & Omit<HTMLAttributes<HTMLElement>, 'title' | 'children' | 'className'>) {
  return (
    <section {...rest} className={`${styles.block} ${className ?? ''}`} aria-label={title}>
      {(title || action) && (
        <header className={styles.blockHead}>
          {title && <h2 className={styles.blockTitle}>{title}</h2>}
          {count !== undefined && count > 0 && <span className={styles.blockCount}>{count}</span>}
          {action && <div className={styles.blockAction}>{action}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Side panels, always in this order: Connections → extras →           */
/* Mentioned in → About                                                */
/* ------------------------------------------------------------------ */

const PEOPLE_ORDER: RelationGroup[] = ['family', 'friends', 'work', 'other']

/**
 * What this entry is connected to, as tidy rows: avatar · name · what they
 * are to it. People group by Family / Friends / Work; everything else by the
 * kind of entry. Long lists scroll inside the panel.
 */
export function ConnectionsPanel({
  doc,
  entity,
  connections,
  title,
  empty,
}: {
  doc: SpaceDoc
  entity: Entity
  connections: Connection[]
  title?: string
  empty?: string
}) {
  // Research & planning entries read as connections ("part of", "contains");
  // people (and everything in a story world) as roles ("mentor", "doctor").
  const personish = (e: Entity) =>
    ['person', 'character'].includes(doc.entityTypes[e.typeId]?.presetKey ?? '')
  const ideas = (other: Entity) =>
    (doc.space.kind ?? 'story') !== 'story' && !(personish(entity) && personish(other))

  const { perform, undo } = useActions()
  const type = doc.entityTypes[entity.typeId]
  const isPerson = type?.presetKey === 'person'
  const heading =
    title ??
    (isPerson && connections.every((c) => personish(c.other))
      ? 'People in their life'
      : 'Connections')

  // A person's people go under family, friends and work; their tasks, projects
  // and ideas under their own names, not "Other" (E5, D94).
  const byType = (items: Connection[]) =>
    entityTypesInOrder(doc).map((t) => ({
      key: t.id,
      label: t.pluralName,
      items: items.filter((c) => c.other.typeId === t.id),
    }))
  const groups: Array<{ key: string; label: string; items: Connection[] }> = isPerson
    ? [
        ...PEOPLE_ORDER.map((g) => ({
          key: g,
          label: GROUP_LABELS[g],
          items: connections.filter((c) => personish(c.other) && relationGroup(c.link.kind) === g),
        })),
        ...byType(connections.filter((c) => !personish(c.other))),
      ]
    : byType(connections)
  const shown = groups.filter((g) => g.items.length > 0)

  const roleText = ({ link, other, direction }: Connection) =>
    // A member's role or rank, as written on the group's roster (G2, D93).
    /member/i.test(link.kind) && link.notes.trim()
      ? link.notes.trim()
      : // Same-kind "part of" is a hierarchy: "sub-topic" / "parent topic".
        isHierarchy(link.kind, other.typeId === entity.typeId) && type
        ? hierarchyRole(direction, type.name)
        : link.fieldId && !ideas(other)
          ? link.kind // a field pointing at them ("Leader", "Part of")
          : connectionRole(link.kind, direction, entity.title, link.directed, ideas(other))

  const row = (c: Connection, withRole: boolean) => {
    const { link, other } = c
    return (
      <li key={link.id} className={styles.connRow}>
        <span className={styles.connAvatar} aria-hidden="true">
          <StoredImage id={other.imageIds[0]} alt="" fallback={<>{initials(other.title)}</>} />
        </span>
        <EntryLink doc={doc} entity={other} className={styles.connName} />
        {withRole && <span className={styles.connRole}>{roleText(c)}</span>}
        {!link.fieldId && (
          <button
            type="button"
            className={styles.connRemove}
            aria-label={`Remove ${other.title} (${link.kind})`}
            onClick={() => {
              perform('Remove connection', (_ctx, d) => removeLink(d!, link.id))
              toast(`Removed ${other.title || 'connection'}`, {
                action: { label: 'Undo', run: () => undo() },
              })
            }}
          >
            <X size={13} />
          </button>
        )}
      </li>
    )
  }

  return (
    <Card title={heading} action={<AddRelationship doc={doc} entity={entity} />}>
      {connections.length === 0 ? (
        <p className={styles.cardEmpty}>
          {empty ??
            (isPerson
              ? 'Connect family, friends and people from work — use “Add”. They’ll show here, and this person shows on theirs.'
              : 'Nothing connected yet. Use “Add”, or type @ in any text to mention another entry — it shows on both pages.')}
        </p>
      ) : (
        <div className={styles.connScroll}>
          {shown.map((g) => (
            <div key={g.key} className={styles.connGroup}>
              {(shown.length > 1 || isPerson) && <h3 className={styles.connHeading}>{g.label}</h3>}
              <ul className={styles.connRows}>
                {/* One row per entry, always; grouping by reason is the map's job. */}
                {g.items.map((c) => row(c, true))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Entries and writing whose text @-mentions this one (only shown when there are some). */
export function MentionsPanel({
  doc,
  mentions,
  entityId,
  mentioning = [],
}: {
  doc: SpaceDoc
  mentions: Entity[]
  entityId?: string
  /** Entries this one's own text mentions (N1, D93). */
  mentioning?: Entity[]
}) {
  const writing = entityId ? mentionedInWriting(doc, entityId) : []
  if (mentions.length === 0 && writing.length === 0 && mentioning.length === 0) return null
  const groups = [mentioning, writing, mentions].filter((g) => g.length > 0).length
  return (
    <Card title={mentioning.length > 0 ? 'Mentions' : 'Mentioned in'}>
      <div className={styles.connScroll}>
        {mentioning.length > 0 && (
          <div className={styles.connGroup}>
            {groups > 1 && <h3 className={styles.connHeading}>This mentions</h3>}
            <ul className={styles.connList}>
              {mentioning.map((e) => (
                <li key={e.id}>
                  <EntryLink doc={doc} entity={e} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {writing.length > 0 && (
          <div className={styles.connGroup}>
            {groups > 1 && <h3 className={styles.connHeading}>Writing</h3>}
            <ul className={styles.connList}>
              {writing.map(({ document: d, count }) => (
                <li key={d.id}>
                  <Link
                    to={`/space/${doc.space.id}/write/${d.id}`}
                    className={styles.entryLink}
                    title={`Mentioned ${count === 1 ? 'once' : `${count} times`}`}
                  >
                    <FileText size={14} aria-hidden="true" />
                    {d.title || 'Untitled'}
                    {count > 1 && <span className={styles.connKind}> ×{count}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {mentions.length > 0 && <MentionList doc={doc} entries={mentions} heading={groups > 1} />}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Aside cards                                                         */
/* ------------------------------------------------------------------ */

/** Side sections on entry pages use the same Panel as the dashboard. */
export function Card({
  title,
  children,
  action,
}: {
  title: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <Panel title={title} action={action}>
      {children}
    </Panel>
  )
}

export function ConnectionsCard({
  doc,
  connections,
  mentions = [],
  title = 'Connections',
}: {
  doc: SpaceDoc
  connections: Connection[]
  mentions?: Entity[]
  title?: string
}) {
  const out = connections.filter((c) => c.direction === 'out')
  const incoming = connections.filter((c) => c.direction === 'in')
  const linked = new Set(connections.map((c) => c.other.id))
  const mentionOnly = mentions.filter((m) => !linked.has(m.id))
  return (
    <Card title={title}>
      {connections.length === 0 && mentionOnly.length === 0 ? (
        <p className={styles.cardEmpty}>
          Nothing connected yet. Type @ in any note or description to mention another entry — the
          link shows up on both pages automatically.
        </p>
      ) : (
        <>
          <ConnectionList doc={doc} title="Links to" items={out} />
          <ConnectionList doc={doc} title="Linked from" items={incoming} />
          <MentionList doc={doc} entries={mentionOnly} />
        </>
      )}
    </Card>
  )
}

/** "Mentioned in": entries whose text @-mentions this one. */
export function MentionList({
  doc,
  entries,
  heading = true,
}: {
  doc: SpaceDoc
  entries: Entity[]
  heading?: boolean
}) {
  if (entries.length === 0) return null
  return (
    <div className={styles.connGroup}>
      {heading && <h3 className={styles.connHeading}>Mentioned in</h3>}
      <ul className={styles.connList}>
        {entries.map((e) => (
          <li key={e.id}>
            <EntryLink doc={doc} entity={e} />
          </li>
        ))}
      </ul>
    </div>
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

/** A quiet line of facts about the entry — and, with stories, which one it belongs to. */
export function AboutCard({ doc, entity, type }: Pick<EntryProps, 'doc' | 'entity' | 'type'>) {
  const { perform } = useActions()
  const stories = storiesOf(doc)
  return (
    <Card title="About">
      <div className={styles.aboutBox}>
        {stories.length > 0 && (
          <label className={styles.belongs}>
            <span>Belongs to</span>
            <select
              value={entity.containerId}
              onChange={(e) =>
                perform('Move to story', (ctx, d) =>
                  updateEntity(d!, entity.id, { containerId: e.target.value }, ctx),
                )
              }
            >
              <option value={doc.space.id}>Shared world</option>
              {stories.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || 'Untitled story'}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className={styles.about}>
          <Link to={listPath(doc, entity)}>{typeName(type)}</Link> · created{' '}
          {timeAgo(entity.createdAt)} · edited {timeAgo(entity.updatedAt)}
        </p>
        <OnMaps doc={doc} entity={entity} />
      </div>
    </Card>
  )
}

/** The scenes (in each story's plan) this entry takes part in. */
export function ScenesCard({ doc, entity }: Pick<EntryProps, 'doc' | 'entity'>) {
  const found = scenesWithEntity(doc, entity.id)
  if (found.length === 0) return null
  const byStory = new Map<string, typeof found>()
  for (const f of found) byStory.set(f.project.id, [...(byStory.get(f.project.id) ?? []), f])
  return (
    <Card title={`Scenes · ${found.length}`}>
      {[...byStory.values()].map((list) => (
        <div key={list[0]!.project.id} className={styles.connGroup}>
          {byStory.size > 1 && (
            <h3 className={styles.connHeading}>{list[0]!.project.title || 'Untitled story'}</h3>
          )}
          <ul className={styles.connList}>
            {list.map(({ project, ref }) => (
              <li key={ref.scene.id}>
                <Link
                  className={styles.sceneLink}
                  to={`/space/${doc.space.id}/story/${project.id}?scene=${ref.scene.id}`}
                >
                  <span className={styles.sceneNumber}>{ref.number}</span>
                  {readText(ref.scene.text).trim() || 'Untitled scene'}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Card>
  )
}

/**
 * Where this entry turns up in each story's writing: how often, in how many
 * chapters, and the last scene it's in. Names written as plain text can be
 * turned into @-mentions in one step.
 */
export function ManuscriptCard({ doc, entity }: Pick<EntryProps, 'doc' | 'entity'>) {
  const { perform, undo } = useActions()
  const found = useMemo(() => appearancesOf(doc, entity.id), [doc, entity.id])
  if (found.length === 0) return null
  const name = entity.title || 'This entry'
  const link = (storyId: string, n: number) => {
    const changed = perform('Link mentions', (ctx, d) => linkMentions(d!, entity.id, ctx, storyId))
    if (!changed || changed.length === 0) return
    toast(`Linked ${plural(n, 'mention')} of ${name}.`, {
      action: { label: 'Undo', run: () => undo() },
    })
  }
  return (
    <Card title="In the manuscript">
      {found.map((a) => {
        const unit = a.lastSeen?.chapter
        return (
          <div key={a.story.id} className={styles.connGroup}>
            {found.length > 1 && (
              <h3 className={styles.connHeading}>{a.story.title || 'Untitled story'}</h3>
            )}
            <p className={`${styles.about} ${styles.seenSummary}`}>
              {plural(a.total, 'mention')}
              {a.chapters > 1 || unit ? ` in ${plural(a.chapters, 'chapter')}` : ''}
              {unit ? `; last seen in ${unit}` : ''}.
            </p>
            <ul className={styles.connList}>
              {a.scenes.map(({ ref, found: f }) => (
                <li key={ref.scene.id}>
                  <Link
                    className={styles.sceneLink}
                    to={`/space/${doc.space.id}/story/${a.story.id}?scene=${ref.scene.id}`}
                  >
                    <span className={styles.sceneNumber}>{ref.number}</span>
                    {readText(ref.scene.text).trim() || 'Untitled scene'}
                    <span className={styles.sceneNumber}>×{f.mentions + f.plain}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {a.plain > 0 && (
              <div className={styles.linkThese}>
                <span>{plural(a.plain, 'time')} written without a link.</span>
                <Button size="sm" variant="secondary" onClick={() => link(a.story.id, a.plain)}>
                  Link these
                </Button>
              </div>
            )}
          </div>
        )
      })}
    </Card>
  )
}

/** The maps this entry has been placed on. */
function OnMaps({ doc, entity }: Pick<EntryProps, 'doc' | 'entity'>) {
  // Its own drawn map (a town's map, opened from the town on the region map), then maps it's on.
  const own = ownMapsOf(doc, entity.id)
  const ownIds = new Set(own.map((m) => m.id))
  const maps = mapsWithEntity(doc, entity.id).filter((m) => !ownIds.has(m.id))
  if (maps.length === 0 && own.length === 0) return null
  const link = (m: (typeof maps)[number], i: number) => (
    <span key={m.id}>
      {i > 0 && ', '}
      <Link to={`/space/${doc.space.id}/map/${m.id}`}>{m.title || 'Untitled map'}</Link>
    </span>
  )
  return (
    <>
      {own.length > 0 && (
        <p className={styles.about}>
          {own.length === 1 ? 'Its own map' : 'Its own maps'}: {own.map(link)}
        </p>
      )}
      {maps.length > 0 && (
        <p className={styles.about}>
          On {maps.length === 1 ? 'a map' : 'maps'}: {maps.map(link)}
        </p>
      )}
    </>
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
