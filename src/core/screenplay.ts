/**
 * Screenplays (D70): the elements of a script, what follows what as you type,
 * and the industry page model — 12-point Courier, about 55 lines to a page,
 * each element at its own width — used for live page breaks, the page count,
 * (CONT'D), and (later) exports. Pure, so the editor and exports agree.
 */
import type { RichContent } from './model/types'
import { toPlainText } from './richText'

export type ScriptElement =
  | 'sceneHeading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'
  | 'shot'
  | 'actHeading'

export interface ElementInfo {
  type: ScriptElement
  label: string
  /** ⌘ + this key switches the line to it (as in Final Draft). */
  key: string
  /** The grey hint on an empty line of this kind. */
  hint: string
  /** Width of the line in characters (Courier 12: ten to the inch). */
  width: number
  /** Blank lines before it. */
  before: number
  /** Written in capitals. */
  caps?: boolean
}

export const SCRIPT_ELEMENTS: ElementInfo[] = [
  {
    type: 'sceneHeading',
    label: 'Scene heading',
    key: '1',
    hint: 'INT. LOCATION — DAY',
    width: 60,
    before: 2,
    caps: true,
  },
  {
    type: 'action',
    label: 'Action',
    key: '2',
    hint: 'What we see and hear…',
    width: 60,
    before: 1,
  },
  {
    type: 'character',
    label: 'Character',
    key: '3',
    hint: 'CHARACTER',
    width: 38,
    before: 1,
    caps: true,
  },
  {
    type: 'parenthetical',
    label: 'Parenthetical',
    key: '4',
    hint: '(how it’s said)',
    width: 24,
    before: 0,
  },
  { type: 'dialogue', label: 'Dialogue', key: '5', hint: 'What they say…', width: 35, before: 0 },
  {
    type: 'transition',
    label: 'Transition',
    key: '6',
    hint: 'CUT TO:',
    width: 20,
    before: 1,
    caps: true,
  },
  { type: 'shot', label: 'Shot', key: '7', hint: 'CLOSE ON —', width: 60, before: 1, caps: true },
  {
    type: 'actHeading',
    label: 'Act heading',
    key: '8',
    hint: 'ACT ONE',
    width: 60,
    before: 2,
    caps: true,
  },
]

const INFO = new Map(SCRIPT_ELEMENTS.map((e) => [e.type, e]))
export const elementInfo = (t: string) => INFO.get(t as ScriptElement)
export const isScriptElement = (t: string): t is ScriptElement => INFO.has(t as ScriptElement)

/** What Enter makes next (after a line with words on it). */
export const NEXT_ON_ENTER: Record<ScriptElement, ScriptElement> = {
  sceneHeading: 'action',
  action: 'action',
  character: 'dialogue',
  parenthetical: 'dialogue',
  dialogue: 'action',
  transition: 'sceneHeading',
  shot: 'action',
  actHeading: 'sceneHeading',
}

/** Tab on an empty line steps through these (Shift-Tab goes back). */
export const TAB_CYCLE: ScriptElement[] = ['action', 'character', 'transition', 'sceneHeading']

/** What Tab does on a line with words on it (if anything). */
export const TAB_ON_TEXT: Partial<Record<ScriptElement, ScriptElement>> = {
  dialogue: 'parenthetical',
  parenthetical: 'dialogue',
  character: 'parenthetical',
}

/* ------------------------------------------------------------------ */
/* Reading lines as you type                                           */
/* ------------------------------------------------------------------ */

const HEADING = /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|EST\.)\s/i
const TRANSITION = /^[A-Z ]+TO:$|^(FADE OUT\.|FADE IN:|FADE TO BLACK\.|CUT TO BLACK\.)$/

/** A line that, as typed, is really another element ("INT. …" is a scene heading). */
export function detectElement(type: ScriptElement, text: string): ScriptElement | null {
  if (type !== 'action') return null
  if (HEADING.test(text)) return 'sceneHeading'
  if (TRANSITION.test(text.trim())) return 'transition'
  return null
}

/* ------------------------------------------------------------------ */
/* The script as lines                                                 */
/* ------------------------------------------------------------------ */

export interface ScriptLine {
  type: ScriptElement
  text: string
}

/** A script body as its lines (anything else counts as action). */
export function scriptLines(content: RichContent | null | undefined): ScriptLine[] {
  return (content?.content ?? []).map((n) => ({
    type: isScriptElement(n.type) ? n.type : 'action',
    text: toPlainText({ type: 'doc', content: [n] }).replace(/\n/g, ' '),
  }))
}

/** A speaker's name without extensions: "MAREN (V.O.)" → "MAREN". */
export function speakerName(text: string): string {
  return text
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

/** Lines a piece of text fills at a width (word-wrapped, like Courier on the page). */
export function wrapLines(text: string, width: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 1
  let lines = 1
  let used = 0
  for (const w of words) {
    let len = w.length
    while (len > width) {
      // A word longer than the line breaks across lines.
      if (used) lines++
      len -= width
      used = 0
      lines++
    }
    if (used === 0) used = len
    else if (used + 1 + len <= width) used += 1 + len
    else {
      lines++
      used = len
    }
  }
  return lines
}

/** Lines on a script page (US Letter, 1" top and bottom, 12-point Courier, after the page number). */
export const LINES_PER_PAGE = 55

/**
 * Where pages break: the index of the line each page after the first starts
 * on. Rules: a scene heading or a character cue is never left alone at the
 * foot of a page (it moves over with what follows); a speech moves to the
 * next page whole; blank lines before the first line of a page are dropped.
 */
export function paginate(lines: readonly ScriptLine[], perPage = LINES_PER_PAGE): number[] {
  const breaks: number[] = []
  let used = 0
  const height = (i: number) => wrapLines(lines[i]!.text, elementInfo(lines[i]!.type)!.width)
  const before = (i: number) => elementInfo(lines[i]!.type)!.before
  /** How many lines must come along with line i so it isn't stranded. */
  const needs = (i: number): number => {
    const t = lines[i]!.type
    let n = height(i)
    if (t === 'sceneHeading' || t === 'actHeading' || t === 'shot') {
      // Keep it with the first two lines of what follows.
      const next = lines[i + 1]
      if (next) n += before(i + 1) + Math.min(2, height(i + 1))
    } else if (t === 'character') {
      // The whole speech: parentheticals and dialogue.
      for (let j = i + 1; j < lines.length; j++) {
        const tj = lines[j]!.type
        if (tj !== 'dialogue' && tj !== 'parenthetical') break
        n += height(j)
      }
    }
    return n
  }
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i]!.type
    const gap = used === 0 ? 0 : before(i)
    // A speech too long for any page still has to start somewhere: let it run on.
    const want = Math.min(needs(i), perPage)
    if (used > 0 && used + gap + want > perPage) {
      breaks.push(i)
      used = 0
    }
    used += (used === 0 ? 0 : before(i)) + height(i)
    // Speech lines were counted with their character; don't break inside them here.
    if (t === 'character')
      for (let j = i + 1; j < lines.length; j++) {
        const tj = lines[j]!.type
        if (tj !== 'dialogue' && tj !== 'parenthetical') break
        used += height(j)
        i = j
      }
    while (used > perPage) used -= perPage // a run-on speech spills over
  }
  return breaks
}

export function pageCount(lines: readonly ScriptLine[]): number {
  return lines.length ? paginate(lines).length + 1 : 0
}

/**
 * Character cues that get (CONT'D): the same speaker again in the same scene
 * after only action in between.
 */
export function continuedCues(lines: readonly ScriptLine[]): Set<number> {
  const out = new Set<number>()
  let last: string | null = null
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!
    if (l.type === 'sceneHeading' || l.type === 'actHeading') last = null
    else if (l.type === 'character') {
      const name = speakerName(l.text)
      if (name && name === last && !/CONT'?D/i.test(l.text)) out.add(i)
      last = name || last
    }
  }
  return out
}

/** Scenes, numbered, for the navigator. */
export function scenesOf(lines: readonly ScriptLine[]) {
  const out: Array<{ index: number; number: number; heading: string }> = []
  lines.forEach((l, index) => {
    if (l.type === 'sceneHeading' && l.text.trim())
      out.push({ index, number: out.length + 1, heading: l.text.trim().toUpperCase() })
  })
  return out
}

/** Who speaks, and how many times, most first. */
export function speakersOf(lines: readonly ScriptLine[]) {
  const counts = new Map<string, number>()
  for (const l of lines)
    if (l.type === 'character') {
      const n = speakerName(l.text)
      if (n) counts.set(n, (counts.get(n) ?? 0) + 1)
    }
  return [...counts]
    .map(([name, speeches]) => ({ name, speeches }))
    .sort((a, b) => b.speeches - a.speeches || a.name.localeCompare(b.name))
}

/**
 * Split a scene heading: "INT. LIGHTHOUSE - NIGHT" → prefix, place, time. The
 * time is the last part, so "INT. CINDER LIGHT - LAMP ROOM - DAY" is set in
 * "CINDER LIGHT - LAMP ROOM".
 */
export function parseHeading(text: string) {
  const m = HEADING.exec(text.trim())
  const prefix = m ? m[1]!.toUpperCase() : ''
  const rest = text.trim().slice(m ? m[0].length : 0)
  const parts = rest.split(/\s[-–—]\s/)
  const time = parts.length > 1 ? parts.pop()! : ''
  return {
    prefix,
    place: parts.join(' - ').trim().toUpperCase(),
    time: time.trim().toUpperCase(),
  }
}

/** Places used in scene headings so far, most used first. */
export function placesOf(lines: readonly ScriptLine[]): string[] {
  const counts = new Map<string, number>()
  for (const l of lines)
    if (l.type === 'sceneHeading') {
      const p = parseHeading(l.text).place
      if (p) counts.set(p, (counts.get(p) ?? 0) + 1)
    }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([p]) => p)
}

export const TIMES_OF_DAY = [
  'DAY',
  'NIGHT',
  'MORNING',
  'AFTERNOON',
  'EVENING',
  'DAWN',
  'DUSK',
  'CONTINUOUS',
  'LATER',
  'MOMENTS LATER',
  'SAME',
]
/**
 * A line that reads like a transition ("CUT TO FLASHBACK.", "FADE OUT", "SMASH CUT TO:"),
 * even when it was marked as a scene heading.
 */
export function isTransitionText(text: string): boolean {
  const t = text.trim().toUpperCase()
  return (
    !HEADING.test(t) &&
    (/^(CUT|FADE|DISSOLVE|SMASH CUT|MATCH CUT|JUMP CUT|WIPE|IRIS)\b/.test(t) || /\bTO:$/.test(t))
  )
}

export const HEADING_PREFIXES = ['INT. ', 'EXT. ', 'INT./EXT. ', 'I/E. ']
export const TRANSITIONS = [
  'CUT TO:',
  'DISSOLVE TO:',
  'SMASH CUT TO:',
  'MATCH CUT TO:',
  'JUMP CUT TO:',
  'FADE TO:',
  'FADE OUT.',
  'FADE IN:',
  'FADE TO BLACK.',
  'INTERCUT WITH:',
  'BACK TO:',
]
export const EXTENSIONS = ['(V.O.)', '(O.S.)', '(O.C.)', "(CONT'D)"]

/**
 * Suggestions for what's being typed on a line: scene heading prefixes,
 * places and times; speakers (with any names you give it, e.g. your
 * Characters); transitions.
 */
export function suggest(
  type: ScriptElement,
  typed: string,
  lines: readonly ScriptLine[],
  extraNames: readonly string[] = [],
): string[] {
  const t = typed.toUpperCase()
  const starts = (list: readonly string[]) =>
    list.filter((s) => s.toUpperCase().startsWith(t) && s.toUpperCase() !== t)
  if (type === 'sceneHeading') {
    const m = HEADING.exec(t)
    if (!m) return starts(HEADING_PREFIXES)
    const rest = t.slice(m[0].length)
    const dash = rest.search(/\s[-–—]\s?/)
    if (dash < 0) {
      // Typing the place.
      return placesOf(lines)
        .filter((p) => p.startsWith(rest.trim()) && p !== rest.trim())
        .map((p) => `${m[0]}${p}`)
    }
    // Typing the time of day.
    const head = t.slice(0, m[0].length + dash)
    const time = rest.slice(dash).replace(/^\s[-–—]\s?/, '')
    return TIMES_OF_DAY.filter((x) => x.startsWith(time) && x !== time).map((x) => `${head} - ${x}`)
  }
  if (type === 'character') {
    // Extensions (V.O.), (O.S.)… only once you type "(".
    if (t.includes('('))
      return EXTENSIONS.map((x) => `${t.replace(/\s*\(.*$/, '').trim()} ${x}`).filter(
        (x) => x.startsWith(t) && x !== t,
      )
    const names = [
      ...new Set([
        ...speakersOf(lines).map((s) => s.name),
        ...extraNames.map((n) => n.toUpperCase()),
      ]),
    ]
    // A name typed in full needs no suggestion, so Enter goes straight on to dialogue.
    return t ? names.filter((n) => n.startsWith(t) && n !== t.trim()) : names.slice(0, 8)
  }
  if (type === 'transition') return starts(TRANSITIONS)
  return []
}

/* ------------------------------------------------------------------ */
/* Switching a document between prose and script                       */
/* ------------------------------------------------------------------ */

const plain = (n: RichContent) => toPlainText({ type: 'doc', content: [n] }).replace(/\n+/g, ' ')
const line = (type: string, text: string): RichContent =>
  text ? { type, content: [{ type: 'text', text }] } : { type }

/** Prose to script lines: headings become scene headings, everything else action. */
export function toScriptContent(content: RichContent | null): RichContent {
  const out = (content?.content ?? []).map((n) =>
    isScriptElement(n.type) ? n : line(n.type === 'heading' ? 'sceneHeading' : 'action', plain(n)),
  )
  return { type: 'doc', content: out.length ? out : [{ type: 'sceneHeading' }] }
}

/** Script lines to prose: scene and act headings become headings, the rest paragraphs. */
export function toProseContent(content: RichContent | null): RichContent {
  const out = (content?.content ?? []).map((n) => {
    if (!isScriptElement(n.type)) return n
    const text = plain(n)
    if (n.type === 'sceneHeading' || n.type === 'actHeading')
      return { ...line('heading', text.toUpperCase()), attrs: { level: 3 } }
    if (n.type === 'character') return line('paragraph', text.toUpperCase())
    return line('paragraph', text)
  })
  return { type: 'doc', content: out.length ? out : [{ type: 'paragraph' }] }
}
