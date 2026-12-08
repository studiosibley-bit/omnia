/**
 * The overview's timeline strip (D52, from the mockup): coloured bands for the
 * acts (or, in chronological order, the story's moments), a line running
 * under them with a dot for each scene, and a card per scene with its first
 * picture. Reads the same scenes and story times as the Timeline view.
 */
import { CornerUpLeft } from 'lucide-react'
import { useMemo, type CSSProperties } from 'react'
import { readText } from '../../core/mentions'
import type { CatColor, ID, StoryPlan } from '../../core/model/types'
import { partColor } from '../../core/plans'
import { storyTimeline, type TimedScene } from '../../core/storyTime'
import { StoredImage } from '../../ui/ImageSlot'
import type { TimelineOrder } from './PlanTimeline'
import styles from './Hub.module.css'

interface Band {
  key: string
  top: string
  bottom: string
  color: CatColor | 'muted'
  scenes: TimedScene[]
  gap?: string | null
}

/** "Act 1 — Setup" → "Act 1" over "Setup". */
function splitTitle(text: string, fallback: string): [string, string] {
  const m = /^(.+?)\s+[—–:-]\s+(.+)$/.exec(text)
  if (m) return [m[1]!, m[2]!]
  return [fallback, text]
}

export function TimelineStrip({
  plan,
  order,
  selectedId,
  onSelect,
  zoom,
  query,
}: {
  plan: StoryPlan
  order: TimelineOrder
  selectedId: ID | null
  onSelect: (id: ID) => void
  zoom: number
  query: string
}) {
  const timeline = useMemo(() => storyTimeline(plan), [plan])
  const q = query.trim().toLowerCase()

  const bands: Band[] = useMemo(() => {
    if (order === 'told') {
      const out: Band[] = []
      const actIndex = new Map<string, number>()
      for (const t of timeline.told) {
        const act = t.ref.act
        const key = act?.id ?? 'none'
        const last = out[out.length - 1]
        if (last && last.key === key) {
          last.scenes.push(t)
          continue
        }
        if (!actIndex.has(key)) actIndex.set(key, actIndex.size)
        const [top, bottom] = act
          ? splitTitle(readText(act.text) || 'Untitled', '')
          : ['Scenes', '']
        out.push({ key, top, bottom, color: partColor(actIndex.get(key)!), scenes: [t] })
      }
      return out
    }
    const out: Band[] = timeline.moments.map((m, i) => ({
      key: m.scenes[0]!.ref.scene.id,
      top: m.label,
      bottom: m.scenes.length > 1 ? 'at the same time' : '',
      color: partColor(i),
      scenes: m.scenes,
      gap: m.gap,
    }))
    if (timeline.unplaced.length)
      out.push({
        key: 'unplaced',
        top: 'Not placed in time',
        bottom: 'give these a time',
        color: 'muted',
        scenes: timeline.unplaced,
      })
    return out
  }, [order, timeline])

  if (timeline.told.length === 0) {
    return <p className={styles.muted}>Scenes appear here as you add them to the outline.</p>
  }

  return (
    <div className={styles.strip} style={{ '--card-w': `${7.5 * zoom}rem` } as CSSProperties}>
      <div className={styles.stripInner}>
        <span className={styles.axis} aria-hidden="true" />
        {bands.map((b) => (
          <div key={b.key} className={styles.stripItem}>
            {b.gap && (
              <div className={styles.stripGap}>
                <span>{b.gap}</span>
              </div>
            )}
            <section
              className={styles.band}
              style={
                {
                  '--c':
                    b.color === 'muted' ? 'var(--color-text-faint)' : `var(--color-cat-${b.color})`,
                } as CSSProperties
              }
              aria-label={[b.top, b.bottom].filter(Boolean).join(' — ')}
            >
              <div
                className={styles.bandHead}
                title={[b.top, b.bottom].filter(Boolean).join(' — ')}
              >
                <span>{b.top}</span>
                {b.bottom && <span>{b.bottom}</span>}
              </div>
              <ol className={styles.bandCards} data-stack={order === 'story' || undefined}>
                {b.scenes.map((t) => {
                  const s = t.ref.scene
                  const title = readText(s.text) || 'Untitled scene'
                  const sub =
                    order === 'story'
                      ? `Told as scene ${t.ref.number}`
                      : t.ref.group
                        ? readText(t.ref.group.text)
                        : `Scene ${t.ref.number}`
                  const dim = q && !`${title} ${s.when ?? ''} ${sub}`.toLowerCase().includes(q)
                  return (
                    <li key={s.id} className={styles.stripCard} data-dim={dim || undefined}>
                      <span className={styles.axisDot} aria-hidden="true" />
                      <button
                        type="button"
                        className={styles.stripButton}
                        data-selected={selectedId === s.id || undefined}
                        onClick={() => onSelect(s.id)}
                        aria-label={`Scene ${t.ref.number}: ${title}`}
                      >
                        <span className={styles.thumb}>
                          <StoredImage
                            id={s.imageIds?.[0]}
                            alt=""
                            fallback={<span className={styles.thumbEmpty}>{t.ref.number}</span>}
                          />
                          {/* A picture keeps its scene number, in the corner (D117). */}
                          {s.imageIds?.[0] && (
                            <span className={styles.thumbNumber} aria-hidden="true">
                              {t.ref.number}
                            </span>
                          )}
                        </span>
                        <span className={styles.stripTitle} title={title}>
                          {title}
                        </span>
                        <span className={styles.stripSub} title={sub}>
                          {sub}
                          {s.keyEvent && (
                            <span
                              className={styles.keyMark}
                              aria-label="Key event"
                              title="Key event"
                            >
                              ◆
                            </span>
                          )}
                          {t.goesBackBefore && (
                            <CornerUpLeft
                              size={11}
                              aria-label={`Flashback, before scene ${t.goesBackBefore.number}`}
                            />
                          )}
                        </span>
                        {order === 'told' && s.when && (
                          <span className={styles.stripWhen} title={s.when}>
                            {s.when}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ol>
            </section>
          </div>
        ))}
      </div>
    </div>
  )
}
