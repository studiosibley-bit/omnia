/**
 * Writing progress (D72): today's words against the daily goal, the streak,
 * the week, the last 30 days, and word targets for projects.
 */
import { Flame, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { wordsPerHour, type SprintResult } from '../../core/manuscript'
import { writingProjects } from '../../core/projectLinks'
import type { SpaceDoc } from '../../core/doc'
import type { ID } from '../../core/model/types'
import {
  allSpacesToday,
  projectTargets,
  setProjectTarget,
  writingStats,
} from '../../core/writingStats'
import { useActions, useDailyGoal, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/TextField'
import { DayChart } from './DayChart'
import styles from './Writing.module.css'

const n = (x: number) => x.toLocaleString()

/** The small "today" card at the foot of the Writing rail. */
export function TodayCard({ onOpen }: { onOpen: () => void }) {
  const spaces = useWorkspace((x) => x.spaces)
  const goal = useDailyGoal()
  const s = { ...allSpacesToday(spaces, Date.now()), goal }
  const pct = s.goal ? Math.min(100, (s.today / s.goal) * 100) : 0
  return (
    <button type="button" className={styles.todayCard} onClick={onOpen}>
      <span className={styles.todayHead}>
        <span>Today</span>
        {s.streak > 1 && (
          <span className={styles.todayStreak} title={`${s.streak} days in a row`}>
            <Flame size={12} aria-hidden="true" /> {s.streak}
          </span>
        )}
      </span>
      <span className={styles.todayWords}>
        {n(s.today)}
        {s.goal ? (
          <span> / {n(s.goal)} words</span>
        ) : (
          <span> {s.today === 1 ? 'word' : 'words'}</span>
        )}
      </span>
      {s.goal ? (
        <span className={styles.goalBar} aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
      ) : (
        <span className={styles.todayHint}>Set a daily goal →</span>
      )}
    </button>
  )
}

export function ProgressView({ doc }: { doc: SpaceDoc }) {
  const { getSetting, setDailyGoal } = useActions()
  const goal = useDailyGoal()
  const spaces = useWorkspace((x) => x.spaces)
  const [now] = useState(() => Date.now())
  // Sprints in this space (and older ones that didn't record a space) — D79.
  const [sprints, setSprints] = useState<SprintResult[]>([])
  useEffect(() => {
    void getSetting<SprintResult[]>('sprints').then((all) =>
      setSprints((all ?? []).filter((r) => !r.spaceId || r.spaceId === doc.space.id)),
    )
  }, [getSetting, doc.space.id])
  const bestPace = sprints.reduce((b, r) => Math.max(b, wordsPerHour(r)), 0)
  const s = writingStats(doc, now, 30)
  // Today and the streak count every space, against the one daily goal (D114).
  const all = allSpacesToday(spaces, now)
  const here = s.today
  const targets = projectTargets(doc, now)
  const [editingGoal, setEditingGoal] = useState(false)
  const [targetFor, setTargetFor] = useState<ID | null>(null)
  const projects = writingProjects(doc)
  const untargeted = projects.filter((p) => !p.wordTarget)
  const pct = goal ? Math.min(100, Math.round((all.today / goal) * 100)) : null

  return (
    <section className={styles.dashMain} aria-label="Progress">
      <header className={styles.dashHead}>
        <h1 className={styles.homeTitle}>Progress</h1>
        <p className={styles.homeLede}>
          Words you’ve written, day by day. Today and your streak count every space; the rest is
          this space. Only words added count — cutting while you revise never takes away from your
          day.
        </p>
      </header>

      <div className={styles.statRow}>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Today</span>
          <span className={styles.statValue}>{n(all.today)}</span>
          {goal ? (
            <>
              <span className={styles.goalBar} aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className={styles.statNote}>
                {all.today >= goal
                  ? `Goal met — ${n(goal)} a day`
                  : `${pct}% of ${n(goal)} · ${n(goal - all.today)} to go`}
              </span>
            </>
          ) : (
            <span className={styles.statNote}>No daily goal yet</span>
          )}
          {all.today !== here && <span className={styles.statNote}>{n(here)} in this space</span>}
          <Button size="sm" variant="ghost" onClick={() => setEditingGoal(true)}>
            <Target size={14} aria-hidden="true" /> {goal ? 'Change goal' : 'Set a daily goal'}
          </Button>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>Streak</span>
          <span className={styles.statValue}>
            {all.streak} {all.streak === 1 ? 'day' : 'days'}
          </span>
          <span className={styles.statNote}>
            {all.streak ? 'In a row with words written' : 'Write something today to start one'}
          </span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>This week</span>
          <span className={styles.statValue}>{n(s.week)}</span>
          <span className={styles.statNote}>Since Monday</span>
        </div>
        <div className={styles.statTile}>
          <span className={styles.statLabel}>In this space</span>
          <span className={styles.statValue}>{n(s.total)}</span>
          <span className={styles.statNote}>
            {s.daysWritten
              ? `${n(s.average)} a writing day on average${
                  s.best ? ` · best ${n(s.best.words)}` : ''
                }`
              : 'words across all documents'}
          </span>
        </div>
      </div>

      <DayChart
        title="Words written in this space, last 30 days"
        days={s.recent}
        now={now}
        goal={goal}
        goalLabel="daily goal"
      />

      <section className={styles.targets} aria-label="Project targets">
        <h2 className={styles.railHead}>Project targets</h2>
        {targets.length === 0 && (
          <p className={styles.panelHint}>
            Give a project a word target — a novel’s 80,000, a thesis’s 15,000 — and a date if you
            like, to see how far along it is and what each day needs.
          </p>
        )}
        {targets.map((t) => {
          const p = Math.min(100, Math.round((t.words / t.target) * 100))
          return (
            <button
              type="button"
              key={t.project.id}
              className={styles.targetRow}
              onClick={() => setTargetFor(t.project.id)}
              title="Change the target"
            >
              <span className={styles.targetName}>{t.project.title || 'Untitled project'}</span>
              <span className={styles.goalBar} aria-hidden="true">
                <span style={{ width: `${p}%` }} />
              </span>
              <span className={styles.targetNote}>
                {n(t.words)} of {n(t.target)} · {p}%
                {t.words >= t.target
                  ? ' · reached'
                  : t.daysLeft === 0
                    ? ' · the date has passed'
                    : t.perDay !== undefined
                      ? ` · ${n(t.perDay)} a day for ${t.daysLeft} ${t.daysLeft === 1 ? 'day' : 'days'}`
                      : ''}
              </span>
            </button>
          )
        })}
        {untargeted.length > 0 && (
          <label className={styles.field}>
            <span className="visually-hidden">Add a target for</span>
            <select
              className={styles.input}
              value=""
              onChange={(e) => e.target.value && setTargetFor(e.target.value)}
            >
              <option value="">Add a target for a project…</option>
              {untargeted.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || 'Untitled project'}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      <section className={styles.targets} aria-label="Sprints">
        <h2 className={styles.railHead}>Sprints</h2>
        {sprints.length === 0 ? (
          <p className={styles.panelHint}>
            Start a sprint from the timer at the top: write for 10–60 minutes and see how many words
            you get down. They count the same way as here — words added.
          </p>
        ) : (
          <>
            <ul className={styles.sprintList}>
              {sprints.slice(0, 8).map((r) => (
                <li key={r.at}>
                  <span>
                    {new Date(r.at).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                  <strong>{n(r.words)} words</strong>
                  <span>in {r.minutes} min</span>
                  <span className={styles.targetNote}>
                    {n(wordsPerHour(r))} an hour
                    {r.goal ? (r.words >= r.goal ? ' · goal met' : ` · goal ${n(r.goal)}`) : ''}
                  </span>
                </li>
              ))}
            </ul>
            {bestPace > 0 && (
              <p className={styles.panelHint}>Your best pace: {n(bestPace)} words an hour.</p>
            )}
          </>
        )}
      </section>

      {editingGoal && (
        <NumberDialog
          title="Daily writing goal"
          description="Words to aim for each day, across everything you write in every space. Leave it empty for no goal."
          label="Words a day"
          initial={goal}
          onClose={() => setEditingGoal(false)}
          onSave={(g) => void setDailyGoal(g)}
        />
      )}
      {targetFor && doc.projects[targetFor] && (
        <TargetDialog doc={doc} projectId={targetFor} onClose={() => setTargetFor(null)} />
      )}
    </section>
  )
}

export function NumberDialog({
  title,
  description,
  label,
  initial,
  onSave,
  onClose,
}: {
  title: string
  description: string
  label: string
  initial?: number
  onSave: (n: number | undefined) => void
  onClose: () => void
}) {
  const [value, setValue] = useState(initial ? String(initial) : '')
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={description}
      onSubmit={() => {
        onSave(Number(value) || undefined)
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </>
      }
    >
      <TextField
        label={label}
        type="number"
        min={0}
        step={50}
        autoFocus
        value={value}
        placeholder="e.g. 500"
        onChange={(e) => setValue(e.target.value)}
      />
    </Dialog>
  )
}

export function TargetDialog({
  doc,
  projectId,
  onClose,
}: {
  doc: SpaceDoc
  projectId: ID
  onClose: () => void
}) {
  const { perform } = useActions()
  const p = doc.projects[projectId]!
  const [words, setWords] = useState(p.wordTarget ? String(p.wordTarget) : '')
  const [date, setDate] = useState(p.targetDate ?? '')
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Target for ${p.title || 'Untitled project'}`}
      description="All the writing in this project counts towards it. Leave the words empty to remove the target."
      onSubmit={() => {
        perform('Project target', (ctx, x) =>
          setProjectTarget(
            x!,
            projectId,
            { wordTarget: Number(words) || undefined, targetDate: date || undefined },
            ctx,
          ),
        )
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </>
      }
    >
      <TextField
        label="Words"
        type="number"
        min={0}
        step={1000}
        autoFocus
        value={words}
        placeholder="e.g. 80000"
        onChange={(e) => setWords(e.target.value)}
      />
      <TextField
        label="Reach it by (optional)"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
    </Dialog>
  )
}
