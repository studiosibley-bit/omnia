import { ReactFlowProvider } from '@xyflow/react'
import { Copy, Ellipsis, GitFork, LayoutDashboard, Map as MapIcon, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { duplicateMap, liveMaps, trashMap, updateMap } from '../../core/maps'
import { mapFamilies, mapTrail, placeOf } from '../../core/atlas'
import { useActions, useWorkspace } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { NotFound } from '../space/SpaceLayout'
import { MapCanvas } from './MapCanvas'
import { AtlasEditor } from '../atlas/AtlasEditor'
import styles from './MapPage.module.css'

/** One mind map, full screen. Loaded on demand (the canvas library is large). */
export default function MapPage() {
  const { mapId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const { perform, undo } = useActions()
  const navigate = useNavigate()
  const map = doc.maps[mapId]
  const base = `/space/${doc.space.id}`

  if (!map || map.deletedAt !== undefined) {
    return (
      <NotFound
        title="This map couldn’t be found"
        body="It may have been moved to the trash."
        to={base}
        back={`Back to ${doc.space.title}`}
      />
    )
  }
  const place = map.atlas ? placeOf(doc, map) : undefined

  // A drawn map inside another (a town on a region map): the way back up.
  const trail = map.style === 'atlas' ? mapTrail(doc, map.id) : []
  const Icon =
    map.style === 'branches' ? GitFork : map.style === 'atlas' ? MapIcon : LayoutDashboard
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Icon size={16} className={styles.icon} aria-hidden="true" />
        {trail.length > 0 && (
          <nav className={styles.trail} aria-label="Inside">
            {trail.map((m) => (
              <span key={m.id}>
                <Link to={`${base}/map/${m.id}`} title={`Back to ${m.title || 'Untitled map'}`}>
                  {m.title || 'Untitled map'}
                </Link>
                <span aria-hidden="true">›</span>
              </span>
            ))}
          </nav>
        )}
        <AutoTextarea
          singleLine
          className={styles.title}
          value={map.title}
          aria-label="Map name"
          placeholder="Untitled map"
          onChange={(title) =>
            perform('Rename map', (ctx, d) => updateMap(d!, map.id, { title }, ctx), {
              coalesceKey: `map-title:${map.id}`,
            })
          }
        />
        {map.storyId && doc.projects[map.storyId] ? (
          <Link className={styles.kind} to={`${base}/story/${map.storyId}?view=map`}>
            Plot board · {doc.projects[map.storyId]!.title || 'Untitled story'}
          </Link>
        ) : place ? (
          <Link className={styles.kind} to={`${base}/entry/${place.id}`}>
            Drawn map of {place.title || 'Untitled'}
          </Link>
        ) : (
          <span className={styles.kind}>
            {map.style === 'branches'
              ? 'Branches map'
              : map.style === 'atlas'
                ? 'Drawn map'
                : 'Whiteboard'}
          </span>
        )}
        <Menu
          align="end"
          trigger={
            <Button variant="ghost" size="sm" iconOnly aria-label="Map options">
              <Ellipsis size={16} />
            </Button>
          }
          items={[
            {
              label: 'Duplicate',
              icon: Copy,
              onSelect: () => {
                const r = perform('Duplicate map', (ctx, d) => duplicateMap(d!, map.id, ctx))
                if (r) navigate(`${base}/map/${r.map.id}`)
              },
            },
            {
              label: 'Move to trash',
              icon: Trash2,
              danger: true,
              onSelect: () => {
                // Maps opened from this one stay where they are; say so (M6).
                const inner = mapFamilies(doc, liveMaps(doc)).children.get(map.id) ?? []
                perform('Move map to trash', (ctx, d) => trashMap(d!, map.id, ctx))
                navigate(base)
                const kept = inner.length
                  ? inner.length === 1
                    ? ` “${inner[0]!.title || 'Untitled map'}”, opened from it, stays in Maps.`
                    : ` The ${inner.length} maps opened from it stay in Maps.`
                  : ''
                toast(`Moved “${map.title}” to the trash${kept ? `.${kept}` : ''}`, {
                  action: { label: 'Undo', run: () => undo() },
                })
              },
            },
          ]}
        />
      </header>
      {map.style === 'atlas' && map.atlas ? (
        <AtlasEditor key={map.id} map={map} />
      ) : (
        <ReactFlowProvider key={map.id}>
          <MapCanvas map={map} />
        </ReactFlowProvider>
      )}
    </div>
  )
}
