import { ArrowDown, ArrowLeft, ArrowUp, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { connectionsOf, type Connection } from '../../core/graph'
import type { Entity, Field } from '../../core/model/types'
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
import { useActions, useWorkspace, useWorkspaceStore } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { NotFound } from '../space/SpaceLayout'
import { FieldDialog, type FieldDraft } from './FieldDialog'
import { FieldEditor } from './FieldEditor'
import { TagInput } from './TagInput'
import styles from './EntryPage.module.css'

/** One entry's page: an editorial profile where everything is editable in place. */
export function EntryPage() {
  const { entryId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const entity = doc.entities[entryId]

  if (!entity || entity.deletedAt !== undefined) {
    return (
      <NotFound
        title={entity ? 'This entry is in the trash' : 'This entry couldn’t be found'}
        body={entity ? 'Restore it from the trash to see it again.' : 'It may have been deleted.'}
        to={`/space/${doc.space.id}`}
        back={`Back to ${doc.space.title}`}
      />
    )
  }
  // Keyed so local editing state resets when moving between entries.
  return <EntryView key={entity.id} doc={doc} entity={entity} />
}

function EntryView({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const type = doc.entityTypes[entity.typeId]
  const { perform } = useActions()
  const store = useWorkspaceStore()
  const navigate = useNavigate()
  const location = useLocation()
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const summaryRef = useRef<HTMLTextAreaElement>(null)
  const [fieldDialog, setFieldDialog] = useState<
    { mode: 'add' } | { mode: 'edit'; field: Field; initial: FieldDraft } | null
  >(null)

  const typeName = type?.name ?? 'Entry'
  const listPath = `/space/${doc.space.id}/type/${entity.typeId}`

  // A brand-new entry opens with its title selected, ready to type over.
  useEffect(() => {
    if ((location.state as { isNew?: boolean } | null)?.isNew) {
      titleRef.current?.focus()
      titleRef.current?.select()
      navigate('.', { replace: true, state: null })
    }
  }, [location.state, navigate])

  const edit = (label: string, key: string, changes: Parameters<typeof updateEntity>[2]) =>
    perform(label, (ctx, d) => updateEntity(d!, entity.id, changes, ctx), {
      coalesceKey: `${key}:${entity.id}`,
    })

  function moveToTrash() {
    perform(`Delete ${typeName.toLowerCase()}`, (ctx, d) => trashEntity(d!, entity.id, ctx))
    navigate(listPath)
    toast(`Moved “${entity.title || 'Untitled'}” to the trash`, {
      action: {
        label: 'Undo',
        run: () =>
          perform(`Restore ${typeName.toLowerCase()}`, (ctx) => {
            const d = store.getState().doc
            return d?.entities[entity.id] ? restoreEntity(d, entity.id, ctx) : []
          }),
      },
    })
  }

  function saveField(draft: FieldDraft) {
    if (fieldDialog?.mode === 'edit') {
      const { field } = fieldDialog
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

  function deleteField(field: Field) {
    perform(`Remove ${field.label}`, (ctx, d) => removeField(d!, entity.id, field.id, ctx))
    toast(`Removed “${field.label}”`, {
      action: { label: 'Undo', run: () => store.getState().undo() },
    })
  }

  const connections = useMemo(() => connectionsOf(doc, entity.id), [doc, entity.id])

  return (
    <article
      className={styles.page}
      style={{ '--cat': `var(--color-cat-${type?.color ?? 'violet'})` } as CSSProperties}
    >
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link to={listPath} className={styles.back} aria-label={`Back to ${type?.pluralName}`}>
          <ArrowLeft size={16} />
        </Link>
        <Link to={listPath}>{type?.pluralName ?? 'Entries'}</Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page" className={styles.crumbCurrent}>
          {entity.title || 'Untitled'}
        </span>
        <span className={styles.crumbSpacer} />
        <Menu
          trigger={
            <Button variant="ghost" size="sm" iconOnly aria-label="Entry options">
              <Ellipsis size={16} />
            </Button>
          }
          items={[{ label: 'Move to trash', icon: Trash2, onSelect: moveToTrash, danger: true }]}
        />
      </nav>

      <div className={styles.layout}>
        <div className={styles.main}>
          <p className={styles.eyebrow}>
            <EntityIcon name={type?.icon ?? 'StickyNote'} size={14} />
            {typeName}
          </p>

          <AutoTextarea
            ref={titleRef}
            singleLine
            className={styles.title}
            value={entity.title}
            aria-label={`${typeName} name`}
            placeholder={`Untitled ${typeName.toLowerCase()}`}
            onChange={(title) => edit('Rename', 'title', { title })}
            onEnter={() => summaryRef.current?.focus()}
            onBlur={() =>
              perform('Rename', (ctx, d) => finishEntityTitle(d!, entity.id, ctx), {
                coalesceKey: `title:${entity.id}`,
              })
            }
          />

          <AutoTextarea
            ref={summaryRef}
            className={styles.summary}
            value={entity.summary}
            aria-label="Summary"
            placeholder="Add a one-line summary…"
            onChange={(summary) => edit('Edit summary', 'summary', { summary })}
          />

          <div className={styles.tagRow}>
            <TagInput
              label="Tags"
              tags={entity.tags}
              onChange={(tags) => edit('Edit tags', 'tags', { tags })}
            />
          </div>

          <section aria-label="Fields" className={styles.fields}>
            {entity.fields.map((field, i) => {
              const labelId = `label-${field.id}`
              return (
                <div key={field.id} className={styles.fieldRow}>
                  <div className={styles.fieldLabel}>
                    <span id={labelId}>{field.label}</span>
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
                          onSelect: () =>
                            setFieldDialog({
                              mode: 'edit',
                              field,
                              initial: {
                                label: field.label,
                                kind: field.kind,
                                ...(field.options ? { options: field.options } : {}),
                              },
                            }),
                        },
                        ...(i > 0
                          ? [
                              {
                                label: 'Move up',
                                icon: ArrowUp,
                                onSelect: () =>
                                  perform('Move field', (ctx, d) =>
                                    moveField(d!, entity.id, field.id, i - 1, ctx),
                                  ),
                              },
                            ]
                          : []),
                        ...(i < entity.fields.length - 1
                          ? [
                              {
                                label: 'Move down',
                                icon: ArrowDown,
                                onSelect: () =>
                                  perform('Move field', (ctx, d) =>
                                    moveField(d!, entity.id, field.id, i + 1, ctx),
                                  ),
                              },
                            ]
                          : []),
                        {
                          label: 'Remove field',
                          icon: Trash2,
                          danger: true,
                          onSelect: () => deleteField(field),
                        },
                      ]}
                    />
                  </div>
                  <div className={styles.fieldValue}>
                    <FieldEditor doc={doc} entity={entity} field={field} labelId={labelId} />
                  </div>
                </div>
              )
            })}
            <div className={styles.addField}>
              <Button variant="ghost" size="sm" onClick={() => setFieldDialog({ mode: 'add' })}>
                <Plus size={14} aria-hidden="true" /> Add field
              </Button>
            </div>
          </section>
        </div>

        <aside className={styles.aside}>
          <Connections doc={doc} connections={connections} />
          <section className={styles.card} aria-labelledby="about-title">
            <h2 id="about-title" className={styles.cardTitle}>
              About this entry
            </h2>
            <dl className={styles.about}>
              <div>
                <dt>Type</dt>
                <dd>
                  <Link to={listPath}>{typeName}</Link>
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
          </section>
        </aside>
      </div>

      <FieldDialog
        open={fieldDialog !== null}
        onOpenChange={(o) => !o && setFieldDialog(null)}
        initial={fieldDialog?.mode === 'edit' ? fieldDialog.initial : undefined}
        onSave={saveField}
      />
    </article>
  )
}

function Connections({ doc, connections }: { doc: SpaceDoc; connections: Connection[] }) {
  const out = connections.filter((c) => c.direction === 'out')
  const incoming = connections.filter((c) => c.direction === 'in')

  return (
    <section className={styles.card} aria-labelledby="conn-title">
      <h2 id="conn-title" className={styles.cardTitle}>
        Connections
      </h2>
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
    </section>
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
        {items.map(({ link, other }) => {
          const t = doc.entityTypes[other.typeId]
          return (
            <li key={link.id}>
              <span className={styles.connKind}>{link.kind}</span>
              <Link
                to={`/space/${doc.space.id}/entry/${other.id}`}
                className={styles.connLink}
                style={{ '--cat': `var(--color-cat-${t?.color ?? 'violet'})` } as CSSProperties}
              >
                <EntityIcon name={t?.icon ?? 'StickyNote'} size={14} />
                {other.title || 'Untitled'}
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
