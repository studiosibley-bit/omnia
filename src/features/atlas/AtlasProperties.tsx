/**
 * The drawn map's properties panel (D61): what you can change about the
 * selection — or, with nothing selected, about the map itself.
 */
import { ArrowDownToLine, ArrowUpToLine, Copy, Trash2 } from 'lucide-react'
import type { SpaceDoc } from '../../core/doc'
import {
  ATLAS_LOOKS,
  duplicateItems,
  removeItems,
  restack,
  textWidth,
  updateAtlas,
  updateItems,
} from '../../core/atlas'
import { updateMap } from '../../core/maps'
import type { AtlasLook, ID, MapItem, MindMap } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { assetOf } from './assets'
import styles from './Atlas.module.css'

const SWATCHES = [
  '#b8693a',
  '#c2933a',
  '#3f8f5a',
  '#2f7fc1',
  '#8a5fb0',
  '#c4416f',
  '#7d7163',
  '#2f3237',
]

export function AtlasProperties({
  doc,
  map,
  selected,
  onSelect,
}: {
  doc: SpaceDoc
  map: MindMap
  selected: MapItem[]
  onSelect: (ids: ID[]) => void
}) {
  const { perform } = useActions()
  const atlas = map.atlas!
  const editable = selected.filter((m) => !atlas.layers.find((l) => l.id === m.layerId)?.locked)
  const ids = editable.map((m) => m.id)
  const set = (changes: Partial<MapItem>, label = 'Change', key?: string) =>
    perform(
      label,
      (ctx, d) => updateItems(d!, new Map(ids.map((id) => [id, changes])), ctx),
      key ? { coalesceKey: key } : undefined,
    )

  const actions = ids.length > 0 && (
    <div className={styles.propActions}>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          const r = perform('Duplicate', (ctx, d) => duplicateItems(d!, ids, ctx))
          if (r) onSelect(r.items.map((m) => m.id))
        }}
      >
        <Copy size={14} aria-hidden="true" /> Duplicate
      </Button>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label="Bring to front"
        title="Bring to front"
        onClick={() => perform('Bring to front', (ctx, d) => restack(d!, ids, 'front', ctx))}
      >
        <ArrowUpToLine size={14} />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label="Send to back"
        title="Send to back"
        onClick={() => perform('Send to back', (ctx, d) => restack(d!, ids, 'back', ctx))}
      >
        <ArrowDownToLine size={14} />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label="Delete"
        title="Delete (Delete key)"
        onClick={() => {
          perform(ids.length > 1 ? 'Delete objects' : 'Delete', (ctx, d) =>
            removeItems(d!, ids, ctx),
          )
          onSelect([])
        }}
      >
        <Trash2 size={14} />
      </Button>
    </div>
  )

  const colorPicker = (value: string | undefined, onPick: (c: string) => void) => (
    <div className={styles.colors}>
      <input
        type="color"
        value={value ?? '#7d7163'}
        aria-label="Colour"
        onChange={(e) => onPick(e.target.value)}
      />
      {SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          className={styles.swatch}
          style={{ background: c }}
          aria-label={`Colour ${c}`}
          aria-pressed={value === c}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  )

  /* ---------- Nothing selected: the map itself ---------- */
  if (selected.length === 0) {
    return (
      <aside className={styles.props} aria-label="Map">
        <h2 className={styles.propTitle}>This map</h2>
        <label className={styles.field}>
          <span>Name</span>
          <AutoTextarea
            singleLine
            className={styles.input}
            value={map.title}
            aria-label="Map name"
            onChange={(title) =>
              perform('Rename map', (ctx, d) => updateMap(d!, map.id, { title }, ctx), {
                coalesceKey: `map-title:${map.id}`,
              })
            }
          />
        </label>
        <label className={styles.field}>
          <span>Description</span>
          <AutoTextarea
            className={styles.input}
            value={atlas.description ?? ''}
            placeholder="What this map shows…"
            aria-label="Map description"
            onChange={(description) =>
              perform('Describe map', (ctx, d) => updateAtlas(d!, map.id, { description }, ctx), {
                coalesceKey: `map-desc:${map.id}`,
              })
            }
          />
        </label>
        <label className={styles.field}>
          <span>Look</span>
          <select
            className={styles.input}
            value={atlas.look}
            onChange={(e) =>
              perform('Change look', (ctx, d) =>
                updateAtlas(d!, map.id, { look: e.target.value as AtlasLook }, ctx),
              )
            }
          >
            {ATLAS_LOOKS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label} — {l.description}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.hint}>
          Click an object to change it. Drag on empty ground to select several; hold Space and drag
          to move around; pinch or ⌘/Ctrl + scroll to zoom.
        </p>
        <p className={styles.hint}>
          {doc &&
            Object.values(doc.mapItems).filter((m) => m.mapId === map.id && !m.deletedAt)
              .length}{' '}
          objects on this map.
        </p>
      </aside>
    )
  }

  /* ---------- Several selected ---------- */
  if (selected.length > 1) {
    return (
      <aside className={styles.props} aria-label="Selection">
        <h2 className={styles.propTitle}>{selected.length} objects</h2>
        {editable.length < selected.length && (
          <p className={styles.hint}>Some are on a locked layer and won’t change.</p>
        )}
        <div className={styles.field}>
          <span>Colour</span>
          {colorPicker(undefined, (color) => set({ color }, 'Colour'))}
        </div>
        {actions}
      </aside>
    )
  }

  /* ---------- One selected ---------- */
  const m = selected[0]!
  const asset = assetOf(m.asset)
  const kindName = m.kind === 'text' ? 'Text label' : (asset?.label ?? 'Object')
  const locked = editable.length === 0
  return (
    <aside className={styles.props} aria-label={kindName}>
      <p className={styles.propKind}>{kindName}</p>
      <label className={styles.field}>
        <span>{m.kind === 'text' ? 'Text' : 'Name'}</span>
        <AutoTextarea
          singleLine
          className={styles.input}
          value={m.label ?? ''}
          disabled={locked}
          placeholder={m.kind === 'text' ? 'Label text' : `e.g. Maren’s ${kindName.toLowerCase()}`}
          aria-label={m.kind === 'text' ? 'Label text' : 'Name'}
          onChange={(label) =>
            set(
              m.kind === 'text' ? { label, w: textWidth(label, m.h) } : { label },
              'Rename',
              `atlas-label:${m.id}`,
            )
          }
        />
      </label>
      {m.kind !== 'text' && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={!m.hideLabel}
            disabled={locked}
            onChange={(e) => set({ hideLabel: !e.target.checked }, 'Show name')}
          />
          Show its name on the map
        </label>
      )}
      <div className={styles.field}>
        <span>Colour</span>
        {colorPicker(m.color, (color) => set({ color }, 'Colour'))}
      </div>
      <label className={styles.field}>
        <span>Size</span>
        <input
          type="range"
          min={12}
          max={400}
          value={Math.round(m.kind === 'text' ? m.h * 4 : m.w)}
          disabled={locked}
          aria-label="Size"
          onChange={(e) => {
            const v = Number(e.target.value)
            const changes =
              m.kind === 'text'
                ? { h: v / 4, w: textWidth(m.label ?? '', v / 4) }
                : { w: v, h: (m.h / m.w) * v }
            set(changes, 'Resize', `atlas-size:${m.id}`)
          }}
        />
      </label>
      <label className={styles.field}>
        <span>Turn</span>
        <span className={styles.inline}>
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(m.rotation)}
            disabled={locked}
            aria-label="Turn"
            onChange={(e) =>
              set({ rotation: Number(e.target.value) }, 'Turn', `atlas-turn:${m.id}`)
            }
          />
          <span className={styles.value}>{Math.round(m.rotation)}°</span>
        </span>
      </label>
      {locked ? <p className={styles.hint}>This is on a locked layer.</p> : actions}
    </aside>
  )
}
