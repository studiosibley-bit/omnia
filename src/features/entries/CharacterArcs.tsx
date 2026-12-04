/**
 * A character's arc on their own page (audit L8): what they want and need,
 * the flaw in the way, who they are at the start and the end, and the steps
 * of their journey — the same arc as the story planner's Characters tab,
 * edited in either place. Characters in a story without an arc yet get a
 * button to start following one.
 */
import { ArrowRight, Plus } from 'lucide-react'
import { Link } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { readText } from '../../core/mentions'
import type { Entity, PlanArc, Project, StoryPlan } from '../../core/model/types'
import { arcJourney, currentPlan, newArc, presence } from '../../core/plans'
import { storiesOf } from '../../core/projectLinks'
import { newId } from '../../core/ids'
import { Button } from '../../ui/Button'
import { plural } from '../../ui/format'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { usePlanEdit } from '../planner/usePlanEdit'
import { Block } from './parts'
import styles from './layouts/layouts.module.css'

export function CharacterArcs({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const stories = storiesOf(doc)
    .map((story) => ({ story, plan: currentPlan(doc, story.id) }))
    .filter((x): x is { story: Project; plan: StoryPlan } => !!x.plan)
  const arcs = stories.flatMap(({ story, plan }) =>
    plan.arcs.filter((a) => a.entityId === entity.id).map((arc) => ({ story, plan, arc })),
  )
  // Stories they're in (or any story, if there's just one) without an arc for them yet.
  const could = stories.filter(
    ({ plan }) =>
      !plan.arcs.some((a) => a.entityId === entity.id) &&
      (stories.length === 1 || presence(plan, entity.id).length > 0),
  )
  if (arcs.length === 0 && could.length === 0) return null
  return (
    <>
      {arcs.map(({ story, plan, arc }) => (
        <ArcBlock
          key={arc.id}
          doc={doc}
          story={story}
          plan={plan}
          arc={arc}
          many={stories.length > 1}
        />
      ))}
      {arcs.length === 0 &&
        could.map(({ story, plan }) => (
          <FollowArc
            key={story.id}
            story={story}
            plan={plan}
            entity={entity}
            many={stories.length > 1}
          />
        ))}
    </>
  )
}

function FollowArc({
  story,
  plan,
  entity,
  many,
}: {
  story: Project
  plan: StoryPlan
  entity: Entity
  many: boolean
}) {
  const edit = usePlanEdit(plan.id)
  return (
    <Block title={many ? `Arc in ${story.title || 'Untitled story'}` : 'Arc'}>
      <p className={styles.muted}>
        How does {entity.title || 'this character'} change over the story? Follow their arc to note
        what they want and need, the flaw in the way, and the turning points.
      </p>
      <div className={styles.writingActions}>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => edit('Add arc', (p) => ({ arcs: [...p.arcs, newArc(entity.id, newId)] }))}
        >
          <Plus size={14} aria-hidden="true" /> Follow their arc
        </Button>
      </div>
    </Block>
  )
}

function ArcBlock({
  doc,
  story,
  plan,
  arc,
  many,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  arc: PlanArc
  many: boolean
}) {
  const edit = usePlanEdit(plan.id)
  const base = `/space/${doc.space.id}/story/${story.id}`
  const journey = arcJourney(plan, arc)
  const scenes = presence(plan, arc.entityId)
  const setArc = (changes: Partial<PlanArc>, field: string) =>
    edit(
      'Edit arc',
      (p) => ({ arcs: p.arcs.map((a) => (a.id === arc.id ? { ...a, ...changes } : a)) }),
      `arc-${field}:${arc.id}`,
    )
  const text = (
    field: 'want' | 'need' | 'flaw' | 'conflict' | 'start' | 'end',
    label: string,
    hint: string,
  ) => (
    <label className={styles.arcField}>
      <span className={styles.arcLabel}>{label}</span>
      <MentionTextarea
        className={styles.arcInput}
        value={arc[field] ?? ''}
        aria-label={label}
        placeholder={hint}
        onChange={(v) => setArc({ [field]: v }, field)}
      />
    </label>
  )
  return (
    <Block
      title={many ? `Arc in ${story.title || 'Untitled story'}` : 'Arc'}
      action={
        <Link to={`${base}?view=arcs`} className={styles.writingLink}>
          {arc.shape ? arc.shape.split(' — ')[0] : 'In the planner'}{' '}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      }
    >
      <div className={styles.arcGrid}>
        {text('want', 'Wants', 'The goal they chase')}
        {text('need', 'Needs', 'What they really need')}
        {text('flaw', 'Flaw or fear', 'The wound, lie or fear in the way')}
        {text('conflict', 'Inner conflict', 'The fight inside them')}
        {text('start', 'Starts as', 'Who are they at the start?')}
        {text('end', 'Ends as', 'Who have they become?')}
      </div>
      <h3 className={styles.arcLabel}>
        Journey · {plural(journey.length, 'step')} across {plural(scenes.length, 'scene')}
      </h3>
      {journey.length === 0 ? (
        <p className={styles.muted}>
          No steps yet — add turning points to their journey in the story’s Characters tab.
        </p>
      ) : (
        <ol className={styles.arcSteps}>
          {journey.map((j) => (
            <li key={j.moment.id}>
              <Link to={`${base}?scene=${j.scene.scene.id}`} className={styles.arcScene}>
                Scene {j.scene.number}
              </Link>
              <span>
                {j.moment.kind && <strong>{j.moment.kind}: </strong>}
                {readText(j.moment.text) || readText(j.scene.scene.text) || 'A step'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Block>
  )
}
