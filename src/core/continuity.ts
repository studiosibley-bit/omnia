/**
 * Continuity checks (D55): things in a plan that may not add up, worked out
 * from the scenes — nothing to fill in. Each points at the scenes involved.
 *
 * "problem": something contradicts itself (paid off before it's planted, one
 * person in two places at once, a scene pointing at something deleted).
 * "check": worth a look (an open clue, a subplot that fades out, a time with
 * nothing to order it by, a part with no scenes yet).
 */
import { isPersonEntry, nameIndex, whoAppears } from './appearances'
import { liveEntities, type SpaceDoc } from './doc'
import { sceneDocuments } from './manuscript'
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
import { nameSlips } from './nameSlips'
import { lifeProblem } from './lifeDates'
import { storyTimeline } from './storyTime'

export type IssueLevel = 'problem' | 'check'
export type IssueArea = 'clues' | 'time' | 'people' | 'names' | 'subplots' | 'structure'

export interface Issue {
  id: string
  level: IssueLevel
  area: IssueArea
  text: string
  /** The scenes it's about, in reading order. */
  scenes: SceneRef[]
  /** An entry in the Trash this is about — the panel offers to restore it (S4, D85). */
  restoreId?: ID
  /** A name spelled two ways (D118): the panel offers to fix it, or keep it as another name. */
  slip?: { slip: string; name: string; entityId: ID }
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
  // One item per missing entry, naming it, with every scene it's still in (S4, D85).
  const missing = new Map<ID, SceneRef[]>()
  for (const r of refs) {
    const s = r.scene
    const ids = new Set([s.povId, s.placeId, s.eventId, ...(s.cast ?? [])])
    for (const id of ids) {
      if (!id) continue
      const e = doc.entities[id]
      if (e && e.deletedAt === undefined) continue
      missing.set(id, [...(missing.get(id) ?? []), r])
    }
  }
  const inScenes = (scenes: SceneRef[]) =>
    scenes.length === 1 ? `scene ${scenes[0]!.number}` : `${scenes.length} scenes`
  const forGood = [...missing].filter(([id]) => !doc.entities[id])
  for (const [id, scenes] of missing) {
    const e = doc.entities[id]
    if (!e) continue
    add({
      id: `missing:${id}`,
      level: 'problem',
      area: 'people',
      text: `${e.title || 'An entry'} is in the Trash but still in ${inScenes(scenes)}.`,
      scenes,
      restoreId: id,
    })
  }
  if (forGood.length) {
    const scenes = [...new Set(forGood.flatMap(([, sc]) => sc))]
    add({
      id: 'missing:gone',
      level: 'problem',
      area: 'people',
      text: `${forGood.length === 1 ? 'An entry that was deleted for good is' : `${forGood.length} entries that were deleted for good are`} still in ${inScenes(scenes)}.`,
      scenes,
    })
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

  /* Born and died (D119): someone in a scene before they're born, or after they've died.
     A flashback is fine: it's judged by when the scene happens, not when it's told. */
  const lifeIssues = new Map<
    string,
    { id: ID; kind: 'unborn' | 'dead'; date: string; sc: SceneRef[] }
  >()
  for (const r of refs) {
    if (!r.scene.when) continue
    const ids = new Set([...(r.scene.cast ?? []), ...(r.scene.povId ? [r.scene.povId] : [])])
    for (const id of ids) {
      const e = doc.entities[id]
      if (!e || e.deletedAt || !isPerson(id)) continue
      const p = lifeProblem(e, r.scene.when)
      if (!p) continue
      const key = `${p.kind}:${id}`
      const had = lifeIssues.get(key) ?? { id, kind: p.kind, date: p.date, sc: [] }
      had.sc.push(r)
      lifeIssues.set(key, had)
    }
  }
  for (const [key, l] of lifeIssues) {
    const where = l.sc.length === 1 ? `scene ${l.sc[0]!.number}` : `${l.sc.length} scenes`
    add({
      id: `life-${key}`,
      level: 'problem',
      area: 'people',
      text:
        l.kind === 'dead'
          ? `${name(l.id)} is in ${where}, after their death (${l.date}).`
          : `${name(l.id)} is in ${where}, before they’re born (${l.date}).`,
      scenes: l.sc,
    })
  }

  /* The writing against the cast (D112): someone named in a scene's words but not in its
     cast, or in its cast but never named. Only scenes with a cast filled in, and enough
     words to judge by; the point-of-view character may never be named ("I"), so isn't asked. */
  const docs = sceneDocuments(doc)
  const people = liveEntities(doc).filter((e) => isPersonEntry(doc, e))
  if (people.length) {
    const index = nameIndex(doc, people)
    const personIds = new Set(people.map((e) => e.id))
    const unlisted = new Map<ID, SceneRef[]>()
    const unnamed = new Map<ID, SceneRef[]>()
    const note = (m: Map<ID, SceneRef[]>, id: ID, r: SceneRef) =>
      m.set(id, [...(m.get(id) ?? []), r])
    for (const r of refs) {
      const cast = r.scene.cast ?? []
      const d = docs.get(r.scene.id)
      if ((cast.length === 0 && !r.scene.povId) || !d || d.words < 50) continue
      const inScene = sceneEntityIds(r.scene)
      const named = whoAppears(d.content, index)
      for (const id of named.keys())
        if (personIds.has(id) && !inScene.has(id)) note(unlisted, id, r)
      for (const id of cast) if (personIds.has(id) && !named.has(id)) note(unnamed, id, r)
    }
    const scenesWord = (sc: SceneRef[]) =>
      sc.length === 1 ? `scene ${sc[0]!.number}` : `${sc.length} scenes`
    for (const [id, sc] of unlisted)
      add({
        id: `unlisted:${id}`,
        level: 'check',
        area: 'people',
        text: `${name(id)} is named in the writing of ${scenesWord(sc)}, but isn’t in ${sc.length === 1 ? 'its' : 'their'} cast.`,
        scenes: sc,
      })
    for (const [id, sc] of unnamed)
      add({
        id: `unnamed:${id}`,
        level: 'check',
        area: 'people',
        text: `${name(id)} is in the cast of ${scenesWord(sc)}, but never named in ${sc.length === 1 ? 'its' : 'their'} writing.`,
        scenes: sc,
      })
  }

  /* ---------- Names (D118) ---------- */
  // A name in the world spelled another way in the writing: "Tamzin" for Tamsin.
  const writing = refs.flatMap((r) => {
    const d = docs.get(r.scene.id)
    return d ? [{ id: r.scene.id, content: d.content }] : []
  })
  for (const s of nameSlips(doc, writing)) {
    const times = s.count === 1 ? 'once' : s.count === 2 ? 'twice' : `${s.count} times`
    const whose = doc.entities[s.entityId]?.title
    add({
      id: `name-slip:${s.slip}`,
      level: 'check',
      area: 'names',
      text: `“${s.slip}” (written ${times}) looks like a slip for “${s.name}”${whose && whose !== s.name ? ` (${whose})` : ''}.`,
      scenes: s.where.map((id) => byId.get(id)),
      slip: { slip: s.slip, name: s.name, entityId: s.entityId },
    })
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
