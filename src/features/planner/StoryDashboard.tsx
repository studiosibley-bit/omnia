/**
 * The story at a glance (D49): what it's about, what drives it, how far along
 * it is, and who and where it involves. Everything but the words you type here
 * is worked out from the plan, so nothing is entered twice.
 */
import type { CSSProperties, ReactNode } from 'react'
import type { SpaceDoc } from '../../core/doc'
import type { Entity, ID, StoryPlan } from '../../core/model/types'
import { clueStatus, storyStats } from '../../core/plans'
import { plural } from '../../ui/format'
import { LineInput } from '../../ui/LineInput'
import { Panel } from '../../ui/Panel'
import { StoredImage } from '../../ui/ImageSlot'
import { initials } from '../entries/display'
import { EntryLink } from '../entries/parts'
import { TagInput } from '../entries/TagInput'
import { MentionTextarea } from '../mentions/MentionTextarea'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

const PEOPLE = new Set(['character', 'person'])
const PLACES = new Set(['location'])

export function StoryDashboard({
  doc,
  plan,
  edit,
  onView,
  after,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  /** Jump to another view of the plan ("Clues"…). */
  onView: (view: string) => void
  /** The story's other panels (what belongs to it, the shared world). */
  after: ReactNode
}) {
  const stats = storyStats(plan)
  const entries = stats.entries
    .map((c) => ({ ...c, entity: doc.entities[c.id] }))
    .filter((c): c is typeof c & { entity: Entity } => !!c.entity && !c.entity.deletedAt)
  const presetOf = (e: Entity) => doc.entityTypes[e.typeId]?.presetKey ?? ''
  const cast = entries.filter((c) => PEOPLE.has(presetOf(c.entity)))
  const places = entries.filter((c) => PLACES.has(presetOf(c.entity)))
  const other = entries.filter(
    (c) => !PEOPLE.has(presetOf(c.entity)) && !PLACES.has(presetOf(c.entity)),
  )
  const clues = clueStatus(plan)
  const openClues = clues.filter((c) => c.state !== 'paid off').length
  const sceneCount = (id: ID) =>
    stats.scenes ? plural(entries.find((e) => e.id === id)?.scenes ?? 0, 'scene') : ''

  return (
    <div className={styles.dashboard}>
      <div className={styles.dashMain}>
        <section className={styles.overviewSheet} aria-label="The story">
          <label className={styles.overviewField}>
            <span className={styles.overviewHeading}>Premise</span>
            <MentionTextarea
              className={styles.detailsText}
              value={plan.premise}
              aria-label="Premise"
              placeholder="What if…? The idea the whole story grows from."
              onChange={(premise) =>
                edit('Edit premise', () => ({ premise }), `premise:${plan.id}`)
              }
            />
          </label>
          <label className={styles.overviewField}>
            <span className={styles.overviewHeading}>Main conflict</span>
            <MentionTextarea
              className={styles.detailsText}
              value={plan.conflict ?? ''}
              aria-label="Main conflict"
              placeholder="Who wants what — and what stands in the way?"
              onChange={(conflict) =>
                edit('Edit conflict', () => ({ conflict }), `conflict:${plan.id}`)
              }
            />
          </label>
          <label className={styles.overviewField}>
            <span className={styles.overviewHeading}>Synopsis</span>
            <MentionTextarea
              className={styles.detailsText}
              value={plan.synopsis}
              aria-label="Synopsis"
              placeholder="The whole story in a few paragraphs, beginning to end."
              onChange={(synopsis) =>
                edit('Edit synopsis', () => ({ synopsis }), `synopsis:${plan.id}`)
              }
            />
          </label>
        </section>

        <div className={styles.dashPair}>
          <Panel title={`Cast · ${cast.length}`}>
            {cast.length === 0 ? (
              <p className={styles.muted}>
                Characters show here as you put them in scenes — as point of view, in “Who’s in it”,
                or with an @mention.
              </p>
            ) : (
              <ul className={styles.dashList}>
                {cast.map((c) => (
                  <li key={c.id}>
                    <span className={styles.dashAvatar} aria-hidden="true">
                      <StoredImage
                        id={c.entity.imageIds[0]}
                        alt=""
                        fallback={<>{initials(c.entity.title)}</>}
                      />
                    </span>
                    <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                    <span className={styles.dashMeta}>
                      {sceneCount(c.id)}
                      {c.pov > 0 && ` · POV in ${c.pov}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={`Places · ${places.length}`}>
            {places.length === 0 ? (
              <p className={styles.muted}>Places show here once scenes are set somewhere.</p>
            ) : (
              <ul className={styles.dashList}>
                {places.map((c) => (
                  <li key={c.id}>
                    <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                    <span className={styles.dashMeta}>{sceneCount(c.id)}</span>
                  </li>
                ))}
              </ul>
            )}
            {other.length > 0 && (
              <>
                <h3 className={styles.dashSub}>Also in the story</h3>
                <ul className={styles.dashList}>
                  {other.map((c) => (
                    <li key={c.id}>
                      <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                      <span className={styles.dashMeta}>{sceneCount(c.id)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        </div>
        {after}
      </div>

      <aside className={styles.dashSide} aria-label="At a glance">
        <Panel title="At a glance">
          <label className={styles.dashField}>
            <span>Genre</span>
            <LineInput
              value={plan.genre ?? ''}
              aria-label="Genre"
              placeholder="Mystery, fantasy, comedy…"
              onChange={(genre) => edit('Edit genre', () => ({ genre }), `genre:${plan.id}`)}
            />
          </label>
          <div className={styles.dashField}>
            <span>Themes</span>
            <TagInput
              tags={plan.themes ?? []}
              label="Themes"
              placeholder="Add a theme…"
              onChange={(themes) => edit('Edit themes', () => ({ themes }))}
            />
          </div>
        </Panel>

        <Panel title="Progress">
          {stats.scenes === 0 ? (
            <p className={styles.muted}>No scenes yet. Add them in the Outline or on the Board.</p>
          ) : (
            <>
              <div className={styles.progressBar} aria-hidden="true">
                {(['done', 'drafted', 'idea'] as const).map((k) =>
                  stats.byStatus[k] ? (
                    <span
                      key={k}
                      data-status={k}
                      style={{ flexGrow: stats.byStatus[k] } as CSSProperties}
                    />
                  ) : null,
                )}
              </div>
              <ul className={styles.progressKey}>
                <li data-status="done">{stats.byStatus.done} done</li>
                <li data-status="drafted">{stats.byStatus.drafted} drafted</li>
                <li data-status="idea">{stats.byStatus.idea} still ideas</li>
              </ul>
            </>
          )}
          <p className={styles.dashCounts}>
            {[
              ...stats.units.map((u) => plural(u.count, u.label.toLowerCase())),
              plural(stats.scenes, 'scene'),
            ].join(' · ')}
          </p>
        </Panel>

        <Panel title="Subplots & clues">
          {plan.threads.length === 0 && clues.length === 0 ? (
            <p className={styles.muted}>
              Subplots and clues you add in their tabs are summed up here.
            </p>
          ) : (
            <ul className={styles.dashList}>
              {plan.threads.map((t) => {
                const n = stats.scenes
                  ? plural(plan.outline.nodes.length && countScenesIn(plan, t.id), 'scene')
                  : ''
                return (
                  <li key={t.id}>
                    <span
                      className={styles.threadDot}
                      style={{ '--thread': `var(--color-cat-${t.color})` } as CSSProperties}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className={styles.dashLinkButton}
                      onClick={() => onView('threads')}
                    >
                      {t.name || 'Untitled subplot'}
                    </button>
                    <span className={styles.dashMeta}>{n}</span>
                  </li>
                )
              })}
              {clues.length > 0 && (
                <li>
                  <button
                    type="button"
                    className={styles.dashLinkButton}
                    onClick={() => onView('clues')}
                  >
                    {plural(clues.length, 'clue')}
                  </button>
                  <span className={styles.dashMeta} data-alert={openClues > 0 || undefined}>
                    {openClues ? `${openClues} still open` : 'all paid off'}
                  </span>
                </li>
              )}
            </ul>
          )}
        </Panel>
      </aside>
    </div>
  )
}

function countScenesIn(plan: StoryPlan, threadId: ID): number {
  let n = 0
  const walk = (nodes: StoryPlan['outline']['nodes']) =>
    nodes.forEach((x) => {
      if (x.kind === 'scene' && x.threads?.includes(threadId)) n++
      walk(x.children)
    })
  walk(plan.outline.nodes)
  return n
}
