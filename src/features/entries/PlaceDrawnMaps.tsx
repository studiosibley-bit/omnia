/**
 * A place's drawn maps (audit L9, D80): the maps drawn of it, to open, plus
 * "Draw a map of …" and "Use a drawn map" — so a place and the space's drawn
 * maps are one thing, not two kinds of map that never meet. Shown at the top
 * of the place's Map block, above (or instead of) a map picture with pins.
 */
import { Map as MapIcon, PencilRuler, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { ATLAS_LOOKS, createAtlas, ownMapsOf, setMapPlace } from '../../core/atlas'
import { isLive, type SpaceDoc } from '../../core/doc'
import type { Entity } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import styles from './PinMap.module.css'

export function PlaceDrawnMaps({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const base = `/space/${doc.space.id}`
  const name = entity.title || 'this place'
  const own = ownMapsOf(doc, entity.id)
  const ownIds = new Set(own.map((m) => m.id))
  const others = Object.values(doc.maps)
    .filter((m) => isLive(m) && m.atlas && !ownIds.has(m.id))
    .sort((a, b) => a.title.localeCompare(b.title))

  const draw = () => {
    const r = perform(`Draw a map of ${name}`, (ctx, d) =>
      createAtlas(
        d!,
        { title: entity.title || 'Untitled map', look: 'illustrated', placeId: entity.id },
        ctx,
      ),
    )
    if (r) navigate(`${base}/map/${r.map.id}`)
  }

  return (
    <div className={styles.drawn}>
      {own.length > 0 && (
        <ul className={styles.drawnList} aria-label={`Drawn maps of ${name}`}>
          {own.map((m) => (
            <li key={m.id} className={styles.drawnItem}>
              <Link to={`${base}/map/${m.id}`} className={styles.drawnLink}>
                <MapIcon size={16} aria-hidden="true" />
                <span className={styles.drawnTitle}>{m.title || 'Untitled map'}</span>
                <span className={styles.drawnMeta}>
                  {ATLAS_LOOKS.find((l) => l.key === m.atlas?.look)?.label ?? 'Drawn map'}
                </span>
              </Link>
              {m.placeId === entity.id && (
                <button
                  type="button"
                  className={styles.drawnRemove}
                  aria-label={`${m.title || 'This map'} isn’t a map of ${name}`}
                  title={`Not a map of ${name} (the map stays)`}
                  onClick={() =>
                    perform('Unlink map', (ctx, d) => setMapPlace(d!, m.id, null, ctx))
                  }
                >
                  <X size={12} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.drawnActions}>
        <Button size="sm" variant="secondary" onClick={draw}>
          <PencilRuler size={14} aria-hidden="true" />{' '}
          {own.length > 0 ? 'Draw another map' : `Draw a map of ${name}`}
        </Button>
        {others.length > 0 && (
          <Menu
            trigger={
              <Button size="sm" variant="ghost">
                <MapIcon size={14} aria-hidden="true" /> Use a drawn map…
              </Button>
            }
            items={others.map((m) => ({
              label: m.title || 'Untitled map',
              icon: MapIcon,
              onSelect: () =>
                perform(`Map of ${name}`, (ctx, d) => setMapPlace(d!, m.id, entity.id, ctx)),
            }))}
          />
        )}
      </div>
    </div>
  )
}
