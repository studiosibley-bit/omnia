/**
 * The drawn map's properties panel (D61): what you can change about the
 * selection — or, with nothing selected, about the map itself.
 */
import { ArrowDownToLine, ArrowUpToLine, Copy, Group, Trash2, Ungroup } from 'lucide-react'
import type { SpaceDoc } from '../../core/doc'
import {
  ATLAS_LOOKS,
  duplicateItems,
  groupItems,
  removeItems,
  restack,
  ungroupItems,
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
import { EntryHeader, ItemDetails, LinkedEntry, MapOfPlace, OpensMap } from './ItemDetails'
import { dashFor, LINE_STYLES, presetOf } from './strokes'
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

/** Soft fills for areas: land, water, woods, sand, marsh, stone, lilac, rose. */
const FILLS = [
  '#eadfbf',
  '#a3c8e6',
  '#a3c48c',
  '#efd8a6',
  '#b5c9a8',
  '#d6d1c7',
  '#ddd0ea',
  '#f0c9c4',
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

  /* Which layer the selection is on (moving it is one change). */
  const layerIds = new Set(selected.map((o) => o.layerId))
  const layerPicker = (
    <label className={styles.field}>
      <span>Layer</span>
      <select
        className={styles.input}
        value={layerIds.size === 1 ? [...layerIds][0] : ''}
        disabled={ids.length === 0}
        onChange={(e) => set({ layerId: e.target.value }, 'Move to layer')}
      >
        {layerIds.size > 1 && <option value="">Several layers</option>}
        {[...atlas.layers].reverse().map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.locked ? ' (locked)' : ''}
            {l.hidden ? ' (hidden)' : ''}
          </option>
        ))}
      </select>
    </label>
  )

  /* Grouping: several objects that select and move as one. */
  const groupIds = new Set(editable.map((o) => o.groupId ?? null))
  const oneGroup = groupIds.size === 1 && [...groupIds][0] !== null
  const anyGrouped = editable.some((o) => o.groupId)
  const grouping = ids.length > 0 && (anyGrouped || ids.length > 1) && (
    <div className={styles.inline}>
      {ids.length > 1 && !oneGroup && (
        <Button
          size="sm"
          variant="secondary"
          title="Group (⌘G)"
          onClick={() => perform('Group', (ctx, d) => groupItems(d!, ids, ctx))}
        >
          <Group size={14} aria-hidden="true" /> Group
        </Button>
      )}
      {anyGrouped && (
        <Button
          size="sm"
          variant="secondary"
          title="Ungroup (⇧⌘G)"
          onClick={() => perform('Ungroup', (ctx, d) => ungroupItems(d!, ids, ctx))}
        >
          <Ungroup size={14} aria-hidden="true" /> Ungroup
        </Button>
      )}
    </div>
  )

  const colorPicker = (
    value: string | undefined,
    onPick: (c: string) => void,
    swatches: readonly string[] = SWATCHES,
  ) => (
    <div className={styles.colors}>
      <input
        type="color"
        value={value ?? '#7d7163'}
        aria-label="Colour"
        onChange={(e) => onPick(e.target.value)}
      />
      {swatches.map((c) => (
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
        <MapOfPlace doc={doc} map={map} />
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
          Click an object to change it. Drag on empty ground to select several, and ⌘/Ctrl + G
          groups them. Hold Space and drag to move around; pinch or ⌘/Ctrl + scroll to zoom. Layers
          (in the library) show, hide and lock parts of the map.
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
        <h2 className={styles.propTitle}>
          {oneGroup ? `A group of ${selected.length}` : `${selected.length} objects`}
        </h2>
        {oneGroup && (
          <p className={styles.hint}>
            They select and move together. Alt/Option-click picks one of them on its own.
          </p>
        )}
        {editable.length < selected.length && (
          <p className={styles.hint}>Some are on a locked layer and won’t change.</p>
        )}
        <div className={styles.field}>
          <span>Colour</span>
          {colorPicker(undefined, (color) => set({ color }, 'Colour'))}
        </div>
        {layerPicker}
        {grouping}
        {actions}
      </aside>
    )
  }

  /* ---------- One selected ---------- */
  const m = selected[0]!
  const asset = assetOf(m.asset)
  const stroke = m.kind === 'path' || m.kind === 'area' ? presetOf(m.asset) : undefined
  const kindName =
    m.kind === 'text'
      ? 'Text label'
      : (asset?.label ??
        stroke?.label ??
        (m.kind === 'area' ? 'Area' : m.kind === 'path' ? 'Line' : 'Object'))
  const locked = editable.length === 0
  if (m.kind === 'path' || m.kind === 'area') {
    const area = m.kind === 'area'
    const width = m.strokeWidth ?? stroke?.width ?? 3
    return (
      <aside className={styles.props} aria-label={kindName}>
        <p className={styles.propKind}>{kindName}</p>
        <label className={styles.field}>
          <span>Name</span>
          <AutoTextarea
            singleLine
            className={styles.input}
            value={m.label ?? ''}
            disabled={locked}
            placeholder={area ? 'e.g. The Mirewood' : 'e.g. King’s Road'}
            aria-label="Name"
            onChange={(label) => set({ label }, 'Rename', `atlas-label:${m.id}`)}
          />
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={!m.hideLabel}
            disabled={locked}
            onChange={(e) => set({ hideLabel: !e.target.checked }, 'Show name')}
          />
          {area ? 'Show its name in the middle' : 'Show its name along the line'}
        </label>
        <LinkedEntry doc={doc} m={m} locked={locked} set={set} />
        {area && <OpensMap doc={doc} m={m} locked={locked} set={set} />}
        {area && (
          <div className={styles.field}>
            <span>Fill</span>
            {colorPicker(m.fill ?? stroke?.fill, (fill) => set({ fill }, 'Fill colour'), FILLS)}
          </div>
        )}
        <div className={styles.field}>
          <span>{area ? 'Edge' : 'Colour'}</span>
          {colorPicker(m.color ?? stroke?.color, (color) => set({ color }, 'Colour'))}
        </div>
        <label className={styles.field}>
          <span>{area ? 'Edge thickness' : 'Thickness'}</span>
          <span className={styles.inline}>
            <input
              type="range"
              min={area ? 0 : 1}
              max={40}
              step={0.5}
              value={width}
              disabled={locked}
              aria-label="Thickness"
              onChange={(e) =>
                set({ strokeWidth: Number(e.target.value) }, 'Thickness', `atlas-width:${m.id}`)
              }
            />
            <span className={styles.value}>{width}</span>
          </span>
        </label>
        <div className={styles.field}>
          <span>Line style</span>
          <div className={styles.styleRow} role="radiogroup" aria-label="Line style">
            {LINE_STYLES.map((st) => (
              <button
                key={st.key}
                type="button"
                role="radio"
                aria-checked={(m.lineStyle ?? 'solid') === st.key}
                disabled={locked}
                title={st.label}
                aria-label={st.label}
                onClick={() => set({ lineStyle: st.key }, 'Line style')}
              >
                <svg width="36" height="12" viewBox="0 0 36 12" aria-hidden="true">
                  <line
                    x1="3"
                    y1="6"
                    x2="33"
                    y2="6"
                    stroke="currentColor"
                    strokeWidth={st.key === 'double' ? 5 : 2.5}
                    strokeDasharray={dashFor(st.key, 1.5)}
                    strokeLinecap="round"
                  />
                  {st.key === 'double' && (
                    <line
                      x1="3"
                      y1="6"
                      x2="33"
                      y2="6"
                      stroke="var(--color-surface)"
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  )}
                </svg>
              </button>
            ))}
          </div>
        </div>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={!!m.smooth}
            disabled={locked}
            onChange={(e) =>
              set(
                { smooth: e.target.checked },
                e.target.checked ? 'Smooth curves' : 'Straight lines',
              )
            }
          />
          Smooth curves
        </label>
        {!area && (m.ends?.[0] || m.ends?.[1]) && (
          <p className={styles.hint}>
            Joined to{' '}
            {m.ends
              .filter((e): e is ID => !!e)
              .map((e) => doc.mapItems[e])
              .filter((o) => o && !o.deletedAt)
              .map((o) => o!.label || assetOf(o!.asset)?.label || 'an object')
              .join(' and ') || 'an object'}{' '}
            — it follows when they move.
          </p>
        )}
        <p className={styles.hint}>
          Drag a point to move it, drag a small dot between points to add one, and double-click a
          point to remove it.
        </p>
        {stroke?.seeThrough && (
          <p className={styles.hint}>
            Zones sit see-through on top of the map, on the Zones layer. Click its edge to pick it
            up; clicks inside reach what’s underneath.
          </p>
        )}
        <ItemDetails doc={doc} m={m} locked={locked} set={set} />
        {layerPicker}
        {m.groupId && !locked && (
          <p className={styles.hint}>Part of a group. Click it to select the whole group.</p>
        )}
        {grouping}
        {locked ? <p className={styles.hint}>This is on a locked layer.</p> : actions}
      </aside>
    )
  }
  const entry = m.kind === 'entry'
  const linkedTitle =
    m.entityId && doc.entities[m.entityId] && !doc.entities[m.entityId]!.deletedAt
      ? doc.entities[m.entityId]!.title
      : ''
  return (
    <aside className={styles.props} aria-label={entry ? 'Entry' : kindName}>
      {entry ? (
        <EntryHeader doc={doc} m={m} />
      ) : (
        <>
          <p className={styles.propKind}>{kindName}</p>
          <label className={styles.field}>
            <span>{m.kind === 'text' ? 'Text' : 'Name'}</span>
            <AutoTextarea
              singleLine
              className={styles.input}
              value={m.label ?? ''}
              disabled={locked}
              placeholder={
                m.kind === 'text'
                  ? 'Label text'
                  : linkedTitle || `e.g. Maren’s ${kindName.toLowerCase()}`
              }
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
        </>
      )}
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
      {m.kind === 'icon' && <LinkedEntry doc={doc} m={m} locked={locked} set={set} />}
      {m.kind !== 'text' && <OpensMap doc={doc} m={m} locked={locked} set={set} />}
      <div className={styles.field}>
        <span>{entry ? 'Ring colour' : 'Colour'}</span>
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
      {!entry && (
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
      )}
      {m.kind !== 'text' && <ItemDetails doc={doc} m={m} locked={locked} set={set} />}
      {layerPicker}
      {m.groupId && !locked && (
        <p className={styles.hint}>Part of a group. Click it to select the whole group.</p>
      )}
      {grouping}
      {locked ? <p className={styles.hint}>This is on a locked layer.</p> : actions}
    </aside>
  )
}
