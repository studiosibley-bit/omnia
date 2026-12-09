/**
 * Import a finished story (D102): split it into chapters and find the names
 * in it. Once the writer has marked the real characters and places, it makes
 * the story, a chapter in its plan for each chapter, a document holding each
 * chapter's words, and the characters and places. Everything else (scenes,
 * parts, who's in which chapter) is left for the writer to set up.
 *
 * No AI and nothing leaves the computer: chapters are found from headings and
 * "Chapter 3" lines, and names from words that keep turning up with capitals.
 * Guesses go to a checklist first.
 */
import { applyPatches, type SpaceDoc } from './doc'
import { storyWritingKind } from './manuscript'
import type { ID, PlanNode, ProjectKind, RichContent } from './model/types'
import * as ops from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { startPlan, updatePlan } from './plans'
import { toPlainText } from './richText'
import { createDocument } from './writing'

/* ---------- Splitting ---------- */

export interface SplitChapter {
  title: string
  /** The chapter's words, formatting, scene breaks and all. */
  content: RichContent
  text: string
  words: number
}
export interface SplitStory {
  chapters: SplitChapter[]
  /** Chapter headings were found (otherwise each file is one chapter). */
  found: boolean
  words: number
  /** Things worth telling the writer ("Left out the title page (6 words)"). */
  notes: string[]
}

const PART_RE = /^(part|book|volume)\s+([\w-]+)\b/i
const CHAPTER_RE =
  /^(chapter|ch\.)\s+[\w-]+|^(prologue|epilogue|interlude|afterword|foreword|preface|introduction)\b/i
const NUMBER_RE =
  /^(\d{1,3}|[ivxlc]{1,7}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|thirty)\.?$/i

/** A short line that's all bold and doesn't read like a sentence: a chapter title in some files. */
function boldTitle(b: RichContent, text: string): boolean {
  if (b.type !== 'paragraph' || !text || wordsIn(text) > 8 || /[.,;:!?…"”]$/.test(text))
    return false
  const runs = (b.content ?? []).filter((x) => x.type === 'text' && x.text?.trim())
  return runs.length > 0 && runs.every((x) => x.marks?.some((m) => m.type === 'bold'))
}

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length

type Block =
  | { at: 'part'; title: string }
  | { at: 'chapter'; title: string }
  /** A smaller heading: a chapter's subtitle if it comes straight after, else part of the text. */
  | { at: 'sub'; title: string; node: RichContent }
  | { at: 'text'; node: RichContent }
  /** A heading above the chapters: the book's title before them, a part after. */
  | { at: 'title'; title: string; node: RichContent }

function classify(blocks: RichContent[]): Block[] {
  const text = (b: RichContent) => toPlainText(b).replace(/\s+/g, ' ').trim()
  // Headings that say "Chapter 3" set the chapter level; with none, it's the top level
  // that isn't a part. Higher ones are the book's title or parts.
  const headings = blocks.filter((b) => b.type === 'heading' && text(b) && !PART_RE.test(text(b)))
  const level = (b: RichContent) => Number(b.attrs?.level ?? 1)
  const named = headings.filter((b) => CHAPTER_RE.test(text(b)) || NUMBER_RE.test(text(b)))
  const levels = (named.length ? named : headings).map(level)
  const chapterLevel = levels.length ? Math.min(...levels) : 0
  const out = blocks.map((b): Block => {
    const t = text(b)
    if (b.type === 'heading' && t) {
      if (PART_RE.test(t)) return { at: 'part', title: t }
      const l = level(b)
      if (l < chapterLevel) return { at: 'title', title: t, node: b }
      return l === chapterLevel ? { at: 'chapter', title: t } : { at: 'sub', title: t, node: b }
    }
    if (b.type === 'paragraph' && t && t.length <= 60) {
      if (PART_RE.test(t) && wordsIn(t) <= 6) return { at: 'part', title: t }
      if ((CHAPTER_RE.test(t) && wordsIn(t) <= 10) || NUMBER_RE.test(t))
        return { at: 'chapter', title: t }
    }
    return { at: 'text', node: b }
  })
  // No chapters found: short all-bold lines are taken as chapter titles, if there are a few.
  if (!out.some((b) => b.at === 'chapter')) {
    const bold = blocks.map((b) => boldTitle(b, text(b)))
    if (bold.filter(Boolean).length >= 2)
      return out.map((b, i) => (bold[i] ? { at: 'chapter', title: text(blocks[i]!) } : b))
  }
  return out
}

/**
 * Split one or more files into chapters. Files are read in order; a file with
 * no chapter headings becomes one chapter, named after it.
 */
export function splitStory(
  files: ReadonlyArray<{ name: string; content: RichContent }>,
): SplitStory {
  const notes: string[] = []
  const parts: string[] = []
  const drafts: Array<{ title: string; marked: boolean; blocks: RichContent[] }> = []
  const last = () => drafts[drafts.length - 1]
  const open = (title: string, marked: boolean) => drafts.push({ title, marked, blocks: [] })

  for (const file of files) {
    const blocks = classify(file.content.content ?? [])
    const hasChapters = blocks.some((b) => b.at === 'chapter')
    // Anything before the first chapter: a short title page is left out.
    let lead: RichContent[] = []
    let started = !hasChapters
    if (!hasChapters) open(baseName(file.name), false)
    for (const b of blocks) {
      if (!started && b.at !== 'chapter' && b.at !== 'part') {
        lead.push(b.node)
        continue
      }
      if (!started) {
        started = true
        const leadWords = lead.reduce((n, x) => n + wordsIn(toPlainText(x)), 0)
        if (leadWords >= 40) drafts.push({ title: 'Opening', marked: true, blocks: lead })
        else if (leadWords > 0)
          notes.push(`Left out the ${leadWords}-word title page of “${baseName(file.name)}”.`)
        lead = []
      }
      const c = last()
      const fresh = !!c?.marked && c.blocks.length === 0
      switch (b.at) {
        case 'title':
        case 'part':
          parts.push(b.title)
          break
        case 'chapter':
          // "Chapter One" then "The Storm" on the next line: one title.
          if (fresh) c.title = `${c.title}: ${b.title}`
          else open(b.title, true)
          break
        case 'sub':
          if (fresh) {
            c.title = `${c.title}: ${b.title}`
            break
          }
          if (!c) open('Opening', true)
          last()!.blocks.push(b.node)
          break
        case 'text':
          if (!c) open('Opening', true)
          last()!.blocks.push(b.node)
      }
    }
  }
  if (parts.length)
    notes.push(
      `Left out ${parts.length === 1 ? 'the part heading' : `${parts.length} part headings`} (${parts.join(', ')}) — add parts yourself if you want them.`,
    )

  let words = 0
  const chapters = drafts.flatMap((d): SplitChapter[] => {
    const text = d.blocks
      .map((x) => toPlainText(x))
      .join('\n')
      .trim()
    if (!text) return []
    const w = wordsIn(text)
    words += w
    return [{ title: d.title, content: { type: 'doc', content: d.blocks }, text, words: w }]
  })
  return { chapters, found: drafts.some((d) => d.marked), words, notes }
}

export function baseName(file: string): string {
  return (
    file
      .replace(/^.*[\\/]/, '')
      .replace(/\.[^.]+$/, '')
      .trim() || 'Untitled'
  )
}

/* ---------- Finding names ---------- */

export type NameKind = 'character' | 'place' | 'skip'

export interface FoundName {
  /** The name as it'll be saved (the writer can change it). */
  name: string
  /** Shorter ways it's written ("Selwyn", "Crane"), found in the same story. */
  also: string[]
  count: number
  kind: NameKind
  /** Mentions in each chapter, by chapter number (reading order). */
  chapters: Record<number, number>
  /** Already in this world: link to it instead of making a new one. */
  existingId?: ID
}

const STOP = new Set(
  `a an the and but or so yet for nor if then than when while where what who whom whose which why how
  i i'm i'd i'll i've me my mine myself you you're you'd you'll your yours he he's he'd he'll him his
  she she's she'd she'll her hers it it's its we we're we'd we'll us our they they're they'd they'll
  them their this that these those there here there's here's not no yes yeah oh ah ok okay well hey hi
  hello please thanks thank sorry maybe perhaps still just even only also too very all some any each
  every both either neither one two three four five six seven eight nine ten first last next now
  later soon after before once again after then because though although unless until since as at
  by from in into of on onto out over to up with without about above across against along among
  around behind below beneath beside between beyond down during inside near off outside past through
  toward towards under upon within do does did don't doesn't didn't can can't could couldn't will
  won't would wouldn't shall should shouldn't may might must is are was were be been being am have
  has had let let's go come look see say said tell told get got make made take took give gave
  monday tuesday wednesday thursday friday saturday sunday january february march april june july
  august september october november december christmas god lord heaven hell mum mom dad mother
  father sir madam miss mister mr mrs ms dr st chapter part book prologue epilogue nothing
  something everything anything nobody somebody everybody anybody someone everyone anyone none
  good great right wait stop listen look come go what's that's who's where's how's
  isn't aren't wasn't weren't hasn't haven't hadn't never always sometimes suddenly finally
  really sure fine anyway instead besides meanwhile somehow perhaps whatever whoever
  english french german spanish italian american british irish scottish welsh chinese japanese
  russian african european asian christian catholic jewish muslim internet tv`.split(/\s+/),
)
const HONORIFICS = new Set(
  'mr mrs ms miss dr aunt uncle lord lady sir captain professor king queen prince princess sister brother father mother madam master dame'.split(
    ' ',
  ),
)
const SPEECH = new Set(
  'said says asked asks replied replies whispered shouted called cried answered muttered murmured yelled snapped added told laughed sighed admitted insisted began continued agreed'.split(
    ' ',
  ),
)
/** Things people do: "Mara nodded" reads as a person. */
const PERSON_VERBS = new Set(
  'nodded smiled grinned frowned shrugged laughed sighed looked turned walked ran stood sat knew thought felt wanted watched waited came went took saw heard grabbed pulled pushed opened closed stared glanced swallowed blinked wondered realised realized decided tried hugged kissed cried screamed leaned'.split(
    ' ',
  ),
)
const PLACE_PREP = new Set(
  'in at to from into toward towards near across through inside outside around past beyond reached left visited entered'.split(
    ' ',
  ),
)
const PLACE_WORDS = new Set(
  `street road lane avenue hall house castle tower bay river lake mountain mountains forest wood
  woods city town village island isle harbour harbor port bridge inn tavern school church park
  square market station valley hill hills sea ocean kingdom abbey manor keep fort gate coast marsh
  light lighthouse shore cliffs cliff falls point cove creek farm mill palace temple academy
  university college library museum hospital cathedral chapel garden gardens county shire
  province empire republic realm desert plains moor heath fen glen dale`.split(/\s+/),
)

interface Tally {
  name: string
  count: number
  mid: number
  speech: number
  owns: number
  honorific: boolean
  prep: number
  placeWord: boolean
  /** Times it follows "the" ("the Council"): people aren't "the Mara". */
  the: number
  acts: number
  scenes: Record<number, number>
}

const WORD = /[\p{L}][\p{L}'’-]*/gu
/** An ordinary word, however it's written ("And", "AND", "I'll", "Don't"). */
const isStop = (w: string) => {
  const l = w.toLowerCase().replace(/[’‘]/g, "'")
  return STOP.has(l) || STOP.has(l.replace(/'s$/, '')) || /^i'/.test(l)
}
// Shouted words and abbreviations ("NO", "TV", "FBI") aren't names.
const isCap = (w: string) => /^\p{Lu}/u.test(w) && !(w.length > 1 && w === w.toUpperCase())

/** Names that keep turning up, each with a guess at what it is. */
export function findNames(
  rawTexts: readonly string[],
  known: ReadonlyArray<{ id: ID; title: string; kind: NameKind }> = [],
): FoundName[] {
  const tallies = new Map<string, Tally>()
  // Words also written in lower case ("old", "later") are ordinary words when they start a sentence.
  // Curly apostrophes read as straight ones, so "I’d" is caught like "I'd".
  const sceneTexts = rawTexts.map((t) => t.replace(/[’‘]/g, "'"))
  const lower = new Set<string>()
  for (const text of sceneTexts)
    for (const m of text.matchAll(WORD)) if (!isCap(m[0])) lower.add(m[0].toLowerCase())

  sceneTexts.forEach((sceneText, sceneIndex) => {
    // Sentences — but "Mr. Fenn" isn't the end of one.
    const sentences = sceneText
      .replace(/\b(Mr|Mrs|Ms|Dr|St|Mt|Capt|Prof)\./g, '$1')
      .split(/(?<=[.!?…]["”’)]*)\s+|\n+/)
    for (const sentence of sentences) {
      const tokens = [...sentence.matchAll(WORD)].map((m) => ({
        word: m[0],
        start: m.index!,
        end: m.index! + m[0].length,
      }))
      let i = 0
      while (i < tokens.length) {
        if (!isCap(tokens[i]!.word)) {
          i++
          continue
        }
        // A run of capitalised words ("Port Ember", "Bay of Biscay").
        let j = i
        while (j + 1 < tokens.length) {
          const gap = sentence.slice(tokens[j]!.end, tokens[j + 1]!.start)
          if (gap !== ' ') break
          if (isCap(tokens[j + 1]!.word)) j++
          else if (
            tokens[j + 1]!.word === 'of' &&
            j + 2 < tokens.length &&
            isCap(tokens[j + 2]!.word) &&
            sentence.slice(tokens[j + 1]!.end, tokens[j + 2]!.start) === ' '
          )
            j += 2
          else break
        }
        let words = tokens.slice(i, j + 1).map((t) => t.word)
        const atStart = i === 0 || /^["“'‘(—–-]*$/.test(sentence.slice(0, tokens[i]!.start).trim())
        // An ordinary word that starts the sentence ("When Mara…") isn't part of the name.
        while (
          words.length &&
          (isStop(words[0]!) || (atStart && words.length > 1 && lower.has(words[0]!.toLowerCase())))
        ) {
          if (HONORIFICS.has(words[0]!.toLowerCase()) && words.length > 1) break
          words = words.slice(1)
        }
        // …nor one that ends it ("Mara And").
        while (
          words.length &&
          (words[words.length - 1] === 'of' || isStop(words[words.length - 1]!))
        )
          words = words.slice(0, -1)
        const before = tokens[i - 1]?.word.toLowerCase()
        const before2 = tokens[i - 2]?.word.toLowerCase()
        const after = tokens[j + 1]?.word.toLowerCase()
        i = j + 1
        if (!words.length) continue
        let owns = false
        const last = words[words.length - 1]!
        if (/['’]s$/.test(last)) {
          owns = true
          words[words.length - 1] = last.slice(0, -2)
        }
        const name = words.join(' ')
        if (words.some((w) => /^I'/.test(w))) continue
        if (words.length === 1 && (isStop(name) || name.length < 2)) continue
        if (words.length === 1 && HONORIFICS.has(name.toLowerCase())) continue
        const key = name.toLowerCase()
        const t =
          tallies.get(key) ??
          ({
            name,
            count: 0,
            mid: 0,
            speech: 0,
            owns: 0,
            honorific: false,
            prep: 0,
            placeWord: false,
            the: 0,
            acts: 0,
            scenes: {},
          } satisfies Tally)
        t.count++
        if (!atStart) t.mid++
        if ((after && SPEECH.has(after)) || (before && SPEECH.has(before))) t.speech++
        if (owns) t.owns++
        if (before === 'the') t.the++
        if (after && PERSON_VERBS.has(after)) t.acts++
        if (HONORIFICS.has(words[0]!.toLowerCase())) t.honorific = true
        if (
          (before && PLACE_PREP.has(before)) ||
          (before === 'the' && before2 && PLACE_PREP.has(before2))
        )
          t.prep++
        if (words.some((w) => PLACE_WORDS.has(w.toLowerCase()))) t.placeWord = true
        t.scenes[sceneIndex] = (t.scenes[sceneIndex] ?? 0) + 1
        tallies.set(key, t)
      }
    }
  })

  // A word seen only at the start of sentences, never spoken to or about, is probably just a word.
  for (const [key, t] of tallies)
    if (!t.mid && !t.speech && !t.owns && !key.includes(' ') && (lower.has(key) || t.count < 3))
      tallies.delete(key)

  // "Selwyn" and "Crane" belong to "Selwyn Crane" — if that's the only name they're part of.
  const multi = [...tallies.values()].filter((t) => t.name.includes(' '))
  const also = new Map<string, string[]>()
  for (const [key, t] of [...tallies]) {
    if (key.includes(' ')) continue
    const owners = multi.filter((m) =>
      m.name
        .toLowerCase()
        .split(' ')
        .filter((w) => !HONORIFICS.has(w))
        .includes(key),
    )
    if (owners.length !== 1) continue
    const owner = owners[0]!
    owner.count += t.count
    owner.mid += t.mid
    owner.speech += t.speech
    owner.owns += t.owns
    owner.prep += t.prep
    owner.the += t.the
    owner.acts += t.acts
    for (const [s, n] of Object.entries(t.scenes))
      owner.scenes[Number(s)] = (owner.scenes[Number(s)] ?? 0) + n
    also.set(owner.name.toLowerCase(), [...(also.get(owner.name.toLowerCase()) ?? []), t.name])
    tallies.delete(key)
  }

  const byTitle = new Map(known.map((k) => [k.title.toLowerCase(), k]))
  return [...tallies.values()]
    .filter((t) => t.count >= 2)
    .map((t): FoundName => {
      const person = t.speech * 3 + t.owns + t.acts + (t.honorific ? 5 : 0)
      const place = t.prep + (t.placeWord ? 5 : 0)
      const names = [t.name, ...(also.get(t.name.toLowerCase()) ?? [])]
      const existing = names.map((n) => byTitle.get(n.toLowerCase())).find(Boolean)
      const kind: NameKind = existing
        ? existing.kind
        : place > person
          ? 'place'
          : // "The Council", "the Order": a thing or a group, not a person.
            t.the * 2 > t.count && person < 3
            ? 'skip'
            : person > 0 || t.count >= 5
              ? 'character'
              : 'skip'
      return {
        name: existing?.title ?? t.name,
        also: names.filter((n) => n !== (existing?.title ?? t.name)),
        count: t.count,
        kind,
        chapters: t.scenes,
        ...(existing ? { existingId: existing.id } : {}),
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 80)
}

/* ---------- Making it ---------- */

export interface StoryImport {
  title: string
  kind: Extract<ProjectKind, 'novel' | 'short-story'>
  story: SplitStory
  names: readonly FoundName[]
}

export interface ImportedStory {
  projectId: ID
  patches: Patch[]
  made: { characters: number; places: number; chapters: number }
}

/** Make the story, a chapter (and its document) for each chapter, and the marked characters and places. */
export function createImportedStory(
  doc0: SpaceDoc,
  input: StoryImport,
  ctx: OpContext,
): ImportedStory {
  let doc = doc0
  const all: Patch[] = []
  const apply = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    all.push(...patches)
  }

  const project = ops.createProject(doc, { title: input.title, kind: input.kind }, ctx)
  apply(project.patches)
  const projectId = project.project.id

  const made = addNames(doc, input.names, apply, ctx).made
  // The plan: one line per chapter, each with its document.
  const nodes: PlanNode[] = input.story.chapters.map((c) => ({
    id: ctx.newId(),
    kind: 'chapter',
    text: c.title,
    children: [],
  }))
  const started = startPlan(doc, projectId, 'blank', ctx)
  apply(started.patches)
  apply(updatePlan(doc, started.plan.id, { outline: { nodes } }, ctx))
  input.story.chapters.forEach((c, i) => {
    apply(
      createDocument(
        doc,
        {
          title: c.title,
          kind: storyWritingKind(input.kind),
          projectId,
          planNodeId: nodes[i]!.id,
          content: c.content,
        },
        ctx,
      ).patches,
    )
  })

  return {
    projectId,
    patches: all,
    made: { characters: made.character, places: made.place, chapters: nodes.length },
  }
}

/**
 * Make the marked characters and places, unless they're already in the world.
 * Returns how many were made, and the entry each name now stands for.
 */
export function addNames(
  doc0: SpaceDoc,
  names: readonly FoundName[],
  apply: (patches: Patch[]) => void,
  ctx: OpContext,
): { made: Record<'character' | 'place', number>; ids: Map<FoundName, ID> } {
  let doc = doc0
  const made = { character: 0, place: 0 }
  const ids = new Map<FoundName, ID>()
  const put = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    apply(patches)
  }
  for (const n of names) {
    if (n.kind === 'skip' || !n.name.trim()) continue
    if (n.existingId && doc.entities[n.existingId] && !doc.entities[n.existingId]!.deletedAt) {
      ids.set(n, n.existingId)
      continue
    }
    const key = n.kind === 'place' ? 'location' : 'character'
    const type = Object.values(doc.entityTypes).find((x) => x.presetKey === key && !x.deletedAt)
    if (!type)
      throw new ops.OpError(`This space has no ${n.kind === 'place' ? 'Locations' : 'Characters'}`)
    const r = ops.createEntity(doc, { typeId: type.id, title: n.name.trim() }, ctx)
    put(r.patches)
    // The short forms it was found by ("Mara" for Mara Quill) become its other names (D104).
    const also = n.also.filter((a) => a.trim() && a.trim() !== n.name.trim())
    if (also.length) put(ops.updateEntity(doc, r.entity.id, { aliases: also }, ctx))
    ids.set(n, r.entity.id)
    made[n.kind]++
  }
  return { made, ids }
}

/** Characters and places already in the world, for matching names. */
export function knownNames(doc: SpaceDoc): Array<{ id: ID; title: string; kind: NameKind }> {
  return Object.values(doc.entities)
    .filter((e) => !e.deletedAt)
    .flatMap((e) => {
      const key = doc.entityTypes[e.typeId]?.presetKey
      const kind = key === 'character' ? 'character' : key === 'location' ? 'place' : null
      return kind ? [{ id: e.id, title: e.title, kind: kind as NameKind }] : []
    })
}
