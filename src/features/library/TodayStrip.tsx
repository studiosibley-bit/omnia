/**
 * One "Today" for the whole library (D114): words written today in every
 * space, against the one daily goal, with the streak and the week. Shown once
 * there's something to show (a goal, or any words written).
 */
import { Flame, Target } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { allSpacesToday, realDays } from '../../core/writingStats'
import { useActions, useDailyGoal, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { NumberDialog } from '../writing/Progress'
import styles from './LibraryPage.module.css'

const n = (x: number) => x.toLocaleString()

export function TodayStrip() {
  const spaces = useWorkspace((s) => s.spaces)
  const goal = useDailyGoal()
  const { setDailyGoal } = useActions()
  const [editing, setEditing] = useState(false)
  const [now] = useState(() => Date.now())
  const t = allSpacesToday(spaces, now)
  const everWritten = spaces.some((s) => !s.deletedAt && Object.keys(realDays(s)).length > 0)
  if (!goal && !everWritten) return null
  const pct = goal ? Math.min(100, Math.round((t.today / goal) * 100)) : 0
  return (
    <section className={styles.today} aria-label="Today">
      <div className={styles.todayMain}>
        <span className={styles.todayLabel}>Today</span>
        <span className={styles.todayWords}>
          {n(t.today)}
          <span>{goal ? ` / ${n(goal)} words` : ` ${t.today === 1 ? 'word' : 'words'}`}</span>
        </span>
        {goal ? (
          <span
            className={styles.todayBar}
            role="progressbar"
            aria-label="Daily goal"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${pct}%` }} />
          </span>
        ) : null}
      </div>
      <p className={styles.todayNote}>
        {goal && t.today >= goal && 'Goal met · '}
        {t.streak > 0 && (
          <>
            <Flame size={13} aria-hidden="true" /> {t.streak} {t.streak === 1 ? 'day' : 'days'} in a
            row ·{' '}
          </>
        )}
        {n(t.week)} this week
        {t.bySpace.length > 0 && (
          <>
            {' · in '}
            {t.bySpace.slice(0, 3).map((x, i) => (
              <span key={x.space.id}>
                {i > 0 && ', '}
                <Link to={`/space/${x.space.id}`}>{x.space.title || 'Untitled space'}</Link> (
                {n(x.words)})
              </span>
            ))}
            {t.bySpace.length > 3 && ` and ${t.bySpace.length - 3} more`}
          </>
        )}
      </p>
      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
        <Target size={14} aria-hidden="true" /> {goal ? 'Change goal' : 'Set a daily goal'}
      </Button>
      {editing && (
        <NumberDialog
          title="Daily writing goal"
          description="Words to aim for each day, across everything you write in every space. Leave it empty for no goal."
          label="Words a day"
          initial={goal}
          onClose={() => setEditing(false)}
          onSave={(g) => void setDailyGoal(g)}
        />
      )}
    </section>
  )
}
