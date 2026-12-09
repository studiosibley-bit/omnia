/**
 * A script breakdown (D121): who and where is in every scene, the way a
 * production plans a shoot. Scene by scene: its number, inside or outside,
 * the place, the time of day, its length in eighths of a page, who speaks and
 * who else is there. Then the same turned round: each character's scenes, and
 * each place's. Names are matched to the space's characters and places, so
 * "MARA" in a cue and Mara Calloway in the world are one person.
 */
import { liveEntities, type SpaceDoc } from './doc'
import type { Entity, ID } from './model/types'
import { elementInfo, parseHeading, speakerName, wrapLines, type ScriptLine } from './screenplay'

/** Part of a script: a whole document, or one planned scene's writing. */
export interface ScriptChunk {
  lines: readonly ScriptLine[]
  /** When it's a planned scene: its name (used when the writing has no scene heading). */
  title?: string
  /** Who the plan says is in it, and where it's set. */
  cast?: readonly ID[]
  placeId?: ID | null
}

export interface World {
  people: readonly Entity[]
  places: readonly Entity[]
}

export interface Person {
  name: string
  entityId?: ID
}

export interface BreakdownScene {
  number: number
  heading: string
  /** INT., EXT., INT./EXT. or I/E. ('' when the heading doesn't say). */
  inOut: string
  place: string
  placeId?: ID
  time: string
  /** Length in eighths of a page (at least one). */
  eighths: number
  /** Who speaks, in order of first line. */
  speaking: Person[]
  /** Who else is there: named in the action, or in the plan's cast, without a line. */
  silent: Person[]
}

export interface CastRow extends Person {
  /** Scene numbers, in order. */
  scenes: number[]
  speeches: number
  eighths: number
}

export interface PlaceRow {
  name: string
  entityId?: ID
  scenes: number[]
  inOut: string[]
  times: string[]
  eighths: number
}

export interface Breakdown {
  scenes: BreakdownScene[]
  cast: CastRow[]
  places: PlaceRow[]
  eighths: number
}

const LINES_PER_PAGE = 55

/** Eighths of a page as scripts write them: "1 3/8", "4/8", "2". */
export function formatEighths(eighths: number): string {
  const pages = Math.floor(eighths / 8)
  const rest = eighths % 8
  if (!rest) return String(pages)
  return pages ? `${pages} ${rest}/8` : `${rest}/8`
}

const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function breakdown(chunks: readonly ScriptChunk[], world: World): Breakdown {
  // Full names and aliases first; then first names ("MARA"), when only one person has it.
  const byName = new Map<string, Entity>()
  const firsts = new Map<string, Entity | null>()
  for (const e of world.people) {
    for (const n of [e.title, ...(e.aliases ?? [])].map(norm)) if (n) byName.set(n, e)
    const first = norm(e.title).split(' ')[0]
    if (first && first.length >= 3) firsts.set(first, firsts.has(first) ? null : e)
  }
  for (const [n, e] of firsts) if (e && !byName.has(n)) byName.set(n, e)
  const personNames = [...byName.keys()].sort((a, b) => b.length - a.length)
  const mention =
    personNames.length > 0
      ? new RegExp(
          `(?<![\\p{L}\\p{N}])(${personNames.map(escape).join('|')})(?![\\p{L}\\p{N}])`,
          'giu',
        )
      : null
  const placeNames = world.places
    .flatMap((e) => [e.title, ...(e.aliases ?? [])].map((n) => [norm(n), e] as const))
    .filter(([n]) => n)
    .sort((a, b) => b[0].length - a[0].length)
  const peopleById = new Map(world.people.map((e) => [e.id, e]))
  const placesById = new Map(world.places.map((e) => [e.id, e]))

  /** A heading's place: the longest world place it starts with, or any part of it names. */
  const placeOf = (place: string) => {
    const parts = place.split(/\s+[-–—]\s+/).map(norm)
    for (const [n, e] of placeNames)
      if (parts.some((p) => p === n || p.startsWith(`${n} `))) return e
    return undefined
  }

  const scenes: BreakdownScene[] = []
  const speeches = new Map<string, number>()
  const personKey = (p: Person) => p.entityId ?? `name:${p.name}`

  for (const chunk of chunks) {
    let current: BreakdownScene | null = null
    let lines = 0
    const close = () => {
      if (!current) return
      current.eighths = Math.max(1, Math.round((lines / LINES_PER_PAGE) * 8))
      // The plan's cast and place fill in what the writing doesn't say.
      for (const id of chunk.cast ?? []) {
        const e = peopleById.get(id)
        if (e) addSilent(current, { name: e.title, entityId: e.id })
      }
      const plannedPlace = chunk.placeId ? placesById.get(chunk.placeId) : undefined
      if (plannedPlace && !current.placeId) {
        current.placeId = plannedPlace.id
        if (!current.place) current.place = plannedPlace.title.toUpperCase()
      }
      scenes.push(current)
      current = null
    }
    const open = (heading: string) => {
      close()
      const h = parseHeading(heading)
      const place = placeOf(h.place)
      current = {
        number: scenes.length + 1,
        heading: heading.trim().toUpperCase(),
        inOut: h.prefix.replace(/\s+$/, ''),
        place: h.place,
        placeId: place?.id,
        time: h.time,
        eighths: 0,
        speaking: [],
        silent: [],
      }
      lines = 0
    }
    chunk.lines.forEach((l, i) => {
      if (l.type === 'sceneHeading') {
        if (l.text.trim()) open(l.text)
        else return
      } else if (!current) {
        // Writing before any heading: a planned scene stands in for one; otherwise it's a preamble.
        if (!chunk.title || !l.text.trim()) return
        open(chunk.title)
        current!.heading = chunk.title
        current!.inOut = ''
        current!.place = ''
        current!.time = ''
      }
      const scene = current!
      const info = elementInfo(l.type)!
      lines += (i === 0 ? 0 : info.before) + wrapLines(l.text, info.width)
      if (l.type === 'character') {
        const name = speakerName(l.text)
        if (!name) return
        const e = byName.get(norm(name))
        const who: Person = e ? { name: e.title, entityId: e.id } : { name }
        if (!scene.speaking.some((p) => personKey(p) === personKey(who))) scene.speaking.push(who)
        scene.silent = scene.silent.filter((p) => personKey(p) !== personKey(who))
        speeches.set(personKey(who), (speeches.get(personKey(who)) ?? 0) + 1)
      } else if ((l.type === 'action' || l.type === 'shot') && mention) {
        for (const m of l.text.matchAll(mention)) {
          // Names are capitalised; "we hope" isn't Hope.
          if (!/^\p{Lu}/u.test(m[1]!)) continue
          const e = byName.get(norm(m[1]!))
          if (e) addSilent(scene, { name: e.title, entityId: e.id })
        }
      }
    })
    close()
  }

  function addSilent(scene: BreakdownScene, who: Person) {
    const k = personKey(who)
    if (
      scene.speaking.some((p) => personKey(p) === k) ||
      scene.silent.some((p) => personKey(p) === k)
    )
      return
    scene.silent.push(who)
  }

  const cast = new Map<string, CastRow>()
  const places = new Map<string, PlaceRow>()
  for (const s of scenes) {
    for (const p of [...s.speaking, ...s.silent]) {
      const k = personKey(p)
      const row = cast.get(k) ?? { ...p, scenes: [], speeches: speeches.get(k) ?? 0, eighths: 0 }
      row.scenes.push(s.number)
      row.eighths += s.eighths
      cast.set(k, row)
    }
    if (s.place || s.placeId) {
      // A place that isn't in the world is grouped by its main name: "CINDER ROCK - LANDING" is at CINDER ROCK.
      const main = s.place.split(/\s+[-–—]\s+/)[0]!
      const k = s.placeId ?? `name:${main}`
      const name = s.placeId ? placesById.get(s.placeId)!.title : main
      const row = places.get(k) ?? {
        name,
        entityId: s.placeId,
        scenes: [],
        inOut: [],
        times: [],
        eighths: 0,
      }
      row.scenes.push(s.number)
      row.eighths += s.eighths
      if (s.inOut && !row.inOut.includes(s.inOut)) row.inOut.push(s.inOut)
      if (s.time && !row.times.includes(s.time)) row.times.push(s.time)
      places.set(k, row)
    }
  }
  const byWeight = <T extends { scenes: number[]; eighths: number; name: string }>(a: T, b: T) =>
    b.scenes.length - a.scenes.length || b.eighths - a.eighths || a.name.localeCompare(b.name)
  return {
    scenes,
    cast: [...cast.values()].sort(byWeight),
    places: [...places.values()].sort(byWeight),
    eighths: scenes.reduce((t, s) => t + s.eighths, 0),
  }
}

/** The space's characters (and people) and places, for matching names. */
export function breakdownWorld(doc: SpaceDoc): World {
  const typesOf = (...keys: string[]) =>
    new Set(
      Object.values(doc.entityTypes)
        .filter((t) => t.presetKey && keys.includes(t.presetKey))
        .map((t) => t.id),
    )
  const people = typesOf('character', 'person')
  const places = typesOf('location')
  const live = liveEntities(doc).filter((e) => e.title.trim())
  return {
    people: live.filter((e) => people.has(e.typeId)),
    places: live.filter((e) => places.has(e.typeId)),
  }
}

export type BreakdownTable = 'scenes' | 'cast' | 'places'

/** One of the breakdown's tables as a spreadsheet (CSV). */
export function breakdownCsv(b: Breakdown, table: BreakdownTable = 'scenes'): string {
  const cell = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows: Array<Array<string | number>> =
    table === 'cast'
      ? [
          ['Character', 'Scenes', 'Number of scenes', 'Speeches', 'Pages'],
          ...b.cast.map((c) => [
            c.name,
            c.scenes.join(' '),
            c.scenes.length,
            c.speeches,
            formatEighths(c.eighths),
          ]),
        ]
      : table === 'places'
        ? [
            ['Place', 'Int/Ext', 'Times', 'Scenes', 'Number of scenes', 'Pages'],
            ...b.places.map((p) => [
              p.name,
              p.inOut.join(' '),
              p.times.join('; '),
              p.scenes.join(' '),
              p.scenes.length,
              formatEighths(p.eighths),
            ]),
          ]
        : [
            ['Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Speaking', 'Also there', 'Heading'],
            ...b.scenes.map((s) => [
              s.number,
              s.inOut,
              s.place,
              s.time,
              formatEighths(s.eighths),
              s.speaking.map((p) => p.name).join('; '),
              s.silent.map((p) => p.name).join('; '),
              s.heading,
            ]),
          ]
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n'
}
