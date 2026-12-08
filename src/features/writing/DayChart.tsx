/**
 * Words written each day, as bars (D72, shared since D114): a space's last 30
 * days on the Progress page, a story's on its Overview. One series, an
 * optional goal line, a hover label per day, and a table for screen readers.
 */
import { dayKey } from '../../core/writingStats'
import styles from './Writing.module.css'

const n = (x: number) => x.toLocaleString()
const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts)
}

export function DayChart({
  title,
  days,
  now,
  goal,
  goalLabel = 'goal',
}: {
  title: string
  /** Oldest first, one per day. */
  days: Array<{ day: string; words: number }>
  now: number
  goal?: number
  goalLabel?: string
}) {
  if (days.length === 0) return null
  const top = Math.max(goal ?? 0, ...days.map((r) => r.words), 1)
  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartTitle}>{title}</figcaption>
      <div className={styles.chartPlot} aria-hidden="true">
        {goal ? (
          <span
            className={styles.chartGoal}
            style={{ bottom: `${(goal / top) * 100}%` }}
            title={`${goalLabel}: ${n(goal)}`}
          >
            <span>
              {goalLabel} {n(goal)}
            </span>
          </span>
        ) : null}
        {days.map((r) => (
          <span key={r.day} className={styles.chartCol}>
            <span
              className={styles.chartBar}
              data-met={(goal && r.words >= goal) || undefined}
              data-today={r.day === dayKey(now) || undefined}
              style={{ height: r.words ? `max(3px, ${(r.words / top) * 100}%)` : 0 }}
            />
            <span className={styles.chartTip}>
              {dayLabel(r.day, { weekday: 'short', month: 'short', day: 'numeric' })}
              <strong>{n(r.words)} words</strong>
            </span>
          </span>
        ))}
      </div>
      <div className={styles.chartAxis} aria-hidden="true">
        <span>{dayLabel(days[0]!.day, { month: 'short', day: 'numeric' })}</span>
        <span>Today</span>
      </div>
      <table className="visually-hidden">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Words</th>
          </tr>
        </thead>
        <tbody>
          {days.map((r) => (
            <tr key={r.day}>
              <td>{dayLabel(r.day, { weekday: 'long', month: 'long', day: 'numeric' })}</td>
              <td>{r.words}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
