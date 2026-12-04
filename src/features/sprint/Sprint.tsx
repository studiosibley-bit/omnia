/**
 * Writing sprints (D56): a timer in the top bar. Pick a length (and a word
 * goal if you like), write, and see how many words you wrote. It keeps running
 * while you move around the app, survives a reload, and remembers your recent
 * sprints. Words are counted from everything written in the Writing Studio (D69) in the
 * space you're writing in.
 */
import { Pause, Play, Plus, Square, Timer } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMatch } from 'react-router'
import { create } from 'zustand'
import { spaceWords, wordsPerHour, type SprintResult } from '../../core/manuscript'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { Menu } from '../../ui/Menu'
import { wordsAdded } from '../../core/writingStats'
import styles from './Sprint.module.css'

const LENGTHS = [10, 15, 25, 45, 60]

interface Running {
  spaceId: string
  minutes: number
  goal?: number
  /** When it ends (ms); while paused, how much time was left instead. */
  endsAt: number
  pausedLeft?: number
  /** Net words when it started (sprints from before D79). */
  startWords: number
  /** Words added so far in the space when it started (D79): sprints count words added. */
  startAdded?: number
}

interface SprintState {
  running: Running | null
  /** The last count seen in the sprint's space (kept if you leave the space). */
  words: number
  finished: SprintResult | null
  set: (s: Partial<Omit<SprintState, 'set'>>) => void
}

export const useSprint = create<SprintState>()((set) => ({
  running: null,
  words: 0,
  finished: null,
  set: (s) => set(s),
}))

const fmt = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** A soft two-note chime at the end (no sound files needed). */
function chime() {
  try {
    const ctx = new AudioContext()
    ;[660, 880].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      o.type = 'sine'
      const t = ctx.currentTime + i * 0.22
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.15, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 1)
    })
  } catch {
    // No sound available — the dialog is enough.
  }
}

export function SprintButton() {
  const doc = useWorkspace((s) => s.doc)
  const { getSetting, setSetting } = useActions()
  const { running, words, finished, set } = useSprint()
  const inSpace = useMatch('/space/:spaceId/*')
  const [open, setOpen] = useState(false)
  const [minutes, setMinutes] = useState(25)
  const [goal, setGoal] = useState('')
  const [history, setHistory] = useState<SprintResult[]>([])
  const [now, setNow] = useState(() => Date.now())
  /** The timer calls the latest `finish` (it reads the latest history). */
  const finishRef = useRef<(early?: boolean) => Promise<void>>(async () => {})

  // Pick up a sprint left running before a reload.
  useEffect(() => {
    void getSetting<Running>('activeSprint').then((r) => {
      if (r && !useSprint.getState().running) useSprint.getState().set({ running: r })
    })
    void getSetting<SprintResult[]>('sprints').then((h) => setHistory(h ?? []))
  }, [getSetting])

  // Count the words written in the sprint's space.
  // Words added, like Today and Progress (D79); cutting doesn't take any away.
  const added = doc ? wordsAdded(doc) : 0
  const net = useMemo(() => (doc ? spaceWords(doc) : 0), [doc])
  useEffect(() => {
    if (running && doc?.space.id === running.spaceId)
      set({
        words:
          running.startAdded !== undefined ? added - running.startAdded : net - running.startWords,
      })
  }, [added, net, running, doc?.space.id, set])

  // Tick every second while running; finish when time's up.
  useEffect(() => {
    if (!running || running.pausedLeft !== undefined) return
    const step = () => {
      const t = Date.now()
      setNow(t)
      if (t >= running.endsAt) void finishRef.current()
    }
    step()
    const t = window.setInterval(step, 1000)
    return () => window.clearInterval(t)
  }, [running])

  async function save(r: Running | null) {
    set({ running: r })
    await setSetting('activeSprint', r ?? undefined)
  }

  function start() {
    if (!doc) return
    const g = Math.max(0, Number(goal) || 0)
    void save({
      spaceId: doc.space.id,
      minutes,
      ...(g ? { goal: g } : {}),
      endsAt: Date.now() + minutes * 60_000,
      startWords: spaceWords(doc),
      startAdded: wordsAdded(doc),
    })
    set({ words: 0, finished: null })
    setOpen(false)
  }

  async function finish(early = false) {
    const r = useSprint.getState().running
    if (!r) return
    const left = r.pausedLeft ?? Math.max(0, r.endsAt - Date.now())
    const spent = early ? Math.max(1, Math.round((r.minutes * 60_000 - left) / 60_000)) : r.minutes
    const result: SprintResult = {
      at: Date.now(),
      minutes: spent,
      words: Math.max(0, useSprint.getState().words),
      ...(r.goal ? { goal: r.goal } : {}),
      spaceId: r.spaceId,
    }
    await save(null)
    const next = [result, ...history].slice(0, 30)
    setHistory(next)
    await setSetting('sprints', next)
    set({ finished: result })
    if (!early) chime()
  }
  useEffect(() => {
    finishRef.current = finish
  })

  if (!running && (!doc || !inSpace)) return null

  const left = running ? (running.pausedLeft ?? running.endsAt - now) : 0
  const pct = running ? 100 - (left / (running.minutes * 60_000)) * 100 : 0
  const best = history.reduce((b, r) => Math.max(b, wordsPerHour(r)), 0)

  return (
    <>
      {running ? (
        <Menu
          align="end"
          trigger={
            <button
              type="button"
              className={styles.pill}
              data-paused={running.pausedLeft !== undefined || undefined}
              aria-label={`Sprint: ${fmt(left)} left, ${plural(words, 'word')} written`}
              style={{ ['--pct' as string]: `${pct}%` }}
            >
              <Timer size={14} aria-hidden="true" />
              <span className={styles.time}>{fmt(left)}</span>
              <span className={styles.words}>
                {words}
                {running.goal ? ` / ${running.goal}` : ''} words
              </span>
            </button>
          }
          items={[
            running.pausedLeft !== undefined
              ? {
                  label: 'Carry on',
                  icon: Play,
                  onSelect: () =>
                    void save({
                      ...running,
                      endsAt: Date.now() + running.pausedLeft!,
                      pausedLeft: undefined,
                    }),
                }
              : {
                  label: 'Pause',
                  icon: Pause,
                  onSelect: () =>
                    void save({ ...running, pausedLeft: running.endsAt - Date.now() }),
                },
            {
              label: 'Add 5 minutes',
              icon: Plus,
              onSelect: () =>
                void save({
                  ...running,
                  minutes: running.minutes + 5,
                  ...(running.pausedLeft !== undefined
                    ? { pausedLeft: running.pausedLeft + 5 * 60_000 }
                    : { endsAt: running.endsAt + 5 * 60_000 }),
                }),
            },
            { label: 'End the sprint now', icon: Square, onSelect: () => void finish(true) },
          ]}
        />
      ) : (
        <button
          type="button"
          className={styles.start}
          onClick={() => setOpen(true)}
          title="Start a writing sprint"
        >
          <Timer size={14} aria-hidden="true" /> Sprint
        </button>
      )}

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Writing sprint"
        description="Write for a set time and see how much you get down. Every word you add to a document in this space counts — the same as Today and Progress, and cutting never takes any away."
        onSubmit={start}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              <Play size={14} aria-hidden="true" /> Start
            </Button>
          </>
        }
      >
        <div className={styles.form}>
          <div className={styles.lengths} role="radiogroup" aria-label="How long">
            {LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={minutes === m}
                onClick={() => setMinutes(m)}
              >
                {m} min
              </button>
            ))}
          </div>
          <label className={styles.goal}>
            <span>Word goal (optional)</span>
            <input
              type="number"
              min={0}
              step={50}
              value={goal}
              placeholder="e.g. 500"
              onChange={(e) => setGoal(e.target.value)}
            />
          </label>
          {history.length > 0 && (
            <div className={styles.history}>
              <h3>Recent sprints</h3>
              <ul>
                {history.slice(0, 5).map((r) => (
                  <li key={r.at}>
                    <span>
                      {new Date(r.at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span>
                      {plural(r.words, 'word')} in {r.minutes} min
                    </span>
                    <span className={styles.faint}>{wordsPerHour(r)} / hour</span>
                  </li>
                ))}
              </ul>
              {best > 0 && <p className={styles.faint}>Your best pace: {best} words an hour.</p>}
            </div>
          )}
        </div>
      </Dialog>

      <Dialog
        open={finished !== null}
        onOpenChange={(o) => !o && set({ finished: null })}
        title="Sprint done"
        footer={
          <>
            <Button variant="ghost" onClick={() => set({ finished: null })}>
              Done
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                set({ finished: null })
                setOpen(true)
              }}
            >
              Another sprint
            </Button>
          </>
        }
      >
        {finished && (
          <div className={styles.result}>
            <p className={styles.big}>{finished.words.toLocaleString()}</p>
            <p>
              {finished.words === 1 ? 'word' : 'words'} in {plural(finished.minutes, 'minute')}
              {finished.words > 0 && ` — about ${wordsPerHour(finished)} an hour`}.
            </p>
            {finished.goal ? (
              <p className={styles.faint}>
                {finished.words >= finished.goal
                  ? `You reached your goal of ${finished.goal}. 🎉`
                  : `${finished.goal - finished.words} short of your goal of ${finished.goal} — every word counts.`}
              </p>
            ) : null}
          </div>
        )}
      </Dialog>
    </>
  )
}
