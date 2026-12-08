/**
 * Everything about one scene, beside the outline or the board: what happens,
 * who and where, its threads, the clues it plants or pays off, and the
 * turning points it holds for each character's arc.
 */
import { Hourglass, Maximize2, Plus, X } from 'lucide-react'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { typesForNew, type SpaceDoc } from '../../core/doc'
import { createEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { newId } from '../../core/ids'
import { readText } from '../../core/mentions'
import { ageAt } from '../../core/lifeDates'
import type { Entity, ID, PlanNode, SceneStatus, StoryPlan } from '../../core/model/types'
import {
  addThread,
  sceneEntityIds,
  scenesInOrder,
  setNodeFields,
  unplaceScene,
} from '../../core/plans'
import { pickEvent, sameTimeAs, storyTimeline } from '../../core/storyTime'
import { LineInput } from '../../ui/LineInput'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import { EntityPicker } from '../entries/EntityPicker'
import { EntryLink } from '../entries/parts'
import { MentionTextarea } from '../mentions/MentionTextarea'
import type { PlanEdit } from './usePlanEdit'
import { WriteSceneButton } from './WriteSceneButton'
import styles from './Planner.module.css'

const STATUS: Array<{ value: SceneStatus; label: string }> = [
  { value: 'idea', label: 'Idea' },
  { value: 'drafted', label: 'Drafted' },
  { value: 'done', label: 'Done' },
]

export function SceneDetails({
  doc,
  plan,
  scene,
  edit,
  onClose,
  onOpen,
  embedded = false,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  scene: PlanNode
  edit: PlanEdit
  onClose: () => void
  /** Open the scene's full workspace. */
  onOpen?: () => void
  /** Inside the workspace: no header, title or summary (the workspace has them). */
  embedded?: boolean
}) {
  const { undo } = useActions()
  const ref = useMemo(
    () => scenesInOrder(plan.outline).find((r) => r.scene.id === scene.id),
    [plan.outline, scene.id],
  )
  const timeline = useMemo(() => storyTimeline(plan), [plan])
  const timed = timeline.told.find((t) => t.ref.scene.id === scene.id)
  const together = sameTimeAs(timeline, scene)
  const set = (label: string, changes: Partial<PlanNode>, key?: string) =>
    edit(label, (p) => ({ outline: setNodeFields(p.outline, scene.id, changes) }), key)

  const entity = (id: ID | null | undefined) => (id ? doc.entities[id] : undefined)
  const pov = entity(scene.povId)
  const place = entity(scene.placeId)
  const event = entity(scene.eventId)
  const cast = (scene.cast ?? []).map((id) => entity(id)).filter((e) => e && !e.deletedAt)
  const mentioned = [
    ...sceneEntityIds({ ...scene, cast: [], povId: null, placeId: null, eventId: null }),
  ]
    .filter(
      (id) =>
        !(scene.cast ?? []).includes(id) &&
        id !== scene.povId &&
        id !== scene.placeId &&
        id !== scene.eventId,
    )
    .map((id) => entity(id))
    .filter((e) => e && !e.deletedAt)

  const where = ref
    ? [ref.act?.text, ref.group?.text]
        .filter(Boolean)
        .map((t) => readText(t!))
        .join(' › ')
    : ''

  return (
    <aside
      className={embedded ? styles.detailsEmbedded : styles.details}
      aria-label={`Scene ${ref?.number ?? ''} details`}
    >
      {!embedded && (
        <header className={styles.detailsHead}>
          <span className={styles.detailsEyebrow}>
            Scene {ref?.number}
            {where && <span> · {where}</span>}
          </span>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Close scene details"
            onClick={onClose}
          >
            <X size={15} />
          </Button>
        </header>
      )}
      {!embedded && (
        <div className={styles.sceneActions}>
          <WriteSceneButton doc={doc} plan={plan} sceneId={scene.id} />
          {onOpen && (
            <Button variant="secondary" size="sm" onClick={onOpen}>
              <Maximize2 size={13} aria-hidden="true" /> Open workspace
            </Button>
          )}
        </div>
      )}

      {!embedded && (
        <MentionTextarea
          className={styles.detailsTitle}
          value={scene.text}
          aria-label="Scene"
          placeholder="What happens?"
          singleLine
          onChange={(text) =>
            set('Edit scene', { text: text.replace(/\n/g, ' ') }, `scene-text:${scene.id}`)
          }
        />
      )}
      <Segmented
        label="Progress"
        options={STATUS}
        value={scene.status ?? 'idea'}
        onChange={(status) => set('Scene progress', { status })}
      />

      <Field label="When in the story">
        <LineInput
          value={scene.when ?? ''}
          placeholder="e.g. Day 3, evening"
          aria-label="When it happens in the story"
          onChange={(when) => set('Scene time', { when }, `when:${scene.id}`)}
        />
        {timed?.goesBackBefore && (
          <p className={styles.muted}>
            A flashback — it happens before scene {timed.goesBackBefore.number}, which is told
            first.
          </p>
        )}
        {together.length > 0 && (
          <p className={styles.muted}>
            At the same time as {together.map((r) => `scene ${r.number}`).join(', ')}.
          </p>
        )}
        {scene.when?.trim() && !timed?.key && (
          <p className={styles.muted}>Add a number (a day, a year) to place it on the timeline.</p>
        )}
      </Field>

      {!embedded && (
        <Field label="Summary">
          <MentionTextarea
            className={styles.detailsText}
            value={scene.summary ?? ''}
            aria-label="Summary"
            placeholder="A few lines — @mention anyone or anything"
            onChange={(summary) => set('Edit summary', { summary }, `scene-summary:${scene.id}`)}
          />
        </Field>
      )}

      <Field label="Point of view">
        {pov ? (
          <Chip onRemove={() => set('Clear point of view', { povId: null })}>
            <EntryLink doc={doc} entity={pov} />
            <Age entity={pov} when={scene.when} />
          </Chip>
        ) : (
          <Pick
            doc={doc}
            label="Whose eyes?"
            prefer="character"
            onPick={(povId) => set('Point of view', { povId })}
          />
        )}
      </Field>

      <Field label="Where">
        {place ? (
          <Chip onRemove={() => set('Clear place', { placeId: null })}>
            <EntryLink doc={doc} entity={place} />
          </Chip>
        ) : (
          <Pick
            doc={doc}
            label="Choose a place"
            prefer="location"
            onPick={(placeId) => set('Scene place', { placeId })}
          />
        )}
      </Field>

      <Field label="Event">
        {event && !event.deletedAt ? (
          <Chip onRemove={() => set('Clear event', { eventId: null })}>
            <EntryLink doc={doc} entity={event} />
          </Chip>
        ) : (
          <Pick
            doc={doc}
            label="Shows a world event"
            prefer="event"
            only
            onPick={(eventId) => set('Scene event', pickEvent(doc, scene, eventId))}
          />
        )}
      </Field>

      <Field label="Who’s in it">
        <div className={styles.chips}>
          {cast.map((e) => (
            <Chip
              key={e!.id}
              onRemove={() =>
                set('Remove from scene', { cast: (scene.cast ?? []).filter((x) => x !== e!.id) })
              }
            >
              <EntryLink doc={doc} entity={e!} />
              <Age entity={e!} when={scene.when} />
            </Chip>
          ))}
          <Pick
            doc={doc}
            label="Add"
            prefer="character"
            exclude={new Set(scene.cast ?? [])}
            onPick={(id) => set('Add to scene', { cast: [...(scene.cast ?? []), id] })}
          />
        </div>
        {mentioned.length > 0 && (
          <p className={styles.muted}>
            Also mentioned: {mentioned.map((e) => e!.title).join(', ')}
          </p>
        )}
      </Field>

      <Field label="Threads">
        <Threads plan={plan} scene={scene} edit={edit} set={set} />
      </Field>

      <Field label="Clues">
        <Clues plan={plan} scene={scene} edit={edit} />
      </Field>

      <Field label="Character arcs">
        <ArcMoments doc={doc} plan={plan} scene={scene} edit={edit} />
      </Field>

      {!embedded && (
        // Not sure where it belongs after all (D66): back to the waiting list, nothing lost.
        <Button
          variant="ghost"
          size="sm"
          className={styles.unplace}
          title="Take it out of the outline and keep it on the Not placed yet list"
          onClick={() => {
            const name = readText(scene.text) || 'This scene'
            edit('Not placed yet', (p) => unplaceScene(p, scene.id))
            onClose()
            toast(`“${name}” is waiting in Not placed yet`, {
              action: { label: 'Undo', run: () => undo() },
            })
          }}
        >
          <Hourglass size={13} aria-hidden="true" /> Not sure where it goes yet
        </Button>
      )}
    </aside>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      {children}
    </div>
  )
}

/** "17" after a name: their age at this scene's time, when Born and the time both give a year (D119). */
function Age({ entity, when }: { entity: Entity; when: string | null | undefined }) {
  const age = ageAt(entity, when)
  if (age === null) return null
  return (
    <span className={styles.age} title={`${age} at this scene’s time`}>
      , {age}
    </span>
  )
}

export function Chip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <span className={styles.chip}>
      {children}
      <button type="button" className={styles.chipX} aria-label="Remove" onClick={onRemove}>
        <X size={12} />
      </button>
    </span>
  )
}

export function Pick({
  doc,
  label,
  onPick,
  exclude = new Set(),
  prefer,
  only = false,
  trigger,
}: {
  doc: SpaceDoc
  label: string
  /** Replaces the "+ label" chip. */
  trigger?: ReactNode
  onPick: (id: ID) => void
  exclude?: ReadonlySet<ID>
  /** The kind offered first for a new name ('character', 'location'). */
  prefer?: string
  /** Offer only entries of the `prefer` kind (when the space has it). */
  only?: boolean
}) {
  const { perform } = useActions()
  const preferred = Object.values(doc.entityTypes).find(
    (t) => t.presetKey === prefer && !t.deletedAt,
  )
  const limit = only && preferred ? new Set([preferred.id]) : undefined
  return (
    <EntityPicker
      doc={doc}
      exclude={exclude}
      onPick={onPick}
      typeIds={limit}
      // Someone or somewhere new can be made right here, details later.
      createTypes={limit && preferred ? [preferred] : typesForNew(doc, preferred?.id)}
      onCreate={(title, typeId) => {
        if (!typeId) return
        const made = perform(`Create ${title}`, (ctx, d) =>
          createEntity(d!, { typeId, title }, ctx),
        )
        if (made) onPick(made.entity.id)
      }}
      label={label}
      trigger={
        trigger ?? (
          <button type="button" className={styles.addChip}>
            <Plus size={12} aria-hidden="true" /> {label}
          </button>
        )
      }
    />
  )
}

function Threads({
  plan,
  scene,
  edit,
  set,
}: {
  plan: StoryPlan
  scene: PlanNode
  edit: PlanEdit
  set: (label: string, changes: Partial<PlanNode>) => void
}) {
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const on = new Set(scene.threads ?? [])
  const toggle = (id: ID) =>
    set(on.has(id) ? 'Remove thread' : 'Add thread', {
      threads: on.has(id) ? [...on].filter((x) => x !== id) : [...on, id],
    })
  function create() {
    const n = name.trim()
    setNaming(false)
    setName('')
    if (!n) return
    edit('New thread', (p) => {
      const { thread, threads } = addThread(p, n, newId)
      return {
        threads,
        outline: setNodeFields(p.outline, scene.id, { threads: [...on, thread.id] }),
      }
    })
  }
  return (
    <div className={styles.chips}>
      {plan.threads.map((t) => (
        <button
          key={t.id}
          type="button"
          className={styles.threadChip}
          aria-pressed={on.has(t.id)}
          style={{ '--thread': `var(--color-cat-${t.color})` } as CSSProperties}
          onClick={() => toggle(t.id)}
        >
          {t.name}
        </button>
      ))}
      {naming ? (
        <input
          className={styles.inlineInput}
          autoFocus
          value={name}
          placeholder="e.g. The romance"
          aria-label="New thread"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') create()
            if (e.key === 'Escape') setNaming(false)
          }}
          onBlur={create}
        />
      ) : (
        <button type="button" className={styles.addChip} onClick={() => setNaming(true)}>
          <Plus size={12} aria-hidden="true" /> Thread
        </button>
      )}
    </div>
  )
}

function Clues({ plan, scene, edit }: { plan: StoryPlan; scene: PlanNode; edit: PlanEdit }) {
  const planted = plan.clues.filter((c) => c.plantedIn === scene.id)
  const paid = plan.clues.filter((c) => c.revealedIn === scene.id)
  const payable = plan.clues.filter((c) => !c.revealedIn && c.plantedIn !== scene.id)
  const setClue = (
    id: ID,
    changes: Partial<StoryPlan['clues'][number]>,
    label: string,
    key?: string,
  ) =>
    edit(
      label,
      (p) => ({ clues: p.clues.map((c) => (c.id === id ? { ...c, ...changes } : c)) }),
      key,
    )
  return (
    <div className={styles.clues}>
      {planted.map((c) => (
        <div key={c.id} className={styles.clueRow}>
          <span className={styles.clueTag}>Planted</span>
          <MentionTextarea
            className={styles.clueText}
            value={c.text}
            aria-label="Clue"
            placeholder="What’s the clue?"
            autoFocus={!c.text}
            singleLine
            onChange={(text) => setClue(c.id, { text }, 'Edit clue', `clue:${c.id}`)}
          />
          <button
            type="button"
            className={styles.chipX}
            aria-label="Not planted here"
            onClick={() => setClue(c.id, { plantedIn: null }, 'Unplant clue')}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      {paid.map((c) => (
        <div key={c.id} className={styles.clueRow}>
          <span className={styles.clueTag} data-paid>
            Paid off
          </span>
          <span className={styles.clueText}>{c.text || 'Untitled clue'}</span>
          <button
            type="button"
            className={styles.chipX}
            aria-label="Not paid off here"
            onClick={() => setClue(c.id, { revealedIn: null }, 'Unreveal clue')}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      <div className={styles.chips}>
        <button
          type="button"
          className={styles.addChip}
          onClick={() =>
            edit('Plant a clue', (p) => ({
              clues: [...p.clues, { id: newId(), text: '', plantedIn: scene.id, revealedIn: null }],
            }))
          }
        >
          <Plus size={12} aria-hidden="true" /> Plant a clue
        </button>
        {payable.length > 0 && (
          <Menu
            align="start"
            trigger={
              <button type="button" className={styles.addChip}>
                <Plus size={12} aria-hidden="true" /> Pay one off
              </button>
            }
            items={payable.map((c) => ({
              label: c.text || 'Untitled clue',
              onSelect: () => setClue(c.id, { revealedIn: scene.id }, 'Pay off clue'),
            }))}
          />
        )}
      </div>
    </div>
  )
}

function ArcMoments({
  doc,
  plan,
  scene,
  edit,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  scene: PlanNode
  edit: PlanEdit
}) {
  const here = plan.arcs.flatMap((a) =>
    a.moments.filter((m) => m.sceneId === scene.id).map((m) => ({ arc: a, moment: m })),
  )
  const without = plan.arcs.filter((a) => !a.moments.some((m) => m.sceneId === scene.id))
  if (plan.arcs.length === 0) {
    return (
      <p className={styles.muted}>
        Follow a character’s change in the Arcs tab, then mark their turning points here.
      </p>
    )
  }
  const name = (id: ID) => doc.entities[id]?.title || 'Someone'
  const setMoment = (arcId: ID, momentId: ID, text: string | null) =>
    edit(
      text === null ? 'Remove turning point' : 'Edit turning point',
      (p) => ({
        arcs: p.arcs.map((a) =>
          a.id !== arcId
            ? a
            : {
                ...a,
                moments:
                  text === null
                    ? a.moments.filter((m) => m.id !== momentId)
                    : a.moments.map((m) => (m.id === momentId ? { ...m, text } : m)),
              },
        ),
      }),
      text === null ? undefined : `moment:${momentId}`,
    )
  return (
    <div className={styles.clues}>
      {here.map(({ arc, moment }) => (
        <div key={moment.id} className={styles.clueRow}>
          <span className={styles.clueTag} title={moment.kind || undefined}>
            {name(arc.entityId)}
            {moment.kind ? ` · ${moment.kind}` : ''}
          </span>
          <MentionTextarea
            className={styles.clueText}
            value={moment.text}
            aria-label={`${name(arc.entityId)}’s turning point`}
            placeholder="How do they change here?"
            autoFocus={!moment.text}
            singleLine
            onChange={(text) => setMoment(arc.id, moment.id, text)}
          />
          <button
            type="button"
            className={styles.chipX}
            aria-label="Remove turning point"
            onClick={() => setMoment(arc.id, moment.id, null)}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      {without.length > 0 && (
        <Menu
          align="start"
          trigger={
            <button type="button" className={styles.addChip}>
              <Plus size={12} aria-hidden="true" /> Step on the journey of…
            </button>
          }
          items={without.map((a) => ({
            label: name(a.entityId),
            onSelect: () =>
              edit('Add turning point', (p) => ({
                arcs: p.arcs.map((x) =>
                  x.id === a.id
                    ? {
                        ...x,
                        moments: [
                          ...x.moments,
                          { id: newId(), sceneId: scene.id, text: '', kind: 'Turning point' },
                        ],
                      }
                    : x,
                ),
              })),
          }))}
        />
      )}
    </div>
  )
}
