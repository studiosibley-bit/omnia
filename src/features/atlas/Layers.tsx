/**
 * The layers of a drawn map (D64), top layer first, as on the map: show or
 * hide, lock (locked layers can't be clicked or changed, so you can work on
 * top of them), rename, reorder, add and remove. Removing a layer keeps its
 * objects: they move to the layer beneath.
 */
import { ArrowDown, ArrowUp, Eye, EyeOff, Lock, LockOpen, Plus, Trash2 } from 'lucide-react'
import { addLayer, moveLayer, removeLayer, updateLayer } from '../../core/atlas'
import type { ID, MapItem, MindMap } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import styles from './Atlas.module.css'

export function Layers({
  map,
  items,
  selected,
  onSelect,
}: {
  map: MindMap
  /** Every object on the map, hidden layers included. */
  items: readonly MapItem[]
  selected: ReadonlySet<ID>
  onSelect: (ids: ID[]) => void
}) {
  const { perform } = useActions()
  const layers = map.atlas!.layers
  const top = [...layers].reverse()
  const count = (id: ID) => items.filter((m) => m.layerId === id).length
  const holdsSelection = new Set(items.filter((m) => selected.has(m.id)).map((m) => m.layerId))

  return (
    <div className={styles.assetScroll}>
      <p className={styles.hint}>
        Top layers are drawn over lower ones. Hide a layer to look past it; lock it to work on top
        of it without moving it by mistake.
      </p>
      <ol className={styles.layers} aria-label="Layers, top first">
        {top.map((l, i) => {
          const n = count(l.id)
          return (
            <li
              key={l.id}
              className={styles.layer}
              data-hidden={l.hidden || undefined}
              data-selected={holdsSelection.has(l.id) || undefined}
            >
              <button
                type="button"
                className={styles.layerToggle}
                aria-pressed={!l.hidden}
                aria-label={l.hidden ? `Show ${l.name}` : `Hide ${l.name}`}
                title={l.hidden ? 'Show layer' : 'Hide layer'}
                onClick={() =>
                  perform(l.hidden ? 'Show layer' : 'Hide layer', (ctx, d) =>
                    updateLayer(d!, map.id, l.id, { hidden: !l.hidden }, ctx),
                  )
                }
              >
                {l.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                type="button"
                className={styles.layerToggle}
                aria-pressed={!!l.locked}
                data-on={l.locked || undefined}
                aria-label={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}
                title={l.locked ? 'Unlock layer' : 'Lock layer'}
                onClick={() =>
                  perform(l.locked ? 'Unlock layer' : 'Lock layer', (ctx, d) =>
                    updateLayer(d!, map.id, l.id, { locked: !l.locked }, ctx),
                  )
                }
              >
                {l.locked ? <Lock size={14} /> : <LockOpen size={14} />}
              </button>
              <input
                className={styles.layerName}
                value={l.name}
                aria-label="Layer name"
                onChange={(e) =>
                  perform(
                    'Rename layer',
                    (ctx, d) => updateLayer(d!, map.id, l.id, { name: e.target.value }, ctx),
                    { coalesceKey: `layer-name:${l.id}` },
                  )
                }
              />
              <button
                type="button"
                className={styles.layerCount}
                disabled={n === 0 || l.hidden || l.locked}
                title={n ? `Select the ${n} object${n === 1 ? '' : 's'} on this layer` : 'Empty'}
                aria-label={`Select the ${n} objects on ${l.name}`}
                onClick={() => onSelect(items.filter((m) => m.layerId === l.id).map((m) => m.id))}
              >
                {n}
              </button>
              <span className={styles.layerTools}>
                <button
                  type="button"
                  aria-label={`Move ${l.name} up`}
                  title="Move up (drawn over the layer above)"
                  disabled={i === 0}
                  onClick={() =>
                    perform('Move layer up', (ctx, d) => moveLayer(d!, map.id, l.id, 'up', ctx))
                  }
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${l.name} down`}
                  title="Move down"
                  disabled={i === top.length - 1}
                  onClick={() =>
                    perform('Move layer down', (ctx, d) => moveLayer(d!, map.id, l.id, 'down', ctx))
                  }
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${l.name}`}
                  title={
                    layers.length === 1
                      ? 'A map needs at least one layer'
                      : n
                        ? `Remove layer (its ${n} object${n === 1 ? '' : 's'} move to the layer beneath)`
                        : 'Remove layer'
                  }
                  disabled={layers.length === 1}
                  onClick={() =>
                    perform('Remove layer', (ctx, d) => removeLayer(d!, map.id, l.id, ctx))
                  }
                >
                  <Trash2 size={13} />
                </button>
              </span>
            </li>
          )
        })}
      </ol>
      <Button
        size="sm"
        variant="ghost"
        className={styles.linkButton}
        onClick={() =>
          perform('Add layer', (ctx, d) => addLayer(d!, map.id, `Layer ${layers.length + 1}`, ctx))
        }
      >
        <Plus size={14} aria-hidden="true" /> Add a layer
      </Button>
    </div>
  )
}
