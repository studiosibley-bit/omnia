import { ReactFlowProvider } from '@xyflow/react'
import {
  Copy,
  Ellipsis,
  FileDown,
  GitFork,
  ImageDown,
  LayoutDashboard,
  Map as MapIcon,
  Printer,
  Trash2,
} from 'lucide-react'
import { useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  duplicateMap,
  isPlotBoard,
  liveMaps,
  setMapStory,
  storyOfMap,
  trashMap,
  updateMap,
} from '../../core/maps'
import { storiesOf } from '../../core/projectLinks'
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
  const page = useRef<HTMLDivElement>(null)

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
  const title = map.title

  async function saveMap(how: 'png' | 'pdf' | 'print') {
    if (!page.current) return
    if (how !== 'print') toast('Making the file…')
    try {
      const { exportMap } = await import('./mapExport')
      await exportMap(page.current, title, how)
      if (how !== 'print')
        toast(how === 'png' ? 'Saved the map as a picture' : 'Saved the map as a PDF')
    } catch (e) {
      const { MapPictureError } = await import('./mapPicture')
      toast(e instanceof MapPictureError ? e.message : 'The map couldn’t be saved. Try again?', {
        tone: 'error',
      })
    }
  }
  const story = storyOfMap(doc, map)
  const plotBoard = isPlotBoard(map)
  // Which story a map is for (M3, D90): any map but a plot board can choose.
  const stories = plotBoard ? [] : storiesOf(doc)

  // A drawn map inside another (a town on a region map): the way back up.
  const trail = map.style === 'atlas' ? mapTrail(doc, map.id) : []
  const Icon =
    map.style === 'branches' ? GitFork : map.style === 'atlas' ? MapIcon : LayoutDashboard
  return (
    <div className={styles.page} data-map-page="" ref={page}>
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
        {/* A heading for screen readers; the name itself is a field (D96). */}
        <h1 className="visually-hidden">{map.title.trim() || 'Untitled map'}</h1>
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
        {plotBoard && story ? (
          <Link className={styles.kind} to={`${base}/story/${story.id}?view=map`}>
            Plot board · {story.title || 'Untitled story'}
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
        {stories.length > 0 && (
          <label className={styles.storyPick} data-set={story ? '' : undefined}>
            <span className="visually-hidden">Story this map is for</span>
            <select
              value={story?.id ?? ''}
              title="The story this map is for. It’s listed on that story’s page."
              onChange={(e) => {
                const id = e.target.value || null
                const name = id ? doc.projects[id]?.title || 'Untitled story' : ''
                perform(id ? `Put map in “${name}”` : 'Take map out of its story', (ctx, d) =>
                  setMapStory(d!, map.id, id, ctx),
                )
              }}
            >
              <option value="">No story</option>
              {stories.map((s) => (
                <option key={s.id} value={s.id}>
                  For {s.title || 'Untitled story'}
                </option>
              ))}
            </select>
          </label>
        )}
        <Menu
          align="end"
          trigger={
            <Button variant="ghost" size="sm" iconOnly aria-label="Map options">
              <Ellipsis size={16} />
            </Button>
          }
          items={[
            // Take the map out of the app (M2, D91): everything on it, in the light theme.
            ...(
              [
                ['png', 'Save as picture (PNG)', ImageDown],
                ['pdf', 'Save as PDF', FileDown],
                ['print', 'Print…', Printer],
              ] as const
            ).map(([how, label, icon]) => ({
              label,
              icon,
              onSelect: () => void saveMap(how),
            })),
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
