/**
 * The Story Map tab (D52, D54): the plot two ways.
 *  - Plot board: the story's own whiteboard — its scenes and parts as cards,
 *    free ideas and what-ifs beside them, lines for cause and effect. An idea
 *    card can become a real scene.
 *  - Structure: the diagram drawn from the outline (main plot → acts → parts).
 */
import { ExternalLink, Network } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import { startStoryMap, storyMapOf } from '../../core/storyMap'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { StoryMap } from './StoryMap'
import styles from './Planner.module.css'

const PlotBoard = lazy(() => import('../maps/PlotBoard'))

type Mode = 'board' | 'structure'

export function StoryMapView({
  doc,
  story,
  plan,
  selectedId,
  onSelect,
  onOpenElement,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  selectedId: ID | null
  onSelect: (id: ID) => void
  onOpenElement: (id: ID) => void
}) {
  const { perform } = useActions()
  const map = storyMapOf(doc, story.id)
  const [mode, setMode] = useState<Mode>(map ? 'board' : 'structure')

  return (
    <div className={styles.mapView}>
      <div className={styles.mapViewBar}>
        <div className={styles.mapModes} role="radiogroup" aria-label="Story map">
          {(
            [
              ['board', 'Plot board'],
              ['structure', 'Structure'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className={styles.toolLede}>
          {mode === 'board'
            ? 'Your scenes as cards beside free ideas and what-ifs. Draw lines for cause and effect (“causes”, “what if…”), and turn any idea into a scene.'
            : 'The plot drawn from your outline: the main plot, each act, and what it holds.'}
        </p>
        {mode === 'board' && map && (
          <Link className={styles.mapViewOpen} to={`/space/${doc.space.id}/map/${map.id}`}>
            <ExternalLink size={14} aria-hidden="true" /> Full screen
          </Link>
        )}
      </div>

      {mode === 'structure' ? (
        <StoryMap
          plan={plan}
          title={story.title}
          selectedId={selectedId}
          onSelect={onSelect}
          onOpenElement={onOpenElement}
          tall
        />
      ) : map ? (
        <Suspense fallback={<p className={styles.muted}>Opening the board…</p>}>
          <PlotBoard map={map} />
        </Suspense>
      ) : (
        <div className={styles.mapStart}>
          <Network size={28} aria-hidden="true" />
          <h2>Start a plot board for {story.title || 'this story'}</h2>
          <p className={styles.toolLede}>
            It starts with your scenes laid out act by act, each leading to the next. Move them
            around, add ideas and what-ifs between them, and connect what causes what. It’s also
            listed with your maps.
          </p>
          <Button
            variant="primary"
            onClick={() =>
              perform('Start plot board', (ctx, d) => startStoryMap(d!, story.id, ctx))
            }
          >
            Start the plot board
          </Button>
        </div>
      )}
    </div>
  )
}
