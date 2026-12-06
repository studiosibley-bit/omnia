/**
 * A story's maps (M3, D90): its plot board and every map made for it, listed on
 * the story's page so a space with several books keeps each one's maps together.
 */
import { GitFork, LayoutDashboard, Map as MapIcon } from 'lucide-react'
import { Link } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { isPlotBoard, mapsOfStory } from '../../core/maps'
import type { ID, MindMap } from '../../core/model/types'
import styles from './StoryMaps.module.css'

function MapGlyph({ map }: { map: MindMap }) {
  const Icon =
    map.style === 'branches' ? GitFork : map.style === 'atlas' ? MapIcon : LayoutDashboard
  return <Icon size={14} aria-hidden="true" />
}

/** The maps as links. */
export function StoryMapsList({
  doc,
  storyId,
  skipPlotBoard,
  label = 'Maps for this story',
}: {
  doc: SpaceDoc
  storyId: ID
  /** Leave the plot board out where it's already shown. */
  skipPlotBoard?: boolean
  label?: string
}) {
  const maps = mapsOfStory(doc, storyId).filter((m) => !skipPlotBoard || !isPlotBoard(m))
  if (maps.length === 0) return null
  return (
    <nav className={styles.maps} aria-label={label}>
      <span className={styles.label}>{label}</span>
      <ul>
        {maps.map((m) => (
          <li key={m.id}>
            <Link to={`/space/${doc.space.id}/map/${m.id}`} title={m.title || 'Untitled map'}>
              <MapGlyph map={m} />
              <span className={styles.name}>{m.title || 'Untitled map'}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
