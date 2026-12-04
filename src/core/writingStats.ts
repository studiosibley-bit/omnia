/**
 * Writing goals and progress (D72): words written each day in a space, a
 * daily goal, streaks, and word targets for projects.
 *
 * Only words added count as "written": deleting a paragraph while revising
 * doesn't take away from today. The log lives on the space record, one
 * number per day.
 */
import type { SpaceDoc } from './doc'
import type { ID, Project } from './model/types'
import { OpError, updateProject, updateSpace, type OpContext } from './ops'
import type { Patch } from './patch'
import { liveDocuments } from './writing'

/** A local calendar day, "2026-12-03". */
export function dayKey(at: number | Date): string {
  const d = new Date(at)
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** The day before (or `n` days before) a day key. */
function daysBefore(key: string, n = 1): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return dayKey(new Date(y, m - 1, d - n))
}

/** Note words written now (an increase in a document's count); nothing for a decrease. */
export function logWords(doc: SpaceDoc, added: number, ctx: OpContext): Patch[] {
  if (!(added > 0)) return []
  const log = doc.space.writing ?? {}
  const today = dayKey(ctx.now())
  const days = { ...log.days, [today]: (log.days?.[today] ?? 0) + Math.round(added) }
  return updateSpace(doc.space, { writing: { ...log, days } }, ctx)
}

export function setDailyGoal(doc: SpaceDoc, goal: number | undefined, ctx: OpContext): Patch[] {
  const log = doc.space.writing ?? {}
  const clean = goal && goal > 0 ? Math.round(goal) : undefined
  const { dailyGoal: _old, ...rest } = log
  return updateSpace(doc.space, { writing: clean ? { ...rest, dailyGoal: clean } : rest }, ctx)
}

export function setProjectTarget(
  doc: SpaceDoc,
  projectId: ID,
  target: { wordTarget?: number; targetDate?: string },
  ctx: OpContext,
): Patch[] {
  if (target.targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(target.targetDate))
    throw new OpError('Pick a date for the target')
  return updateProject(
    doc,
    projectId,
    {
      wordTarget:
        target.wordTarget && target.wordTarget > 0 ? Math.round(target.wordTarget) : undefined,
      targetDate: target.targetDate || undefined,
    },
    ctx,
  )
}

/**
 * Every word ever added in this space (audit L10): the running total of the
 * daily counts. A sprint counts the change in this, so sprints, Today and
 * Progress all count the same way — words added; cutting never takes any away.
 */
export function wordsAdded(doc: Pick<SpaceDoc, 'space'>): number {
  let n = 0
  for (const w of Object.values(doc.space.writing?.days ?? {})) n += w
  return n
}

export interface WritingStats {
  today: number
  goal?: number
  /** Days in a row with words written (counting today only once it has some). */
  streak: number
  /** This week so far (Monday on). */
  week: number
  /** The last `span` days, oldest first. */
  recent: Array<{ day: string; words: number }>
  /** Best single day ever, and the average over days written on. */
  best: { day: string; words: number } | null
  average: number
  /** All words now in the space's documents. */
  total: number
  daysWritten: number
}

export function writingStats(doc: SpaceDoc, now: number, span = 30): WritingStats {
  const days = doc.space.writing?.days ?? {}
  const today = dayKey(now)
  const recent = Array.from({ length: span }, (_, i) => {
    const day = daysBefore(today, span - 1 - i)
    return { day, words: days[day] ?? 0 }
  })
  // A streak survives a today with nothing yet: it counts back from yesterday.
  let streak = 0
  let cursor = (days[today] ?? 0) > 0 ? today : daysBefore(today)
  while ((days[cursor] ?? 0) > 0) {
    streak++
    cursor = daysBefore(cursor)
  }
  const weekday = (new Date(now).getDay() + 6) % 7 // Monday = 0
  let week = 0
  for (let i = 0; i <= weekday; i++) week += days[daysBefore(today, i)] ?? 0
  const written = Object.entries(days).filter(([, w]) => w > 0)
  const best = written.reduce<{ day: string; words: number } | null>(
    (b, [day, words]) => (!b || words > b.words ? { day, words } : b),
    null,
  )
  const total = liveDocuments(doc)
    .filter((d) => d.role === 'document' && !d.template)
    .reduce((n, d) => n + d.words, 0)
  return {
    today: days[today] ?? 0,
    goal: doc.space.writing?.dailyGoal,
    streak,
    week,
    recent,
    best,
    average: written.length
      ? Math.round(written.reduce((n, [, w]) => n + w, 0) / written.length)
      : 0,
    total,
    daysWritten: written.length,
  }
}

export interface TargetProgress {
  project: Project
  words: number
  target: number
  /** Words a day still needed to reach it by its date (when it has one and hasn't passed). */
  perDay?: number
  daysLeft?: number
}

/** Projects with a word target, and how far along each is. */
export function projectTargets(doc: SpaceDoc, now: number): TargetProgress[] {
  const docs = liveDocuments(doc).filter((d) => d.role === 'document' && !d.template)
  return Object.values(doc.projects)
    .filter((p) => !p.deletedAt && p.wordTarget)
    .map((project) => {
      const words = docs.filter((d) => d.projectId === project.id).reduce((n, d) => n + d.words, 0)
      const target = project.wordTarget!
      const out: TargetProgress = { project, words, target }
      if (project.targetDate) {
        const [y, m, d] = project.targetDate.split('-').map(Number) as [number, number, number]
        const end = new Date(y, m - 1, d).getTime()
        const t = new Date(now)
        const start = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
        const daysLeft = Math.round((end - start) / 86_400_000) + 1
        if (daysLeft > 0) {
          out.daysLeft = daysLeft
          out.perDay = Math.max(0, Math.ceil((target - words) / daysLeft))
        } else out.daysLeft = 0
      }
      return out
    })
}
