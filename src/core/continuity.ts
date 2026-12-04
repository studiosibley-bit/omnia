/**
 * Continuity checks (D55): things in a plan that may not add up, worked out
 * from the scenes — nothing to fill in. Each points at the scenes involved.
 *
 * "problem": something contradicts itself (paid off before it's planted, one
 * person in two places at once, a scene pointing at something deleted).
 * "check": worth a look (an open clue, a subplot that fades out, a time with
 * nothing to order it by, a part with no scenes yet).
 */
import type { SpaceDoc } from './doc'
import type { ID, StoryPlan } from './model/types'
import {
  arcMoments,
  clueStatus,
  isLeafKind,
  sceneEntityIds,
  scenesInOrder,
  scenesInThread,
  scenesWithin,
  unitLabel,
  type SceneRef,
} from './plans'
import { readText } from './mentions'
import { storyTimeline } from './storyTime'

export type IssueLevel = 'problem' | 'check'
export type IssueArea = 'clues' | 'time' | 'people' | 'subplots' | 'structure'

export interface Issue {
  id: string
  level: IssueLevel
  area: IssueArea
  text: string
  /** The scenes it's about, in reading order. */
  scenes: SceneRef[]
}

const PEOPLE = new Set(['character', 'person'])

export function continuityIssues(doc: SpaceDoc, plan: StoryPlan): Issue[] {
  const out: Issue[] = []
  const refs = scenesInOrder(plan.outline)
  const byId = new Map(refs.map((r) => [r.scene.id, r]))
  const ref = (id: ID | null | undefined) => (id ? byId.get(id) : undefined)
  const name = (id: ID) => doc.entities[id]?.title || 'Someone'
  const isPerson = (id: ID) => {
    const e = doc.entities[id]
    return !!e && PEOPLE.has(doc.entityTypes[e.typeId]?.presetKey ?? '')
  }
  const add = (issue: Omit<Issue, 'scenes'> & { scenes: Array<SceneRef | null | undefined> }) =>
    out.push({
      ...issue,
      scenes: issue.scenes.filter((s): s is SceneRef => !!s).sort((a, b) => a.number - b.number),
    })

  /* ---------- Clues ---------- */
  for (const c of clueStatus(plan)) {
    const what = `“${readText(c.clue.text) || 'Untitled clue'}”`
    if (c.state === 'out of order') {
      add({
        id: `clue-order:${c.clue.id}`,
        level: 'problem',
        area: 'clues',
        text: `${what} is paid off in scene ${c.revealed?.number} before it’s planted in scene ${c.planted?.number}.`,
        scenes: [c.planted, c.revealed],
      })
    } else if (!c.clue.plantedIn && c.clue.revealedIn && ref(c.clue.revealedIn)) {
      add({
        id: `clue-unplanted:${c.clue.id}`,
        level: 'problem',
        area: 'clues',
        text: `${what} is paid off in scene ${ref(c.clue.revealedIn)!.number} but never planted.`,
        scenes: [ref(c.clue.revealedIn)],
      })
    } else if (c.state === 'open' && c.planted) {
      add({
        id: `clue-open:${c.clue.id}`,
        level: 'check',
        area: 'clues',
        text: `${what} is planted in scene ${c.planted.number} but never paid off.`,
        scenes: [c.planted],
      })
    }
  }

  /* ---------- Time ---------- */
  const timeline = storyTimeline(plan)
  for (const m of timeline.moments) {
    if (m.scenes.length < 2) continue
    // The same person in two different places at the same time.
    const where = new Map<ID, Array<{ ref: SceneRef; place: ID }>>()
    for (const t of m.scenes) {
      const place = t.ref.scene.placeId
      if (!place) continue
      for (const id of sceneEntityIds(t.ref.scene)) {
        if (!isPerson(id)) continue
        where.set(id, [...(where.get(id) ?? []), { ref: t.ref, place }])
      }
    }
    for (const [id, list] of where) {
      const places = new Set(list.map((x) => x.place))
      if (places.size < 2) continue
      add({
        id: `two-places:${id}:${m.scenes[0]!.ref.scene.id}`,
        level: 'problem',
        area: 'time',
        text: `${name(id)} is in two places at once (“${m.label}”): ${[...places].map(name).join(' and ')}.`,
        scenes: list.map((x) => x.ref),
      })
    }
  }
  const unordered = timeline.told.filter((t) => t.when && !t.key)
  if (unordered.length) {
    add({
      id: 'time-unordered',
      level: 'check',
      area: 'time',
      text: `${unordered.length === 1 ? 'A scene has a time' : `${unordered.length} scenes have times`} with nothing to order by — add a number (a day, a year) to place ${unordered.length === 1 ? 'it' : 'them'} on the timeline.`,
      scenes: unordered.map((t) => t.ref),
    })
  }

  /* ---------- People ---------- */
  for (const arc of plan.arcs) {
    const who = name(arc.entityId)
    for (const { moment, scene } of arcMoments(plan, arc)) {
      if (sceneEntityIds(scene.scene).has(arc.entityId)) continue
      add({
        id: `arc-absent:${moment.id}`,
        level: 'check',
        area: 'people',
        text: `${who}’s ${(moment.kind || 'turning point').toLowerCase()} is in scene ${scene.number}, but ${who} isn’t in that scene.`,
        scenes: [scene],
      })
    }
  }
  for (const r of refs) {
    const s = r.scene
    const gone = [s.povId, s.placeId, s.eventId, ...(s.cast ?? [])].filter(
      (id): id is ID => !!id && (!doc.entities[id] || doc.entities[id]!.deletedAt !== undefined),
    )
    if (gone.length) {
      add({
        id: `missing:${s.id}`,
        level: 'problem',
        area: 'people',
        text: `Scene ${r.number} points at ${gone.length === 1 ? 'an entry that was deleted' : `${gone.length} entries that were deleted`}.`,
        scenes: [r],
      })
    }
  }
  if (refs.length >= 3) {
    const noPov = refs.filter((r) => !r.scene.povId)
    if (noPov.length && noPov.length <= refs.length / 2) {
      add({
        id: 'no-pov',
        level: 'check',
        area: 'people',
        text: `${noPov.length === 1 ? 'A scene has' : `${noPov.length} scenes have`} no point of view, while the rest do.`,
        scenes: noPov,
      })
    }
    const noPlace = refs.filter((r) => !r.scene.placeId)
    if (noPlace.length && noPlace.length <= refs.length / 2) {
      add({
        id: 'no-place',
        level: 'check',
        area: 'people',
        text: `${noPlace.length === 1 ? 'A scene isn’t' : `${noPlace.length} scenes aren’t`} set anywhere yet.`,
        scenes: noPlace,
      })
    }
  }

  /* ---------- Subplots ---------- */
  for (const t of plan.threads) {
    const scenes = scenesInThread(plan, t.id)
    const what = `“${t.name || 'Untitled subplot'}”`
    if (scenes.length === 0) {
      add({
        id: `thread-empty:${t.id}`,
        level: 'check',
        area: 'subplots',
        text: `${what} isn’t in any scene yet.`,
        scenes: [],
      })
      continue
    }
    const last = scenes[scenes.length - 1]!
    if (refs.length >= 5 && last.number < refs.length * 0.6) {
      add({
        id: `thread-fades:${t.id}`,
        level: 'check',
        area: 'subplots',
        text: `${what} isn’t seen after scene ${last.number} of ${refs.length} — is it resolved?`,
        scenes: [last],
      })
    }
  }

  /* ---------- Structure ---------- */
  if (refs.length > 0) {
    const empty: string[] = []
    const walk = (nodes: StoryPlan['outline']['nodes']) =>
      nodes.forEach((n) => {
        if (isLeafKind(n.kind)) return
        if (scenesWithin(n).length === 0)
          empty.push(`${unitLabel(plan, n.kind ?? 'act')} “${readText(n.text) || 'Untitled'}”`)
        else walk(n.children)
      })
    walk(plan.outline.nodes)
    if (empty.length) {
      add({
        id: 'empty-parts',
        level: 'check',
        area: 'structure',
        text: `${empty.length === 1 ? 'A part has' : `${empty.length} parts have`} no scenes yet: ${empty.slice(0, 4).join(', ')}${empty.length > 4 ? '…' : ''}.`,
        scenes: [],
      })
    }
  }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'problem' ? -1 : 1))
}
