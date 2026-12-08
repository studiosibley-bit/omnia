/**
 * Writing goals and progress (D72): words written each day in a space, a
 * daily goal, streaks, and word targets for projects.
 *
 * Only words added count as "written": deleting a paragraph while revising
 * doesn't take away from today. The log lives on the space record, one
 * number per day.
 */
import type { SpaceDoc } from './doc'
import type { ID, Project, Space } from './model/types'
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

/**
 * Note words written now (an increase in a document's count); nothing for a
 * decrease. They count for the space, and for the project the document is in
 * (D114), so a story has its own day-by-day record.
 */
export function logWords(
  doc: SpaceDoc,
  added: number,
  ctx: OpContext,
  projectId?: ID | null,
): Patch[] {
  if (!(added > 0)) return []
  const n = Math.round(added)
  const log = doc.space.writing ?? {}
  const today = dayKey(ctx.now())
  const days = { ...log.days, [today]: (log.days?.[today] ?? 0) + n }
  const out = updateSpace(doc.space, { writing: { ...log, days } }, ctx)
  const project = projectId ? doc.projects[projectId] : undefined
  if (project && !project.deletedAt) {
    const own = project.writingDays ?? {}
    out.push(
      ...updateProject(
        doc,
        project.id,
        { writingDays: { ...own, [today]: (own[today] ?? 0) + n } },
        ctx,
      ),
    )
  }
  return out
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

/** Today, the streak, the week and the last `span` days from a day-by-day log. */
export function dayStats(days: Record<string, number>, now: number, span = 30) {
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
  return { today: days[today] ?? 0, streak, week, recent }
}

/**
 * The one daily goal (D114) — an app setting. Until one is set there, the
 * highest goal any space had (D72) stands in, so nobody loses theirs.
 */
export function effectiveGoal(
  setting: number | null | undefined,
  spaces: readonly Pick<Space, 'writing' | 'deletedAt'>[],
): number | undefined {
  if (setting !== undefined) return setting && setting > 0 ? setting : undefined
  // An example's goal is part of its made-up history, not the writer's.
  const own = spaces
    .filter((s) => !s.deletedAt && s.writing?.sample?.dailyGoal !== s.writing?.dailyGoal)
    .map((s) => s.writing?.dailyGoal ?? 0)
  return Math.max(0, ...own) || undefined
}

/** A space's real words each day: its log less any example history (D114). */
export function realDays(space: Pick<Space, 'writing'>): Record<string, number> {
  const days = space.writing?.days ?? {}
  const sample = space.writing?.sample?.days
  if (!sample) return days
  const out: Record<string, number> = {}
  for (const [d, w] of Object.entries(days)) {
    const real = w - (sample[d] ?? 0)
    if (real > 0) out[d] = real
  }
  return out
}

export interface AllSpacesToday {
  today: number
  streak: number
  week: number
  /** Spaces written in today, most first. */
  bySpace: Array<{ space: Space; words: number }>
}

/** Words written across every space (D114): one Today for the whole library. */
export function allSpacesToday(spaces: readonly Space[], now: number): AllSpacesToday {
  const live = spaces.filter((s) => !s.deletedAt)
  const days: Record<string, number> = {}
  for (const s of live)
    for (const [d, w] of Object.entries(realDays(s))) days[d] = (days[d] ?? 0) + w
  const { today, streak, week } = dayStats(days, now, 1)
  const key = dayKey(now)
  const bySpace = live
    .map((space) => ({ space, words: realDays(space)[key] ?? 0 }))
    .filter((x) => x.words > 0)
    .sort((a, b) => b.words - a.words)
  return { today, streak, week, bySpace }
}

/** All the words in a project's documents — what its target counts. */
export function projectWords(doc: SpaceDoc, projectId: ID): number {
  return liveDocuments(doc)
    .filter((d) => d.role === 'document' && !d.template && d.projectId === projectId)
    .reduce((n, d) => n + d.words, 0)
}

export function writingStats(doc: SpaceDoc, now: number, span = 30): WritingStats {
  const days = doc.space.writing?.days ?? {}
  const { today, streak, week, recent } = dayStats(days, now, span)
  const written = Object.entries(days).filter(([, w]) => w > 0)
  const best = written.reduce<{ day: string; words: number } | null>(
    (b, [day, words]) => (!b || words > b.words ? { day, words } : b),
    null,
  )
  const total = liveDocuments(doc)
    .filter((d) => d.role === 'document' && !d.template)
    .reduce((n, d) => n + d.words, 0)
  return {
    today,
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
  return Object.values(doc.projects)
    .filter((p) => !p.deletedAt && p.wordTarget)
    .map((project) => {
      const words = projectWords(doc, project.id)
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
