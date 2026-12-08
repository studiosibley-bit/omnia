/**
 * Where an entry turns up in the manuscript (D112, writer review P2-3): "Wren —
 * 214 mentions in 11 chapters; last seen in chapter 6". Worked out from the
 * words on demand, never stored.
 *
 * An entry is found by its @-mentions, and by its name written as plain text:
 * its title, its other names, and — for a character or person — a first name
 * no one else shares ("Wren" for Wren Calloway). "The Ferryman" is found as
 * "Ferryman" too, since mid-sentence it's "the Ferryman". Names are matched as whole
 * words, capitals and all, so "Will" the person isn't "will" the verb.
 *
 * Plain-text names can be turned into mentions ("Link these"), keeping the
 * words as written.
 */
import { isLive, liveEntities, type SpaceDoc } from './doc'
import { sceneDocuments } from './manuscript'
import { readText } from './mentions'
import type { Entity, ID, Project, RichContent, StoryPlan } from './model/types'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { currentPlan, scenesInOrder, type SceneRef } from './plans'
import { setContent } from './writing'

const PEOPLE = new Set(['character', 'person'])

export const isPersonEntry = (doc: SpaceDoc, e: Entity) =>
  PEOPLE.has(doc.entityTypes[e.typeId]?.presetKey ?? '')

/* ------------------------------------------------------------------ */
/* Names                                                               */
/* ------------------------------------------------------------------ */

/** Every name an entry goes by in the text, longest first. */
export function namesOf(doc: SpaceDoc, e: Entity): string[] {
  const names = new Set<string>()
  const add = (n: string | undefined) => {
    const t = n?.trim()
    if (t && t.length >= 2) names.add(t)
  }
  add(e.title)
  e.aliases?.forEach(add)
  // "The Ferryman" is "the Ferryman" mid-sentence: the name without its article.
  for (const n of [...names]) {
    const bare = /^(?:The|A|An) (\p{Lu}.*)$/u.exec(n)?.[1]
    if (bare) add(bare)
  }
  if (isPersonEntry(doc, e)) {
    const first = firstName(e.title)
    if (first && !firstNameShared(doc, e, first)) add(first)
  }
  return [...names].sort((a, b) => b.length - a.length)
}

/** Words a title can start with that aren't a first name: "The Ferryman", "Captain Rook". */
const NOT_A_NAME = new Set(
  (
    'the a an mr mrs ms miss mx dr sir dame lady lord madam captain capt old young king queen ' +
    'prince princess saint st father mother brother sister uncle aunt professor prof doctor ' +
    'magistrate master mistress general colonel sergeant'
  ).split(' '),
)

function firstName(title: string): string | null {
  const words = title.trim().split(/\s+/)
  const first = (words[0] ?? '').replace(/\.$/, '')
  if (words.length < 2 || first.length < 3 || NOT_A_NAME.has(first.toLowerCase())) return null
  return /^\p{Lu}/u.test(first) ? first : null
}

function firstNameShared(doc: SpaceDoc, e: Entity, first: string): boolean {
  return liveEntities(doc).some(
    (o) =>
      o.id !== e.id &&
      (o.title.trim() === first ||
        (isPersonEntry(doc, o) && firstName(o.title) === first) ||
        o.aliases?.includes(first)),
  )
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** One pattern for many entries' names, and which entry each name belongs to. */
export interface NameIndex {
  pattern: RegExp | null
  owner: Map<string, ID>
}

export function nameIndex(doc: SpaceDoc, entries: readonly Entity[]): NameIndex {
  const owner = new Map<string, ID>()
  for (const e of entries) for (const n of namesOf(doc, e)) if (!owner.has(n)) owner.set(n, e.id)
  const names = [...owner.keys()].sort((a, b) => b.length - a.length)
  if (names.length === 0) return { pattern: null, owner }
  return {
    pattern: new RegExp(
      `(?<![\\p{L}\\p{N}_])(?:${names.map(escape).join('|')})(?![\\p{L}\\p{N}_])`,
      'gu',
    ),
    owner,
  }
}

/* ------------------------------------------------------------------ */
/* Counting                                                            */
/* ------------------------------------------------------------------ */

export interface Found {
  /** @-mentions. */
  mentions: number
  /** The name written as plain text. */
  plain: number
}

/** Who appears in a piece of writing, and how often (mentions and plain names). */
export function whoAppears(content: RichContent | null, index: NameIndex): Map<ID, Found> {
  const out = new Map<ID, Found>()
  const bump = (id: ID, key: keyof Found) => {
    const f = out.get(id) ?? { mentions: 0, plain: 0 }
    f[key]++
    out.set(id, f)
  }
  const walk = (c: RichContent) => {
    if (c.type === 'mention' && c.attrs?.id) bump(String(c.attrs.id), 'mentions')
    else if (c.type === 'text' && c.text && index.pattern)
      for (const m of c.text.matchAll(index.pattern)) {
        const id = index.owner.get(m[0])
        if (id) bump(id, 'plain')
      }
    c.content?.forEach(walk)
  }
  if (content) walk(content)
  return out
}

export interface SceneAppearance {
  ref: SceneRef
  /** The chapter (or other part) it's in: "Chapter 3 — Steam and Iron". */
  chapter: string | null
  found: Found
}

export interface Appearances {
  story: Project
  plan: StoryPlan
  scenes: SceneAppearance[]
  total: number
  plain: number
  /** How many chapters (or other parts) it's in. */
  chapters: number
  /** Scenes written so far, and the last of those it's in. */
  lastSeen: SceneAppearance | null
}

/** Where an entry turns up in each story's writing (stories it's never in are left out). */
export function appearancesOf(doc: SpaceDoc, entityId: ID): Appearances[] {
  const e = doc.entities[entityId]
  if (!e) return []
  const index = nameIndex(doc, [e])
  const docs = sceneDocuments(doc)
  const out: Appearances[] = []
  for (const story of Object.values(doc.projects)) {
    if (!isLive(story)) continue
    const plan = currentPlan(doc, story.id)
    if (!plan) continue
    const scenes: SceneAppearance[] = []
    for (const ref of scenesInOrder(plan.outline)) {
      const d = docs.get(ref.scene.id)
      if (!d) continue
      const found = whoAppears(d.content, index).get(entityId)
      if (!found) continue
      const unit = ref.group ?? ref.act
      scenes.push({ ref, chapter: unit ? readText(unit.text) || 'Untitled' : null, found })
    }
    if (scenes.length === 0) continue
    const total = scenes.reduce((n, s) => n + s.found.mentions + s.found.plain, 0)
    out.push({
      story,
      plan,
      scenes,
      total,
      plain: scenes.reduce((n, s) => n + s.found.plain, 0),
      chapters: new Set(scenes.map((s) => s.chapter ?? s.ref.scene.id)).size,
      lastSeen: scenes.at(-1) ?? null,
    })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Link these                                                          */
/* ------------------------------------------------------------------ */

/**
 * Turn an entry's plain-text names into @-mentions, in every scene of a story
 * (or every story). Each keeps the words as written ("Wren", not "Wren Calloway").
 * One patch per changed document: one undo step.
 */
export function linkMentions(
  doc: SpaceDoc,
  entityId: ID,
  ctx: OpContext,
  storyId?: ID | null,
): Patch[] {
  const e = doc.entities[entityId]
  if (!e) return []
  const index = nameIndex(doc, [e])
  if (!index.pattern) return []
  const pattern = index.pattern
  const ids = new Set<ID>()
  for (const story of Object.values(doc.projects)) {
    if (!isLive(story) || (storyId && story.id !== storyId)) continue
    const plan = currentPlan(doc, story.id)
    if (plan) for (const r of scenesInOrder(plan.outline)) ids.add(r.scene.id)
  }
  const patches: Patch[] = []
  for (const [sceneId, d] of sceneDocuments(doc)) {
    if (!ids.has(sceneId) || !d.content) continue
    let changed = false
    const link = (c: RichContent): RichContent => {
      if (!c.content) return c
      const kids: RichContent[] = []
      for (const k of c.content) {
        if (k.type !== 'text' || !k.text) {
          kids.push(link(k))
          continue
        }
        let at = 0
        for (const m of k.text.matchAll(pattern)) {
          if (m.index > at) kids.push({ ...k, text: k.text.slice(at, m.index) })
          kids.push({
            type: 'mention',
            attrs: { id: e.id, label: e.title, shown: m[0] === e.title ? null : m[0] },
            ...(k.marks ? { marks: k.marks } : {}),
          })
          at = m.index + m[0].length
          changed = true
        }
        if (at === 0) kids.push(k)
        else if (at < k.text.length) kids.push({ ...k, text: k.text.slice(at) })
      }
      return { ...c, content: kids }
    }
    const content = link(d.content)
    if (changed) patches.push(...setContent(doc, d.id, content, ctx))
  }
  return patches
}
