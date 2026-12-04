/**
 * Story time (D51): when each scene happens in the story's world, as opposed
 * to when the reader meets it.
 *
 * A scene's time is whatever the writer types — "Day 3, evening",
 * "Spring 412", "14:00". It's ordered by the numbers in it, read left to
 * right (so "Year 412, day 3" comes before "Year 412, day 9"), with times of
 * day ("dawn", "evening") counting as part of the last number. A time with
 * nothing to order by ("The night before the wedding") is kept, just not
 * placed on the chronological line.
 *
 * From that the planner works out, without anything else to fill in:
 *  - the chronological order, with scenes at the same time side by side;
 *  - flashbacks: scenes told after something that happens later;
 *  - gaps: "6 days later" when the time jumps.
 */
import { isLive, type SpaceDoc } from './doc'
import { valueByKey } from './fields'
import type { Entity, ID, PlanNode, StoryPlan } from './model/types'
import { scenesInOrder, type SceneRef } from './plans'

const DAY_PARTS: Array<[RegExp, number]> = [
  [/\b(dawn|sunrise|daybreak|first light)\b/i, 0.1],
  [/\bmorning\b/i, 0.25],
  [/\b(noon|midday|lunchtime)\b/i, 0.5],
  [/\bafternoon\b/i, 0.6],
  [/\b(dusk|sunset|evening|twilight)\b/i, 0.75],
  [/\b(night|midnight|nightfall)\b/i, 0.9],
]

/** The numbers a time is ordered by, or null if there's nothing to order by. */
export function timeKey(label: string | null | undefined): number[] | null {
  const text = (label ?? '').trim()
  if (!text) return null
  const key: number[] = []
  for (const m of text.matchAll(/(-?)(\d+(?:\.\d+)?)/g)) {
    const before = m.index ? (text[m.index - 1] ?? '') : ''
    // A minus only counts as a sign at the start or after a space ("-40"), not in "1999-2000".
    const negative = m[1] === '-' && (!before || /\s/.test(before))
    key.push(Number(m[2] ?? 0) * (negative ? -1 : 1))
  }
  if (key[0] !== undefined && key[0] > 0 && /\b(bc|bce)\b/i.test(text)) key[0] = -key[0]
  const part = DAY_PARTS.find(([re]) => re.test(text))?.[1]
  if (part !== undefined) {
    if (key.length === 0) key.push(part)
    else if (Number.isInteger(key[key.length - 1])) key[key.length - 1]! += part
  }
  return key.length > 0 ? key : null
}

/** Compare two keys: left to right; a shorter key that matches so far comes first. */
export function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!
  }
  return a.length - b.length
}

const sameKey = (a: readonly number[], b: readonly number[]) => compareKeys(a, b) === 0

const UNITS: Record<string, string> = {
  minute: 'minutes',
  hour: 'hours',
  day: 'days',
  night: 'nights',
  week: 'weeks',
  month: 'months',
  season: 'seasons',
  year: 'years',
  age: 'ages',
}

/** The word just before a time's i-th number ("Year 412, day 3", 1 → "day"). */
function wordBefore(label: string, index: number): string | null {
  const matches = [...label.matchAll(/\d+/g)]
  const m = matches[index]
  if (!m || m.index === undefined) return null
  const start = index > 0 ? matches[index - 1]!.index! + matches[index - 1]![0].length : 0
  const w = /([A-Za-z]+)\W*$/.exec(label.slice(start, m.index))
  return w?.[1] ? w[1].toLowerCase() : null
}

/**
 * How much time passes between two moments, when the jump is worth noting:
 * compared at the first number that differs — "6 days later" when both count
 * it in the same unit ("Year 412, day 3" → "Year 412, day 9"), "Time passes"
 * when it jumps by more than one otherwise. Null for the next step along.
 */
export function gapBetween(fromLabel: string, from: number[], toLabel: string, to: number[]) {
  const i = from.findIndex((v, k) => to[k] !== undefined && Math.floor(v) !== Math.floor(to[k]!))
  if (i < 0) return null
  const jump = Math.floor(to[i]!) - Math.floor(from[i]!)
  if (jump <= 1) return null
  const word = wordBefore(fromLabel, i)
  if (word && word === wordBefore(toLabel, i) && UNITS[word]) return `${jump} ${UNITS[word]} later`
  return 'Time passes'
}

export interface TimedScene {
  ref: SceneRef
  /** What the writer typed ('' when not set). */
  when: string
  key: number[] | null
  /** Told after a scene that happens later: a flashback, going back before this scene. */
  goesBackBefore: SceneRef | null
}

export interface StoryMoment {
  /** The first-written label for this moment. */
  label: string
  key: number[]
  /** More than one: they happen at the same time (parallel). In reading order. */
  scenes: TimedScene[]
  /** How much time has passed since the moment before, when worth noting. */
  gap: string | null
}

export interface StoryTimeline {
  /** Every scene, in the order the reader meets them. */
  told: TimedScene[]
  /** Scenes with a time, in the order they happen. */
  moments: StoryMoment[]
  /** Scenes with no time, or one with nothing to order by. */
  unplaced: TimedScene[]
}

export function storyTimeline(plan: Pick<StoryPlan, 'outline'>): StoryTimeline {
  const told: TimedScene[] = []
  let latest: { key: number[]; ref: SceneRef } | null = null
  for (const ref of scenesInOrder(plan.outline)) {
    const when = (ref.scene.when ?? '').trim()
    const key = timeKey(when)
    const back = key && latest && compareKeys(key, latest.key) < 0 ? latest.ref : null
    told.push({ ref, when, key, goesBackBefore: back })
    if (key && (!latest || compareKeys(key, latest.key) > 0)) latest = { key, ref }
  }

  const placed = told
    .filter((t) => t.key)
    .sort((a, b) => compareKeys(a.key!, b.key!) || a.ref.number - b.ref.number)
  const moments: StoryMoment[] = []
  for (const t of placed) {
    const last = moments[moments.length - 1]
    if (last && sameKey(last.key, t.key!)) last.scenes.push(t)
    else
      moments.push({
        label: t.when,
        key: t.key!,
        scenes: [t],
        gap: last ? gapBetween(last.label, last.key, t.when, t.key!) : null,
      })
  }
  return { told, moments, unplaced: told.filter((t) => !t.key) }
}

/** Scenes happening at the same time as this one (other than itself). */
export function sameTimeAs(timeline: StoryTimeline, scene: PlanNode): SceneRef[] {
  const m = timeline.moments.find((x) => x.scenes.some((s) => s.ref.scene.id === scene.id))
  return m ? m.scenes.filter((s) => s.ref.scene.id !== scene.id).map((s) => s.ref) : []
}

/* ------------------------------------------------------------------ */
/* World events on the story's timeline (audit L7, D79)               */
/* ------------------------------------------------------------------ */

/** An event in the world, with the date it was given ("Autumn 1998"). */
export interface WorldEvent {
  id: string
  title: string
  when: string
}

export type ChronologyItem =
  /** Scenes at one time, and the world events at that time (or that they show). */
  | { kind: 'moment'; moment: StoryMoment; events: WorldEvent[] }
  /** A world event no scene shows, placed by its date. */
  | { kind: 'event'; event: WorldEvent; key: number[] }

/**
 * The chronological line with the world's events woven in: an event sits with
 * the scenes that show it (a scene's "Event"), or with scenes at the same
 * time, or on its own between them by its date. Events with no date to order
 * by are left off.
 */
export function chronology(timeline: StoryTimeline, events: WorldEvent[]): ChronologyItem[] {
  const shownIn = new Map<string, StoryMoment>()
  for (const m of timeline.moments)
    for (const s of m.scenes) if (s.ref.scene.eventId) shownIn.set(s.ref.scene.eventId, m)
  const items: ChronologyItem[] = timeline.moments.map((moment) => ({
    kind: 'moment',
    moment,
    events: [],
  }))
  const loose: Array<{ event: WorldEvent; key: number[] }> = []
  for (const event of events) {
    const linked = shownIn.get(event.id)
    const key = timeKey(event.when)
    const at = linked ?? (key ? timeline.moments.find((m) => sameKey(m.key, key)) : undefined)
    if (at) {
      const item = items.find((i) => i.kind === 'moment' && i.moment === at)
      if (item?.kind === 'moment') item.events.push(event)
    } else if (key) loose.push({ event, key })
  }
  loose.sort((a, b) => compareKeys(a.key, b.key))
  // Merge the loose events into the moments by time.
  const out: ChronologyItem[] = []
  let i = 0
  for (const item of items) {
    const mKey = item.kind === 'moment' ? item.moment.key : item.key
    while (i < loose.length && compareKeys(loose[i]!.key, mKey) < 0) {
      out.push({ kind: 'event', ...loose[i]! })
      i++
    }
    out.push(item)
  }
  for (; i < loose.length; i++) out.push({ kind: 'event', ...loose[i]! })
  return out
}

/** The space's dated world events (entries of the Event type), for `chronology`. */
export function worldEvents(doc: Pick<SpaceDoc, 'entities' | 'entityTypes'>): WorldEvent[] {
  const types = new Set(
    Object.values(doc.entityTypes)
      .filter((t) => isLive(t) && t.presetKey === 'event')
      .map((t) => t.id),
  )
  return Object.values(doc.entities)
    .filter((e) => isLive(e) && types.has(e.typeId))
    .map((e) => ({ id: e.id, title: e.title || 'Untitled event', when: eventWhen(e) }))
}

/** What an event's "When" says ('' when unset). */
export function eventWhen(e: Entity): string {
  const v = valueByKey(e, 'date')
  if (typeof v === 'string') return v.trim()
  return v && typeof v === 'object' && 'label' in v ? String(v.label).trim() : ''
}

/**
 * A scene that shows a world event (audit L7): it sits with the event on the
 * timeline, and takes the event's date if it has no time of its own yet.
 */
export function pickEvent(
  doc: Pick<SpaceDoc, 'entities'>,
  scene: PlanNode,
  eventId: ID,
): Partial<PlanNode> {
  const e = doc.entities[eventId]
  const when = e ? eventWhen(e) : ''
  return scene.when?.trim() || !when ? { eventId } : { eventId, when }
}
