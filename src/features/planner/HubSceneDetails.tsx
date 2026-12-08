/**
 * The overview's Scene Details panel (D52, from the mockup): Title, Summary,
 * Location, Time, Characters, Purpose, Notes — for whichever scene is picked
 * anywhere on the overview. Everything saves as you type; "Open full scene"
 * opens the scene's whole workspace (threads, clues, turning points, pictures…).
 */
import {
  CalendarClock,
  Check,
  Diamond,
  Ellipsis,
  MapPin,
  Maximize2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { readText } from '../../core/mentions'
import { ageAt } from '../../core/lifeDates'
import type { Entity, ID, PlanNode, SceneStatus, StoryPlan } from '../../core/model/types'
import { scenesInOrder, setNodeFields } from '../../core/plans'
import { trashScene } from '../../core/trash'
import { pickEvent } from '../../core/storyTime'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { StoredImage } from '../../ui/ImageSlot'
import { LineInput } from '../../ui/LineInput'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { initials } from '../entries/display'
import { EntryLink, entryPath } from '../entries/parts'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { Pick } from './SceneDetails'
import type { PlanEdit } from './usePlanEdit'
import { WriteSceneButton } from './WriteSceneButton'
import styles from './Hub.module.css'

const STATUS: Array<{ value: SceneStatus; label: string }> = [
  { value: 'idea', label: 'Idea' },
  { value: 'drafted', label: 'Drafted' },
  { value: 'done', label: 'Done' },
]

export function HubSceneDetails({
  doc,
  plan,
  scene,
  edit,
  onOpen,
  onCleared,
  inWriting,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  scene: PlanNode | undefined
  edit: PlanEdit
  onOpen: (id: ID) => void
  /** The scene was deleted. */
  onCleared: () => void
  /** Shown beside the scene's own writing (audit L2): no "Write" button. */
  inWriting?: boolean
}) {
  const { perform, undo } = useActions()
  const ref = useMemo(
    () => (scene ? scenesInOrder(plan.outline).find((r) => r.scene.id === scene.id) : undefined),
    [plan.outline, scene],
  )

  if (!scene) {
    return (
      <div className={styles.detailsBody}>
        <p className={styles.muted}>
          No scenes yet. Add one with “Add scene” below, or in the outline.
        </p>
      </div>
    )
  }

  const set = (label: string, changes: Partial<PlanNode>, key?: string) =>
    edit(label, (p) => ({ outline: setNodeFields(p.outline, scene.id, changes) }), key)
  const place = scene.placeId ? doc.entities[scene.placeId] : undefined
  const event = scene.eventId ? doc.entities[scene.eventId] : undefined
  const cast = (scene.cast ?? []).map((id) => doc.entities[id]).filter((e) => e && !e.deletedAt)
  const where = [ref?.act?.text, ref?.group?.text]
    .filter(Boolean)
    .map((t) => readText(t!))
    .join(' › ')

  return (
    <div className={styles.detailsBody}>
      <p className={styles.detailsWhere} title={where}>
        Scene {ref?.number}
        {where && ` · ${where}`}
      </p>

      <Field label="Title">
        <MentionTextarea
          className={styles.input}
          value={scene.text}
          aria-label="Scene title"
          placeholder="What happens?"
          singleLine
          onChange={(text) =>
            set('Edit scene', { text: text.replace(/\n/g, ' ') }, `scene-text:${scene.id}`)
          }
        />
      </Field>

      <Field label="Summary">
        <MentionTextarea
          className={styles.input}
          value={scene.summary ?? ''}
          aria-label="Summary"
          placeholder="A few lines — @mention anyone"
          onChange={(summary) => set('Edit summary', { summary }, `scene-summary:${scene.id}`)}
        />
      </Field>

      <Field label="Where">
        {place ? (
          <span className={styles.valueRow}>
            <MapPin size={14} aria-hidden="true" />
            <EntryLink doc={doc} entity={place} className={styles.valueText} />
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear location"
              onClick={() => set('Clear place', { placeId: null })}
            >
              <X size={12} />
            </button>
          </span>
        ) : (
          <Pick
            doc={doc}
            label="Choose a place"
            prefer="location"
            onPick={(placeId) => set('Scene place', { placeId })}
            trigger={
              <button type="button" className={styles.pickRow}>
                <MapPin size={14} aria-hidden="true" /> Choose a place…
              </button>
            }
          />
        )}
      </Field>

      <Field label="When in the story">
        <span className={styles.valueRow} data-input>
          <CalendarClock size={14} aria-hidden="true" />
          <LineInput
            className={styles.lineBare}
            value={scene.when ?? ''}
            aria-label="When it happens in the story"
            placeholder="e.g. Day 3, evening"
            onChange={(when) => set('Scene time', { when }, `when:${scene.id}`)}
          />
        </span>
      </Field>

      <Field label="Event">
        {event && !event.deletedAt ? (
          <span className={styles.valueRow}>
            <CalendarClock size={14} aria-hidden="true" />
            <EntryLink doc={doc} entity={event} className={styles.valueText} />
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear event"
              onClick={() => set('Clear event', { eventId: null })}
            >
              <X size={12} />
            </button>
          </span>
        ) : (
          <Pick
            doc={doc}
            label="Shows a world event"
            prefer="event"
            only
            onPick={(eventId) => set('Scene event', pickEvent(doc, scene, eventId))}
            trigger={
              <button type="button" className={styles.pickRow}>
                <CalendarClock size={14} aria-hidden="true" /> Shows a world event…
              </button>
            }
          />
        )}
      </Field>

      <Field label="Who’s in it">
        <div className={styles.avatars}>
          {cast.map((e) => (
            <span key={e!.id} className={styles.avatarWrap}>
              <Link
                to={entryPath(doc, e!.id)}
                className={styles.avatar}
                // With their age at this scene's time, when it can be told (D119).
                aria-label={withAge(e!, scene.when)}
                title={withAge(e!, scene.when)}
              >
                <StoredImage id={e!.imageIds[0]} alt="" fallback={<>{initials(e!.title)}</>} />
              </Link>
              <button
                type="button"
                className={styles.avatarX}
                aria-label={`Remove ${e!.title} from the scene`}
                onClick={() =>
                  set('Remove from scene', {
                    cast: (scene.cast ?? []).filter((x) => x !== e!.id),
                  })
                }
              >
                <X size={10} />
              </button>
            </span>
          ))}
          <Pick
            doc={doc}
            label="Add someone to the scene"
            prefer="character"
            exclude={new Set(scene.cast ?? [])}
            onPick={(id) => set('Add to scene', { cast: [...(scene.cast ?? []), id] })}
            trigger={
              <button
                type="button"
                className={styles.avatarAdd}
                aria-label="Add someone to the scene"
              >
                <Plus size={16} />
              </button>
            }
          />
        </div>
      </Field>

      <Field label="Purpose">
        <MentionTextarea
          className={styles.input}
          value={scene.purpose ?? ''}
          aria-label="Purpose"
          placeholder="What does this scene do for the story?"
          onChange={(purpose) => set('Edit purpose', { purpose }, `purpose:${scene.id}`)}
        />
      </Field>

      <Field label="Notes">
        <MentionTextarea
          className={`${styles.input} ${styles.notes}`}
          value={scene.description ?? ''}
          aria-label="Notes"
          placeholder="Add any additional notes…"
          onChange={(description) => set('Edit notes', { description }, `description:${scene.id}`)}
        />
      </Field>

      <div className={styles.detailsFoot}>
        {!inWriting && (
          <WriteSceneButton doc={doc} plan={plan} sceneId={scene.id} className={styles.grow} />
        )}
        <Button
          variant="secondary"
          iconOnly
          aria-label="Open the full scene plan"
          title="Open the full scene plan"
          onClick={() => onOpen(scene.id)}
        >
          <Maximize2 size={14} />
        </Button>
        <Menu
          align="end"
          trigger={
            <Button variant="secondary" iconOnly aria-label="More for this scene">
              <Ellipsis size={16} />
            </Button>
          }
          items={[
            ...STATUS.map((s) => ({
              label: `Progress: ${s.label}`,
              icon: (scene.status ?? 'idea') === s.value ? Check : undefined,
              onSelect: () => set('Scene progress', { status: s.value }),
            })),
            {
              label: scene.keyEvent ? 'Not a key event' : 'Mark as a key event',
              icon: Diamond,
              onSelect: () => set('Key event', { keyEvent: !scene.keyEvent }),
            },
            {
              label: 'Delete scene',
              icon: Trash2,
              danger: true,
              onSelect: () => {
                perform('Delete scene', (ctx, d) => trashScene(d!, plan.id, scene.id, ctx))
                onCleared()
                toast(`Moved “${readText(scene.text) || 'Untitled scene'}” to the Trash`, {
                  action: { label: 'Undo', run: () => undo() },
                })
              },
            },
          ]}
        />
      </div>
    </div>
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

/** "Wren Calloway, 17" — a name with its age at a story time, when there is one. */
function withAge(e: Entity, when: string | null | undefined): string {
  const name = e.title || 'Untitled'
  const age = ageAt(e, when)
  return age === null ? name : `${name}, ${age}`
}
