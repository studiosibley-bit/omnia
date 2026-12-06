/**
 * More about one object on a drawn map (D63): the entry it stands for, and its
 * details — category, description, notes, pictures, related entries and any
 * fields of your own.
 */
import { ExternalLink, ImagePlus, Link2, Map as MapIcon, Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { closerLook, createMapFor, itemName, linkedMapOf, setMapPlace } from '../../core/atlas'
import type { SpaceDoc } from '../../core/doc'
import type { ID, MapItem, MindMap } from '../../core/model/types'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { EntityIcon } from '../../ui/icons'
import { StoredImage } from '../../ui/ImageSlot'
import { ImageError, prepareImage } from '../../ui/images'
import { toast } from '../../ui/toast'
import { EntityPicker } from '../entries/EntityPicker'
import { assetOf } from './assets'
import { presetOf } from './strokes'
import styles from './Atlas.module.css'

type Set_ = (changes: Partial<MapItem>, label?: string, key?: string) => void

/** A small chip for an entry: its picture or icon and name; click to open it. */
export function EntryChip({ doc, id, onRemove }: { doc: SpaceDoc; id: ID; onRemove?: () => void }) {
  const navigate = useNavigate()
  const e = doc.entities[id]
  const type = e ? doc.entityTypes[e.typeId] : undefined
  const gone = !e || !!e.deletedAt
  return (
    <span className={styles.chip} data-gone={gone || undefined}>
      <button
        type="button"
        className={styles.chipMain}
        disabled={gone}
        title={gone ? 'This entry was deleted' : `Open ${e.title || 'Untitled'}`}
        onClick={() => navigate(`/space/${doc.space.id}/entry/${id}`)}
      >
        <span className={styles.entryAvatar} data-color={type?.color}>
          <StoredImage
            id={gone ? null : e.imageIds[0]}
            alt=""
            fallback={<EntityIcon name={type?.icon ?? 'StickyNote'} size={12} aria-hidden="true" />}
          />
        </span>
        <span className={styles.entryTitle}>{gone ? 'Deleted entry' : e.title || 'Untitled'}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          className={styles.chipRemove}
          aria-label={`Remove ${gone ? 'entry' : e.title || 'Untitled'}`}
          title="Remove"
          onClick={onRemove}
        >
          <X size={12} />
        </button>
      )}
    </span>
  )
}

/** Which entry an icon, line or area stands for — "this castle is Isendore". */
export function LinkedEntry({
  doc,
  m,
  locked,
  set,
}: {
  doc: SpaceDoc
  m: MapItem
  locked: boolean
  set: Set_
}) {
  return (
    <div className={styles.field}>
      <span>Stands for</span>
      {m.entityId ? (
        <span className={styles.chips}>
          <EntryChip
            doc={doc}
            id={m.entityId}
            onRemove={locked ? undefined : () => set({ entityId: null }, 'Unlink entry')}
          />
        </span>
      ) : (
        <EntityPicker
          doc={doc}
          exclude={new Set()}
          label="Link to an entry"
          onPick={(entityId) => set({ entityId }, 'Link entry')}
          trigger={
            <Button size="sm" variant="ghost" disabled={locked} className={styles.linkButton}>
              <Link2 size={14} aria-hidden="true" /> Link to an entry…
            </Button>
          }
        />
      )}
    </div>
  )
}

/** The entry an entry marker shows: its kind, name, summary and a way to open it. */
export function EntryHeader({ doc, m }: { doc: SpaceDoc; m: MapItem }) {
  const navigate = useNavigate()
  const e = m.entityId ? doc.entities[m.entityId] : undefined
  const type = e ? doc.entityTypes[e.typeId] : undefined
  if (!e || e.deletedAt)
    return (
      <>
        <p className={styles.propKind}>Entry</p>
        <h2 className={styles.propTitle}>Deleted entry</h2>
        <p className={styles.hint}>
          The entry this marker showed was deleted. Restore it from Trash, or delete the marker.
        </p>
      </>
    )
  const summary = e.summary?.trim()
  return (
    <>
      <p className={styles.propKind}>{type?.name ?? 'Entry'}</p>
      <div className={styles.entryHead}>
        <span className={styles.entryAvatarLarge} data-color={type?.color}>
          <StoredImage
            id={e.imageIds[0]}
            alt=""
            fallback={<EntityIcon name={type?.icon ?? 'StickyNote'} size={20} aria-hidden="true" />}
          />
        </span>
        <h2 className={styles.propTitle}>{e.title || 'Untitled'}</h2>
      </div>
      {summary && <p className={styles.summary}>{summary}</p>}
      <Button
        size="sm"
        variant="secondary"
        onClick={() => navigate(`/space/${doc.space.id}/entry/${e.id}`)}
      >
        <ExternalLink size={14} aria-hidden="true" /> Open {type?.name.toLowerCase() ?? 'entry'}
      </Button>
      <p className={styles.hint}>
        Its name and picture come from the entry, so they stay up to date. Double-click it on the
        map to open it.
      </p>
    </>
  )
}

/** Category, description, notes, pictures, related entries and custom fields. */
export function ItemDetails({
  doc,
  m,
  locked,
  set,
}: {
  doc: SpaceDoc
  m: MapItem
  locked: boolean
  set: Set_
}) {
  const { perform, saveImage } = useActions()
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const filled =
    !!m.category ||
    !!m.description ||
    !!m.notes ||
    !!m.imageIds?.length ||
    !!m.related?.length ||
    !!m.fields?.length
  const categories = [
    ...new Set(
      Object.values(doc.mapItems)
        .filter((o) => o.mapId === m.mapId && !o.deletedAt && o.category)
        .map((o) => o.category!),
    ),
  ].sort()
  const images = m.imageIds ?? []
  const related = m.related ?? []
  const fields = m.fields ?? []

  async function addPictures(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const added: ID[] = []
    for (const f of Array.from(files)) {
      try {
        added.push(await saveImage(doc.space.id, await prepareImage(f, 1800)))
      } catch (err) {
        toast(err instanceof ImageError ? err.message : `“${f.name}” couldn’t be added.`, {
          tone: 'error',
        })
      }
    }
    setBusy(false)
    if (file.current) file.current.value = ''
    if (added.length)
      set({ imageIds: [...images, ...added] }, added.length > 1 ? 'Add pictures' : 'Add picture')
  }

  const setField = (id: ID, change: { label?: string; value?: string }) =>
    set(
      { fields: fields.map((f) => (f.id === id ? { ...f, ...change } : f)) },
      'Edit field',
      `atlas-field:${m.id}:${id}`,
    )

  return (
    <details className={styles.details} open={filled || undefined} key={m.id}>
      <summary>Details</summary>
      <div className={styles.detailsBody}>
        <label className={styles.field}>
          <span>Category</span>
          <input
            className={styles.input}
            value={m.category ?? ''}
            disabled={locked}
            list={`cats-${m.mapId}`}
            placeholder="e.g. Inn, Ruin, Battle site"
            onChange={(e) => set({ category: e.target.value }, 'Category', `atlas-cat:${m.id}`)}
          />
          <datalist id={`cats-${m.mapId}`}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className={styles.field}>
          <span>Description</span>
          <AutoTextarea
            className={styles.input}
            value={m.description ?? ''}
            disabled={locked}
            placeholder="What it is, what it looks like…"
            aria-label="Description"
            onChange={(description) => set({ description }, 'Describe', `atlas-desc:${m.id}`)}
          />
        </label>
        <label className={styles.field}>
          <span>Notes</span>
          <AutoTextarea
            className={styles.input}
            value={m.notes ?? ''}
            disabled={locked}
            placeholder="Secrets, history, what happens here…"
            aria-label="Notes"
            onChange={(notes) => set({ notes }, 'Notes', `atlas-notes:${m.id}`)}
          />
        </label>

        <div className={styles.field}>
          <span>Pictures</span>
          {images.length > 0 && (
            <ul className={styles.thumbs}>
              {images.map((id) => (
                <li key={id}>
                  <StoredImage id={id} alt="" fallback={null} />
                  {!locked && (
                    <button
                      type="button"
                      className={styles.thumbRemove}
                      aria-label="Remove picture"
                      title="Remove picture"
                      onClick={() =>
                        set({ imageIds: images.filter((x) => x !== id) }, 'Remove picture')
                      }
                    >
                      <X size={12} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <input
            ref={file}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="visually-hidden"
            tabIndex={-1}
            aria-label="Choose pictures"
            onChange={(e) => void addPictures(e.target.files)}
          />
          <Button
            size="sm"
            variant="ghost"
            className={styles.linkButton}
            disabled={locked || busy}
            onClick={() => file.current?.click()}
          >
            <ImagePlus size={14} aria-hidden="true" /> {busy ? 'Adding…' : 'Add pictures'}
          </Button>
        </div>

        <div className={styles.field}>
          <span>Related entries</span>
          {related.length > 0 && (
            <span className={styles.chips}>
              {related.map((id) => (
                <EntryChip
                  key={id}
                  doc={doc}
                  id={id}
                  onRemove={
                    locked
                      ? undefined
                      : () => set({ related: related.filter((x) => x !== id) }, 'Remove related')
                  }
                />
              ))}
            </span>
          )}
          <EntityPicker
            doc={doc}
            exclude={new Set([...related, ...(m.entityId ? [m.entityId] : [])])}
            label="Add a related entry"
            onPick={(id) => set({ related: [...related, id] }, 'Add related')}
            trigger={
              <Button size="sm" variant="ghost" disabled={locked} className={styles.linkButton}>
                <Plus size={14} aria-hidden="true" /> Add related entry
              </Button>
            }
          />
        </div>

        <div className={styles.field}>
          <span>Your own fields</span>
          {fields.map((f) => (
            <div key={f.id} className={styles.customField}>
              <input
                className={styles.input}
                value={f.label}
                disabled={locked}
                placeholder="Field"
                aria-label="Field name"
                onChange={(e) => setField(f.id, { label: e.target.value })}
              />
              <input
                className={styles.input}
                value={f.value}
                disabled={locked}
                placeholder="Value"
                aria-label={`${f.label || 'Field'} value`}
                onChange={(e) => setField(f.id, { value: e.target.value })}
              />
              {!locked && (
                <button
                  type="button"
                  className={styles.fieldRemove}
                  aria-label={`Remove ${f.label || 'field'}`}
                  title="Remove field"
                  onClick={() =>
                    set({ fields: fields.filter((x) => x.id !== f.id) }, 'Remove field')
                  }
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className={styles.linkButton}
            disabled={locked}
            onClick={() =>
              perform('Add field', (ctx, d) => [
                {
                  table: 'mapItems' as const,
                  id: m.id,
                  before: d!.mapItems[m.id]!,
                  after: {
                    ...d!.mapItems[m.id]!,
                    fields: [...fields, { id: ctx.newId(), label: '', value: '' }],
                    updatedAt: ctx.now(),
                  },
                },
              ])
            }
          >
            <Plus size={14} aria-hidden="true" /> Add a field
          </Button>
        </div>
      </div>
    </details>
  )
}

/**
 * A map this object opens into (D65): a town on the region map opens the
 * town's own map. Make a new one named after it, or choose one you have.
 */
export function OpensMap({
  doc,
  m,
  locked,
  set,
}: {
  doc: SpaceDoc
  m: MapItem
  locked: boolean
  set: Set_
}) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const target = linkedMapOf(doc, m)
  const here = doc.maps[m.mapId]
  const others = Object.values(doc.maps)
    .filter((x) => !x.deletedAt && x.atlas && x.id !== m.mapId)
    .sort((a, b) => a.title.localeCompare(b.title))
  const open = (id: ID) => navigate(`/space/${doc.space.id}/map/${id}`)
  return (
    <div className={styles.field}>
      <span>Opens a map</span>
      {target ? (
        <span className={styles.chips}>
          <span className={styles.chip}>
            <button
              type="button"
              className={styles.chipMain}
              title={`Open ${target.title || 'Untitled map'}`}
              onClick={() => open(target.id)}
            >
              <span className={styles.entryAvatar}>
                <MapIcon size={12} aria-hidden="true" />
              </span>
              <span className={styles.entryTitle}>{target.title || 'Untitled map'}</span>
            </button>
            {!locked && (
              <button
                type="button"
                className={styles.chipRemove}
                aria-label="Stop opening this map"
                title="Stop opening this map (the map itself stays)"
                onClick={() => set({ linkMapId: null }, 'Unlink map')}
              >
                <X size={12} />
              </button>
            )}
          </span>
        </span>
      ) : (
        <>
          <Button
            size="sm"
            variant="ghost"
            className={styles.linkButton}
            disabled={locked}
            onClick={() => {
              // Unnamed, it's named for what it is ("House", "Forest"), not "Untitled" (M6).
              const name =
                itemName(doc, m) ||
                assetOf(m.asset)?.label ||
                presetOf(m.asset)?.label ||
                'Untitled place'
              const r = perform(`Make a map of ${name}`, (ctx, d) =>
                createMapFor(
                  d!,
                  m.id,
                  { title: name, look: closerLook(here?.atlas?.look ?? 'illustrated', m) },
                  ctx,
                ),
              )
              if (r) open(r.map.id)
            }}
          >
            <Plus size={14} aria-hidden="true" /> Make a map of it
          </Button>
          {others.length > 0 && (
            <select
              className={styles.input}
              value=""
              disabled={locked}
              aria-label="Open one of your maps"
              onChange={(e) => e.target.value && set({ linkMapId: e.target.value }, 'Link map')}
            >
              <option value="">Or open one of your maps…</option>
              {others.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title || 'Untitled map'}
                </option>
              ))}
            </select>
          )}
        </>
      )}
    </div>
  )
}

/** Which place a drawn map is of (L9, D80): shown on the place's own page. */
export function MapOfPlace({ doc, map }: { doc: SpaceDoc; map: MindMap }) {
  const { perform } = useActions()
  const placeTypes = new Set(
    Object.values(doc.entityTypes)
      .filter((t) => !t.deletedAt && (t.layout === 'place' || t.presetKey === 'location'))
      .map((t) => t.id),
  )
  const setPlace = (placeId: ID | null) =>
    perform(placeId ? 'Map of a place' : 'Unlink place', (ctx, d) =>
      setMapPlace(d!, map.id, placeId, ctx),
    )
  return (
    <div className={styles.field}>
      <span>Map of</span>
      {map.placeId ? (
        <span className={styles.chips}>
          <EntryChip doc={doc} id={map.placeId} onRemove={() => setPlace(null)} />
        </span>
      ) : (
        <EntityPicker
          doc={doc}
          exclude={new Set()}
          typeIds={placeTypes.size > 0 ? placeTypes : undefined}
          label="Which place is this a map of?"
          onPick={(id) => setPlace(id)}
          trigger={
            <Button size="sm" variant="ghost" className={styles.linkButton}>
              <Link2 size={14} aria-hidden="true" /> Choose a place…
            </Button>
          }
        />
      )}
    </div>
  )
}
