/**
 * A place's map (D59): its drawn maps (L9, D80), and a map picture — historical, or a scan — with
 * pins on it for places, events, people, or just a label. Choose what to pin,
 * then click where it goes; drag a pin to move it; click it to open it or take
 * it off. Places inside this one that aren't pinned yet are offered first.
 */
import { ImagePlus, MapPin, Plus, Trash2, Type, X } from 'lucide-react'
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { referrersByKey } from '../../core/fields'
import { newId } from '../../core/ids'
import type { Entity, ID, MapPin as Pin } from '../../core/model/types'
import { updateEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { StoredImage } from '../../ui/ImageSlot'
import { ImageError, prepareImage } from '../../ui/images'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { EntityPicker } from './EntityPicker'
import { PlaceDrawnMaps } from './PlaceDrawnMaps'
import { Block } from './parts'
import styles from './PinMap.module.css'

type Placing = { entityId?: ID; label?: string; name: string }

export function PinMap({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const { perform, saveImage, undo } = useActions()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [labeling, setLabeling] = useState(false)
  const [label, setLabel] = useState('')
  const [chosen, setChosen] = useState<ID | null>(null)
  const [drag, setDrag] = useState<{ id: ID; x: number; y: number } | null>(null)
  const pins = entity.pins ?? []
  const name = entity.title || 'this place'

  const savePins = (label: string, next: Pin[]) =>
    perform(label, (ctx, d) => updateEntity(d!, entity.id, { pins: next }, ctx))

  async function addMap(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const id = await saveImage(doc.space.id, await prepareImage(file, 2400))
      perform(entity.mapImageId ? 'Change map' : 'Add map', (ctx, d) =>
        updateEntity(d!, entity.id, { mapImageId: id }, ctx),
      )
    } catch (err) {
      toast(err instanceof ImageError ? err.message : 'That map couldn’t be added.', {
        tone: 'error',
      })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const at = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    }
  }

  const pinName = (p: Pin) => {
    if (p.entityId) {
      const e = doc.entities[p.entityId]
      return e && e.deletedAt === undefined ? e.title || 'Untitled' : 'Missing entry'
    }
    return p.label || 'Pin'
  }
  const pinColor = (p: Pin) => {
    const e = p.entityId ? doc.entities[p.entityId] : undefined
    const t = e ? doc.entityTypes[e.typeId] : undefined
    return t?.color ?? 'amber'
  }

  const pinned = new Set(pins.map((p) => p.entityId).filter(Boolean))
  const within = referrersByKey(doc, entity.id, 'partOf').filter((e) => !pinned.has(e.id))
  const selected = pins.find((p) => p.id === chosen)

  const file = (
    <input
      ref={input}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
      className="visually-hidden"
      tabIndex={-1}
      aria-label="Choose a map picture"
      onChange={(e) => void addMap(e.target.files?.[0])}
    />
  )

  if (!entity.mapImageId) {
    return (
      <Block title="Map">
        <PlaceDrawnMaps doc={doc} entity={entity} />
        <div
          className={styles.empty}
          onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void addMap(e.dataTransfer.files[0])
          }}
        >
          <MapPin size={22} aria-hidden="true" />
          <p>
            Or add a map picture of {name} — a historical map, a scan, a sketch — and pin places,
            events and people on it.
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <ImagePlus size={14} aria-hidden="true" /> {busy ? 'Adding…' : 'Add a map picture'}
          </Button>
          {file}
        </div>
      </Block>
    )
  }

  return (
    <Block
      title="Map"
      count={pins.length}
      action={
        <span className={styles.actions}>
          <EntityPicker
            doc={doc}
            exclude={new Set([entity.id, ...(pinned as Set<ID>)])}
            label="Pin an entry"
            onPick={(id) =>
              setPlacing({ entityId: id, name: doc.entities[id]?.title || 'Untitled' })
            }
            trigger={
              <Button size="sm" variant="ghost">
                <Plus size={14} aria-hidden="true" /> Pin
              </Button>
            }
          />
          <Button size="sm" variant="ghost" onClick={() => setLabeling(true)}>
            <Type size={14} aria-hidden="true" /> Label
          </Button>
          <Menu
            align="end"
            trigger={
              <Button size="sm" variant="ghost" aria-label="Map options">
                …
              </Button>
            }
            items={[
              {
                label: 'Change the map picture',
                icon: ImagePlus,
                onSelect: () => input.current?.click(),
              },
              {
                label: 'Remove the map',
                icon: Trash2,
                danger: true,
                onSelect: () => {
                  perform('Remove map', (ctx, d) =>
                    updateEntity(d!, entity.id, { mapImageId: null, pins: [] }, ctx),
                  )
                  toast('Map removed', { action: { label: 'Undo', run: () => undo() } })
                },
              },
            ]}
          />
        </span>
      }
    >
      <PlaceDrawnMaps doc={doc} entity={entity} />
      {file}
      {labeling && (
        <form
          className={styles.labelForm}
          onSubmit={(e) => {
            e.preventDefault()
            if (!label.trim()) return
            setPlacing({ label: label.trim(), name: label.trim() })
            setLabel('')
            setLabeling(false)
          }}
        >
          <input
            autoFocus
            value={label}
            placeholder="A label for the pin, e.g. The old bridge"
            aria-label="Pin label"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setLabeling(false)}
          />
          <Button size="sm" variant="primary" type="submit" disabled={!label.trim()}>
            Next: place it
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLabeling(false)}>
            Cancel
          </Button>
        </form>
      )}
      {placing ? (
        <p className={styles.hint} role="status">
          Click on the map where <strong>{placing.name}</strong> goes.{' '}
          <button type="button" className={styles.link} onClick={() => setPlacing(null)}>
            Cancel
          </button>
        </p>
      ) : (
        within.length > 0 && (
          <p className={styles.hint}>
            Not on the map yet:{' '}
            {within.map((p) => (
              <button
                key={p.id}
                type="button"
                className={styles.chip}
                onClick={() => setPlacing({ entityId: p.id, name: p.title || 'Untitled' })}
              >
                <MapPin size={11} aria-hidden="true" /> {p.title || 'Untitled'}
              </button>
            ))}
          </p>
        )
      )}

      <div
        ref={area}
        className={styles.map}
        data-placing={placing ? true : undefined}
        onClick={(e) => {
          if (!placing) return setChosen(null)
          const p = at(e)
          const pin: Pin = {
            id: newId(),
            ...p,
            ...(placing.entityId ? { entityId: placing.entityId } : { label: placing.label }),
          }
          savePins(`Pin ${placing.name}`, [...pins, pin])
          setPlacing(null)
          setChosen(pin.id)
        }}
      >
        <StoredImage
          id={entity.mapImageId}
          alt={`Map of ${name}`}
          fallback={null}
          className={styles.image}
        />
        {pins.map((p) => {
          const pos = drag?.id === p.id ? drag : p
          return (
            <button
              key={p.id}
              type="button"
              className={styles.pin}
              data-chosen={chosen === p.id || undefined}
              data-side={pos.x > 0.75 ? 'left' : undefined}
              style={
                {
                  left: `${pos.x * 100}%`,
                  top: `${pos.y * 100}%`,
                  '--pin': `var(--color-cat-${pinColor(p)})`,
                } as CSSProperties
              }
              aria-label={`${pinName(p)} — pinned on the map`}
              onClick={(e) => {
                e.stopPropagation()
                if (!placing) setChosen(p.id)
              }}
              onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
                if (placing) return
                e.currentTarget.setPointerCapture(e.pointerId)
                setDrag({ id: p.id, x: p.x, y: p.y })
              }}
              onPointerMove={(e) => {
                if (drag?.id === p.id) setDrag({ id: p.id, ...at(e) })
              }}
              onPointerUp={() => {
                if (drag?.id !== p.id) return
                const moved = Math.abs(drag.x - p.x) + Math.abs(drag.y - p.y) > 0.005
                setDrag(null)
                if (moved)
                  savePins(
                    'Move pin',
                    pins.map((x) => (x.id === p.id ? { ...x, x: drag.x, y: drag.y } : x)),
                  )
              }}
            >
              <MapPin size={24} strokeWidth={2.25} className={styles.marker} aria-hidden="true" />
              <span className={styles.pinLabel}>{pinName(p)}</span>
            </button>
          )
        })}
      </div>

      {selected && (
        <div className={styles.selected}>
          <MapPin
            size={14}
            aria-hidden="true"
            style={{ color: `var(--color-cat-${pinColor(selected)})` }}
          />
          <span className={styles.selectedName}>{pinName(selected)}</span>
          {selected.entityId && doc.entities[selected.entityId] && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => navigate(`/space/${doc.space.id}/entry/${selected.entityId}`)}
            >
              Open
            </Button>
          )}
          <span className={styles.hintInline}>Drag the pin to move it.</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              savePins(
                'Remove pin',
                pins.filter((p) => p.id !== selected.id),
              )
              setChosen(null)
            }}
          >
            <X size={14} aria-hidden="true" /> Take off the map
          </Button>
        </div>
      )}
    </Block>
  )
}
