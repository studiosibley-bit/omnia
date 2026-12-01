/**
 * The story's timeline (D51): the scenes in the order they're told, or in
 * the order they happen. Same scenes, same data as the outline and board —
 * the only new thing is each scene's time ("Day 3, evening"), typed here or
 * in its details.
 *
 * `compact` is the overview's version: no typing, a click opens the scene.
 */
import { CornerUpLeft, Layers } from 'lucide-react'
import { useMemo, type CSSProperties } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { plainText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import { setNodeFields } from '../../core/plans'
import { storyTimeline, type TimedScene } from '../../core/storyTime'
import { LineInput } from '../../ui/LineInput'
import { Segmented } from '../../ui/Segmented'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

export type TimelineOrder = 'told' | 'story'

export const ORDER_OPTIONS: Array<{ value: TimelineOrder; label: string }> = [
  { value: 'told', label: 'Narrative order' },
  { value: 'story', label: 'Chronological' },
]

export function PlanTimeline({
  plan,
  edit,
  order,
  onOrder,
  selectedId,
  onSelect,
  compact = false,
}: {
  doc?: SpaceDoc
  plan: StoryPlan
  edit?: PlanEdit
  order: TimelineOrder
  onOrder: (order: TimelineOrder) => void
  selectedId: ID | null
  onSelect: (id: ID) => void
  compact?: boolean
}) {
  const timeline = useMemo(() => storyTimeline(plan), [plan])
  const threadColor = new Map(plan.threads.map((t) => [t.id, t.color]))
  const setWhen =
    !compact && edit
      ? (id: ID, when: string) =>
          edit(
            'Scene time',
            (p) => ({ outline: setNodeFields(p.outline, id, { when }) }),
            `when:${id}`,
          )
      : undefined

  const card = (t: TimedScene, opts: { showWhen: boolean; told?: boolean }) => {
    const s = t.ref.scene
    const title = plainText(s.text) || 'Untitled scene'
    const color = s.threads?.map((id) => threadColor.get(id)).find(Boolean)
    return (
      <li
        key={s.id}
        className={styles.tlCard}
        data-selected={selectedId === s.id || undefined}
        style={color ? ({ '--thread': `var(--color-cat-${color})` } as CSSProperties) : undefined}
        data-thread={color ? '' : undefined}
      >
        <button
          type="button"
          className={styles.tlCardMain}
          onClick={() => onSelect(s.id)}
          aria-label={`Scene ${t.ref.number}: ${title}`}
        >
          <span className={styles.cardNo}>
            {opts.told ? `Told as scene ${t.ref.number}` : `Scene ${t.ref.number}`}
          </span>
          <span className={styles.tlTitle} title={title}>
            {title}
          </span>
        </button>
        {opts.showWhen &&
          (setWhen ? (
            <LineInput
              className={styles.tlWhen}
              value={s.when ?? ''}
              placeholder="When?"
              aria-label={`When scene ${t.ref.number} happens`}
              onChange={(when) => setWhen(s.id, when)}
            />
          ) : (
            t.when && (
              <span className={styles.tlWhenText} title={t.when}>
                {t.when}
              </span>
            )
          ))}
        {t.goesBackBefore && (
          <span className={styles.tlBadge}>
            <CornerUpLeft size={11} aria-hidden="true" /> Flashback · before scene{' '}
            {t.goesBackBefore.number}
          </span>
        )}
      </li>
    )
  }

  // Narrative order: scenes grouped under their act, in reading order.
  const groups: Array<{ key: string; label: string; scenes: TimedScene[] }> = []
  for (const t of timeline.told) {
    const act = t.ref.act
    const last = groups[groups.length - 1]
    const key = act?.id ?? 'none'
    if (last && last.key === key) last.scenes.push(t)
    else
      groups.push({ key, label: act ? plainText(act.text) || 'Untitled' : 'Scenes', scenes: [t] })
  }

  return (
    <div className={compact ? styles.tlCompact : styles.tool}>
      {!compact && (
        <p className={styles.toolLede}>
          When things happen in the story, against the order you tell them. Give a scene a time —
          “Day 3, evening”, “Spring 412”, “14:00” — and it’s placed by the numbers in it. Scenes
          told out of order show as flashbacks; scenes at the same time sit together.
        </p>
      )}
      {!compact && (
        <Segmented
          label="Timeline order"
          options={ORDER_OPTIONS}
          value={order}
          onChange={onOrder}
        />
      )}

      {timeline.told.length === 0 ? (
        <p className={styles.muted}>
          Add scenes in the Outline or Board to see them on the timeline.
        </p>
      ) : order === 'told' ? (
        <div className={styles.tlTrack} role="list" aria-label="Scenes in the order they’re told">
          {groups.map((g, i) => (
            <section key={`${g.key}:${i}`} className={styles.tlGroup} role="listitem">
              <h3 className={styles.tlGroupHead} title={g.label}>
                {g.label}
              </h3>
              <ol className={styles.tlRow}>{g.scenes.map((t) => card(t, { showWhen: true }))}</ol>
            </section>
          ))}
        </div>
      ) : (
        <>
          {timeline.moments.length === 0 ? (
            <p className={styles.muted}>
              No scene has a time yet. Type one on any scene (in Narrative order, or in the scene’s
              details) to see the story in the order it happens.
            </p>
          ) : (
            <div
              className={styles.tlTrack}
              role="list"
              aria-label="Scenes in the order they happen"
            >
              {timeline.moments.map((m) => (
                <div
                  key={m.scenes[0]!.ref.scene.id}
                  className={styles.tlMomentWrap}
                  role="listitem"
                >
                  {m.gap && (
                    <div className={styles.tlGap} aria-label={m.gap}>
                      <span>{m.gap}</span>
                    </div>
                  )}
                  <section className={styles.tlGroup}>
                    <h3 className={styles.tlGroupHead} title={m.label}>
                      {m.label}
                      {m.scenes.length > 1 && (
                        <span className={styles.tlSame}>
                          <Layers size={11} aria-hidden="true" /> at the same time
                        </span>
                      )}
                    </h3>
                    <ol className={styles.tlStack}>
                      {m.scenes.map((t) => card(t, { showWhen: false, told: true }))}
                    </ol>
                  </section>
                </div>
              ))}
            </div>
          )}
          {timeline.unplaced.length > 0 && (
            <section className={styles.tlUnplaced} aria-label="Not placed in time yet">
              <h3 className={styles.fieldLabel}>Not placed in time yet</h3>
              <ol className={styles.tlRow}>
                {timeline.unplaced.map((t) => card(t, { showWhen: true }))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  )
}
