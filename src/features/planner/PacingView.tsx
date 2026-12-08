/**
 * Pacing (D120): the book's shape as one bar chart. A bar per scene (or per
 * chapter, split into its scenes), as tall as its writing, coloured by whose
 * point of view it's in; ◆ over the turning points, a tick under each change
 * of point of view, and a dashed line at the average. Sagging middles and
 * lopsided chapters show at a glance. A table carries the same for screen readers.
 */
import { useMemo, useState } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { sceneDocuments } from '../../core/manuscript'
import { CAT_COLORS, type ID, type StoryPlan } from '../../core/model/types'
import { pacing, type PaceScene } from '../../core/pacing'
import { Segmented } from '../../ui/Segmented'
import styles from './Pacing.module.css'

const n = (x: number) => x.toLocaleString()
const NO_POV = 'var(--color-border-strong)'
const OTHER = 'var(--color-text-faint)'

export function PacingView({
  doc,
  plan,
  onOpenScene,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  onOpenScene: (id: ID) => void
}) {
  const [by, setBy] = useState<'scene' | 'chapter'>('scene')
  const p = useMemo(() => pacing(plan.outline, sceneDocuments(doc)), [plan.outline, doc])
  const nameOf = (id: ID | null) =>
    id ? (doc.entities[id]?.title ?? 'Someone removed') : 'No point of view'
  // Colours follow the character, in the order they first appear; past seven, "Other".
  const colourOf = (id: ID | null) => {
    if (!id) return NO_POV
    const i = p.povs.indexOf(id)
    return i < CAT_COLORS.length ? `var(--color-cat-${CAT_COLORS[i]})` : OTHER
  }

  if (p.scenes.length === 0)
    return <p className={styles.empty}>Add scenes to the plan to see the shape of the book here.</p>
  if (p.words === 0)
    return (
      <p className={styles.empty}>
        Nothing’s written yet. As scenes get writing, their lengths show here, with turning points
        and point-of-view changes marked.
      </p>
    )

  const written = p.scenes.filter((s) => s.words > 0)
  const longest = written.reduce((a, b) => (b.words > a.words ? b : a))
  const shortest = written.reduce((a, b) => (b.words < a.words ? b : a))
  const chapterOf = (s: PaceScene) => p.chapters.find((c) => c.scenes.includes(s))!
  const avg = by === 'scene' ? p.sceneAverage : p.chapterAverage
  const top = Math.max(avg, ...(by === 'scene' ? p.scenes : p.chapters).map((x) => x.words), 1)
  const pct = (w: number) => `${(w / top) * 100}%`
  // Hover labels near either end open inwards, so they stay inside the chart.
  const edge = (i: number, count: number) =>
    i < count * 0.2 ? 'start' : i >= count * 0.8 ? 'end' : undefined
  const extras = {
    other: p.povs.length > CAT_COLORS.length,
    none: p.scenes.some((s) => !s.povId && s.words > 0),
  }

  const tip = (s: PaceScene) => (
    <span className={styles.tip}>
      Scene {s.number} · {chapterOf(s).title}
      <strong>{s.title}</strong>
      <span>{s.words ? `${n(s.words)} words` : 'Not written yet'}</span>
      <span>{nameOf(s.povId)}</span>
      {s.turn && <span>◆ Turning point</span>}
      {s.povChange && <span>Point of view changes here</span>}
    </span>
  )

  return (
    <div className={styles.pacing}>
      <div className={styles.head}>
        <p className={styles.summary}>
          {p.scenes.length} scene{p.scenes.length === 1 ? '' : 's'} in {p.chapters.length} chapter
          {p.chapters.length === 1 ? '' : 's'} · {n(p.words)} words · about {n(avg)} a{' '}
          {by === 'scene' ? 'scene' : 'chapter'}. Longest: scene {longest.number} (
          {n(longest.words)}
          ). Shortest written: scene {shortest.number} ({n(shortest.words)}).
        </p>
        <Segmented
          label="Show"
          options={[
            { value: 'scene', label: 'By scene' },
            { value: 'chapter', label: 'By chapter' },
          ]}
          value={by}
          onChange={setBy}
        />
      </div>

      <figure className={styles.chart}>
        <figcaption className={styles.title}>
          Words {by === 'scene' ? 'per scene' : 'per chapter'}
        </figcaption>
        <ul className={styles.legend} aria-label="Key">
          {p.povs.slice(0, CAT_COLORS.length).map((id) => (
            <li key={id}>
              <span className={styles.swatch} style={{ background: colourOf(id) }} />
              {nameOf(id)}
            </li>
          ))}
          {extras.other && (
            <li>
              <span className={styles.swatch} style={{ background: OTHER }} />
              Others
            </li>
          )}
          {extras.none && (
            <li>
              <span className={styles.swatch} style={{ background: NO_POV }} />
              No point of view
            </li>
          )}
          <li>
            <span className={styles.diamond}>◆</span>
            Turning point
          </li>
          {by === 'scene' && (
            <li>
              <span className={styles.tick} />
              Point of view changes
            </li>
          )}
        </ul>

        <div
          className={styles.plot}
          aria-hidden="true"
          data-dense={p.scenes.length > 80 || undefined}
        >
          <span className={styles.average} style={{ bottom: pct(avg) }}>
            <span>average {n(avg)}</span>
          </span>
          {by === 'scene'
            ? p.scenes.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  tabIndex={-1}
                  className={styles.col}
                  data-edge={edge(i, p.scenes.length)}
                  data-chapter-start={
                    (i > 0 && p.scenes[i - 1]!.chapterId !== s.chapterId) || undefined
                  }
                  onClick={() => onOpenScene(s.id)}
                >
                  <span className={styles.stack} style={{ height: pct(s.words) }}>
                    {s.turn && <span className={styles.turn}>◆</span>}
                    <span className={styles.bar} style={{ background: colourOf(s.povId) }} />
                  </span>
                  {s.povChange && <span className={styles.change} />}
                  {tip(s)}
                </button>
              ))
            : p.chapters.map((c, i) => (
                <span
                  key={c.id ?? `none-${i}`}
                  className={styles.col}
                  data-chapter
                  data-edge={edge(i, p.chapters.length)}
                >
                  <span className={styles.stack} style={{ height: pct(c.words) }}>
                    {c.turn && <span className={styles.turn}>◆</span>}
                    <span className={styles.fill}>
                      {c.scenes
                        .filter((s) => s.words > 0)
                        .map((s) => (
                          <span
                            key={s.id}
                            className={styles.segment}
                            style={{ flexGrow: s.words, background: colourOf(s.povId) }}
                          />
                        ))}
                    </span>
                  </span>
                  <span className={styles.tip}>
                    {c.title}
                    <strong>{c.words ? `${n(c.words)} words` : 'Not written yet'}</strong>
                    <span>
                      {c.scenes.length} scene{c.scenes.length === 1 ? '' : 's'}
                    </span>
                    {c.turn && <span>◆ Has a turning point</span>}
                  </span>
                </span>
              ))}
        </div>
        <div className={styles.axis} aria-hidden="true">
          <span>Start</span>
          <span>End</span>
        </div>

        <table className="visually-hidden">
          <caption>Words {by === 'scene' ? 'per scene' : 'per chapter'}</caption>
          <thead>
            <tr>
              <th scope="col">{by === 'scene' ? 'Scene' : 'Chapter'}</th>
              <th scope="col">Words</th>
              {by === 'scene' && <th scope="col">Point of view</th>}
              <th scope="col">Turning point</th>
            </tr>
          </thead>
          <tbody>
            {by === 'scene'
              ? p.scenes.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.number}. {s.title} ({chapterOf(s).title})
                    </td>
                    <td>{s.words}</td>
                    <td>
                      {nameOf(s.povId)}
                      {s.povChange ? ' (changes here)' : ''}
                    </td>
                    <td>{s.turn ? 'Yes' : ''}</td>
                  </tr>
                ))
              : p.chapters.map((c, i) => (
                  <tr key={c.id ?? `none-${i}`}>
                    <td>{c.title}</td>
                    <td>{c.words}</td>
                    <td>{c.turn ? 'Yes' : ''}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </figure>
      {by === 'scene' && (
        <p className={styles.note}>Click a bar to open that scene in the outline.</p>
      )}
    </div>
  )
}
