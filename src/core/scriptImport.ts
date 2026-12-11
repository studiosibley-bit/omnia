/**
 * Import a screenplay as a story (D123). The script keeps its format: a scene
 * in the plan for every scene heading, each holding its own part of the script.
 * Characters are everyone with a line, and places come from the scene
 * headings, so they're found exactly, not guessed. Once the writer has checked
 * them, each scene's cast and place are filled in from what it says.
 */
import { looksLocked } from './fdx'
import { breakdown, breakdownWorld } from './breakdown'
import { applyPatches, type SpaceDoc } from './doc'
import type { ID, PlanNode, ProjectKind, RichContent, TitlePage } from './model/types'
import * as ops from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { startPlan, updatePlan } from './plans'
import { toPlainText } from './richText'
import { isTransitionText, pageCount, parseHeading, scriptLines, speakerName } from './screenplay'
import { addNames, type FoundName, type NameKind } from './storyImport'
import { createDocument, setPageSetup } from './writing'

export interface ScriptScene {
  /** The scene heading ("EXT. EAST OF EDEN - DAWN"). */
  title: string
  content: RichContent
}

export interface SplitScript {
  scenes: ScriptScene[]
  titlePage: TitlePage
  pages: number
  words: number
}

const isScriptDoc = (c: RichContent) => (c.content ?? []).some((n) => n.type === 'sceneHeading')

/**
 * A screenplay's scenes, one per scene heading; null when the files aren't a
 * script. Anything before the first heading ("FADE IN:") opens the first scene.
 */
export function splitScript(
  files: ReadonlyArray<{ content: RichContent; titlePage?: TitlePage }>,
): SplitScript | null {
  if (!files.length || !files.every((f) => isScriptDoc(f.content))) return null
  const scenes: ScriptScene[] = []
  let before: RichContent[] = []
  const titlePage: TitlePage = {}
  for (const f of files) {
    for (const [k, v] of Object.entries(f.titlePage ?? {}))
      if (v && !titlePage[k as keyof TitlePage]) titlePage[k as keyof TitlePage] = v
    for (const raw of f.content.content ?? []) {
      // A "scene heading" that reads like a transition ("CUT TO BLACK") is one.
      const node =
        raw.type === 'sceneHeading' && isTransitionText(toPlainText(raw))
          ? { ...raw, type: 'transition' }
          : raw
      if (node.type === 'sceneHeading' && toPlainText(node).trim()) {
        scenes.push({
          title: toPlainText(node).trim().toUpperCase(),
          content: { type: 'doc', content: [...before, node] },
        })
        before = []
      } else if (scenes.length) scenes.at(-1)!.content.content!.push(node)
      else if (node.type !== 'pageBreak') before.push(node)
    }
  }
  const all = { type: 'doc', content: files.flatMap((f) => f.content.content ?? []) }
  return {
    scenes,
    titlePage,
    pages: pageCount(scriptLines(all)),
    words: toPlainText(all).split(/\s+/).filter(Boolean).length,
  }
}

/** Cues that aren't anyone in particular: skipped unless the writer says otherwise. */
const NOBODY =
  /^(VOICE|VOICES|ALL|BOTH|EVERYONE|CROWD|MAN|WOMAN|BOY|GIRL|CHILD|KID|GUARD|SOLDIER|NARRATOR|ANNOUNCER|RADIO|TV|PHONE|SOMEONE|OTHERS?|GROUP|MEN|WOMEN|PEOPLE)\b(\s*#?\d+)?$/

/** "MARA CALLOWAY" → "Mara Calloway", "EAST OF EDEN" → "East of Eden" (the writer can fix it). */
const SMALL = new Set([
  'of',
  'the',
  'and',
  'in',
  'on',
  'at',
  'to',
  'by',
  'a',
  'an',
  'for',
  'de',
  'la',
  'le',
  'du',
])
const titleCase = (s: string) =>
  s
    .toLowerCase()
    // A capital after a space, hyphen or full stop, and after O' or D' ("O'Neil"), not in "Cain's".
    .replace(/(^|[\s\-.]|\b[od]['’])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/(?<=\s)(\p{L}+)/gu, (w: string) => (SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w))

/**
 * Characters (everyone with a line) and places (from scene headings), most
 * often first, matched to the world where they're already in it.
 */
export function scriptNames(
  split: SplitScript,
  known: ReadonlyArray<{ id: ID; title: string; kind: NameKind }> = [],
): FoundName[] {
  const people = new Map<string, FoundName>()
  const places = new Map<string, FoundName>()
  const match = (name: string, kind: NameKind) => {
    const n = name.toLowerCase()
    return (
      known.find((k) => k.kind === kind && k.title.toLowerCase() === n) ??
      // "CAIN" is Cain of Eden, if only one character starts that way.
      (kind === 'character'
        ? (() => {
            const firsts = known.filter(
              (k) => k.kind === kind && k.title.toLowerCase().split(/\s+/)[0] === n,
            )
            return firsts.length === 1 ? firsts[0] : undefined
          })()
        : undefined)
    )
  }
  const count = (map: Map<string, FoundName>, key: string, kind: NameKind, scene: number) => {
    let f = map.get(key)
    if (!f) {
      const existing = match(key, kind)
      f = {
        name: existing?.title ?? titleCase(key),
        also: [],
        count: 0,
        kind: kind === 'character' && NOBODY.test(key) ? 'skip' : kind,
        chapters: {},
        ...(existing ? { existingId: existing.id } : {}),
      }
      map.set(key, f)
    }
    f.count++
    f.chapters[scene] = (f.chapters[scene] ?? 0) + 1
  }
  split.scenes.forEach((s, i) => {
    const place = parseHeading(s.title)
      .place.split(/\s+[-–—]\s+/)[0]!
      .trim()
    if (place) count(places, place, 'place', i + 1)
    for (const node of s.content.content ?? [])
      if (node.type === 'character') {
        const who = speakerName(toPlainText(node))
        if (who) count(people, who, 'character', i + 1)
      }
  })
  const byCount = (a: FoundName, b: FoundName) => b.count - a.count || a.name.localeCompare(b.name)
  return [...[...people.values()].sort(byCount), ...[...places.values()].sort(byCount)]
}

export interface ScriptImport {
  title: string
  kind: Extract<ProjectKind, 'film' | 'series'>
  script: SplitScript
  names: readonly FoundName[]
}

export interface ImportedScript {
  projectId: ID
  patches: Patch[]
  made: { characters: number; places: number; scenes: number }
}

/** Make the story: a scene (and its script) per scene heading, the marked names, and each scene's cast and place. */
export function createImportedScript(
  doc0: SpaceDoc,
  input: ScriptImport,
  ctx: OpContext,
): ImportedScript {
  let doc = doc0
  const all: Patch[] = []
  const apply = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    all.push(...patches)
  }

  const project = ops.createProject(doc, { title: input.title, kind: input.kind }, ctx)
  apply(project.patches)
  const projectId = project.project.id
  const { made } = addNames(doc, input.names, apply, ctx)

  // Who's in each scene and where, read the way the breakdown reads it (D121).
  const world = breakdownWorld(doc)
  const nodes: PlanNode[] = input.script.scenes.map((s) => {
    const b = breakdown([{ lines: scriptLines(s.content) }], world).scenes[0]
    const cast = [...(b?.speaking ?? []), ...(b?.silent ?? [])].flatMap((p) =>
      p.entityId ? [p.entityId] : [],
    )
    return {
      id: ctx.newId(),
      kind: 'scene',
      text: s.title,
      children: [],
      ...(cast.length ? { cast } : {}),
      ...(b?.placeId ? { placeId: b.placeId } : {}),
    }
  })
  const started = startPlan(doc, projectId, 'blank', ctx)
  apply(started.patches)
  apply(updatePlan(doc, started.plan.id, { outline: { nodes } }, ctx))
  let first: ID | null = null
  input.script.scenes.forEach((s, i) => {
    const r = createDocument(
      doc,
      {
        title: s.title,
        kind: input.kind === 'series' ? 'tv' : 'screenplay',
        projectId,
        planNodeId: nodes[i]!.id,
        content: s.content,
      },
      ctx,
    )
    apply(r.patches)
    first ??= r.document.id
  })
  // The title page and scene numbers belong to the whole story.
  if (first)
    apply(
      setPageSetup(
        doc,
        first,
        {
          sceneNumbers: true,
          // A production script's numbers (12A…) come in locked, as they were (D126).
          ...(looksLocked({
            type: 'doc',
            content: input.script.scenes.flatMap((s) => s.content.content ?? []),
          })
            ? { numbersLocked: true }
            : {}),
          ...(Object.keys(input.script.titlePage).length
            ? { titlePage: { ...input.script.titlePage, title: input.title } }
            : {}),
        },
        ctx,
      ),
    )

  return {
    projectId,
    patches: all,
    made: { characters: made.character, places: made.place, scenes: nodes.length },
  }
}
