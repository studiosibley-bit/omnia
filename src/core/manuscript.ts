/**
 * The manuscript (D55 → D69): every scene's writing, read in order as one book.
 *
 * Since the Writing Studio (D69), a scene's words live in its own document
 * (`WritingDoc.planNodeId` = the scene), edited in the Writing Studio, with
 * version history there. The outline stays the one story structure: the
 * document is the scene's writing, never a second copy of the scene.
 * - Word counts for each scene, each part and the whole, with optional goals.
 * - Export as Markdown, plain text or a web page (opens in Word and Pages).
 * - `liftDrafts` moves drafts written before D69 (plain text kept on the
 *   scene, with versions) into documents — on upgrade, import and samples.
 */
import { frontMatter, lookSettings, numberWord } from './bookExport'
import type { SpaceDoc } from './doc'
import { applyPatches, isLive } from './doc'
import { readText } from './mentions'
import { commonSetup } from './writing'
import type {
  BookExport,
  DocRevision,
  ID,
  PlanNode,
  Project,
  ProjectKind,
  RichContent,
  StoryPlan,
  WritingDoc,
  WritingSettings,
  WritingKind,
} from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import {
  currentPlan,
  findInPlan,
  scenesInOrder,
  normalizeOutline,
  setPlanNodeFields,
  startPlan,
  updatePlan,
  type SceneRef,
} from './plans'
import { countWords, fromProse, toHtml, toMarkdown, toPlainText } from './richText'

/** Each scene's writing: scene id → its (live) document. */
export type SceneDocs = ReadonlyMap<ID, WritingDoc>

export function sceneDocuments(doc: Pick<SpaceDoc, 'documents'>): Map<ID, WritingDoc> {
  const out = new Map<ID, WritingDoc>()
  for (const d of Object.values(doc.documents ?? {}))
    if (d.planNodeId && isLive(d) && d.role === 'document' && !d.template) {
      const had = out.get(d.planNodeId)
      // If there were ever two, the one written to most recently wins.
      if (!had || had.updatedAt < d.updatedAt) out.set(d.planNodeId, d)
    }
  return out
}

/** What kind of writing a story's scenes are. */
export function storyWritingKind(kind: ProjectKind | undefined): WritingKind {
  if (kind === 'screenplay' || kind === 'film') return 'screenplay'
  if (kind === 'series') return 'tv'
  if (kind === 'short-story') return 'short-story'
  return 'novel'
}

/**
 * The document for a scene (or chapter, or any part), made when it's first
 * opened. It belongs to the story, and its title is the scene's.
 */
export function ensureSceneDocument(
  doc: SpaceDoc,
  storyId: ID,
  nodeId: ID,
  ctx: OpContext,
): { document: WritingDoc; patches: Patch[] } {
  const existing = sceneDocuments(doc).get(nodeId)
  if (existing) return { document: existing, patches: [] }
  const story = doc.projects[storyId]
  if (!story) throw new OpError('Story not found')
  const plan = currentPlan(doc, storyId)
  const node = plan ? findInPlan(plan, nodeId) : undefined
  if (!node) throw new OpError('That part of the story couldn’t be found')
  const at = ctx.now()
  const document: WritingDoc = {
    id: ctx.newId(),
    spaceId: doc.space.id,
    projectId: storyId,
    parentId: null,
    order: 0,
    role: 'document',
    title: readText(node.text),
    kind: storyWritingKind(story.kind),
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    words: 0,
    planNodeId: nodeId,
    createdAt: at,
    updatedAt: at,
    openedAt: at,
  }
  return {
    document,
    patches: [{ table: 'documents', id: document.id, before: null, after: document }],
  }
}

/**
 * Start writing straight away (D106, review P1-5): no structure to choose
 * first. Adds the next chapter with one scene in it (or just a scene, for a
 * short story or script) at the end of the story, and makes the scene's
 * document. A story with no plan yet gets a blank one. Also used for "New
 * chapter" while writing.
 */
export function startWriting(
  doc0: SpaceDoc,
  storyId: ID,
  ctx: OpContext,
  opts: { chapter?: boolean } = {},
): { document: WritingDoc; sceneId: ID; patches: Patch[] } {
  let doc = doc0
  const patches: Patch[] = []
  const apply = (p: Patch[]) => {
    doc = applyPatches(doc, p)
    patches.push(...p)
  }
  const story = doc.projects[storyId]
  if (!story) throw new OpError('Story not found')
  if (!currentPlan(doc, storyId)) apply(startPlan(doc, storyId, 'blank', ctx).patches)
  const plan = currentPlan(doc, storyId)!
  const kind = storyWritingKind(story.kind)
  const chapters = kind === 'novel' && opts.chapter !== false
  const count = (k: string) => {
    let n = 0
    const walk = (list: PlanNode[]) =>
      list.forEach((x) => {
        if (x.kind === k) n++
        walk(x.children)
      })
    walk(plan.outline.nodes)
    return n
  }
  const scene: PlanNode = {
    id: ctx.newId(),
    kind: 'scene',
    text: `Scene ${count('scene') + 1}`,
    status: 'idea',
    children: [],
  }
  const node: PlanNode = chapters
    ? {
        id: ctx.newId(),
        kind: 'chapter',
        text: `Chapter ${count('chapter') + 1}`,
        children: [scene],
      }
    : scene
  apply(
    updatePlan(
      doc,
      plan.id,
      { outline: normalizeOutline({ nodes: [...plan.outline.nodes, node] }) },
      ctx,
    ),
  )
  const made = ensureSceneDocument(doc, storyId, scene.id, ctx)
  apply(made.patches)
  return { document: made.document, sceneId: scene.id, patches }
}

/** The scene (or part) a document is the writing of, in its story's current plan. */
export function sceneOf(doc: SpaceDoc, d: Pick<WritingDoc, 'projectId' | 'planNodeId'>) {
  if (!d.planNodeId || !d.projectId) return undefined
  const plan = currentPlan(doc, d.projectId)
  const node = plan ? findInPlan(plan, d.planNodeId) : undefined
  return plan && node ? { plan, node } : undefined
}

/** A document's title: a scene's writing is called what the scene is called. */
export function titleOf(doc: SpaceDoc, d: WritingDoc): string {
  const s = sceneOf(doc, d)
  return s ? readText(s.node.text) : d.title
}

/** Rename a scene's writing: it's the scene that's renamed (and the document follows). */
export function renameSceneDocument(
  doc: SpaceDoc,
  documentId: ID,
  title: string,
  ctx: OpContext,
): Patch[] {
  const d = doc.documents[documentId]
  const s = d && sceneOf(doc, d)
  if (!d || !s) return []
  const text = title.replace(/[\r\n]+/g, ' ')
  return [
    ...updatePlan(doc, s.plan.id, setPlanNodeFields(s.plan, s.node.id, { text }), ctx),
    { table: 'documents', id: d.id, before: d, after: { ...d, title: text, updatedAt: ctx.now() } },
  ]
}

/** Once a scene has words, an idea becomes "drafted" (as it did before the Writing Studio). */
export function markSceneDrafted(
  doc: SpaceDoc,
  documentId: ID,
  words: number,
  ctx: OpContext,
): Patch[] {
  const d = doc.documents[documentId]
  const s = d && sceneOf(doc, d)
  if (!s || words === 0 || (s.node.status ?? 'idea') !== 'idea' || s.node.kind !== 'scene')
    return []
  return updatePlan(
    doc,
    s.plan.id,
    setPlanNodeFields(s.plan, s.node.id, { status: 'drafted' }),
    ctx,
  )
}

/* ------------------------------------------------------------------ */
/* Drafts from before the Writing Studio                               */
/* ------------------------------------------------------------------ */

/**
 * Move scene drafts kept on plans (plain text, with versions) into documents
 * and their version history, and take them off the plans. Nothing is lost:
 * the words, when they were written, every version and its name. Scenes that
 * already have a document keep theirs.
 */
export function liftDrafts(
  spaceId: ID,
  plans: readonly StoryPlan[],
  projects: Readonly<Record<ID, Pick<Project, 'kind'>>>,
  existing: readonly WritingDoc[],
  newId: () => ID,
  now: number,
): { plans: StoryPlan[]; documents: WritingDoc[]; revisions: DocRevision[] } {
  const taken = new Set(
    existing.filter((d) => d.planNodeId && !d.deletedAt).map((d) => d.planNodeId!),
  )
  const documents: WritingDoc[] = []
  const revisions: DocRevision[] = []
  const changed: StoryPlan[] = []
  for (const plan of plans) {
    let order = existing.filter((d) => d.projectId === plan.projectId).length
    let touched = false
    const lift = (nodes: PlanNode[]): PlanNode[] =>
      nodes.map((n) => {
        const children = n.children?.length ? lift(n.children) : n.children
        if (n.draft === undefined && n.revisions === undefined && n.draftAt === undefined)
          return children === n.children ? n : { ...n, children }
        touched = true
        const { draft, draftAt, revisions: revs, ...rest } = n
        const text = readText(draft ?? '')
        if ((text.trim() || revs?.length) && !taken.has(n.id)) {
          taken.add(n.id)
          const content = fromProse(text)
          const id = newId()
          const at = draftAt ?? now
          documents.push({
            id,
            spaceId,
            projectId: plan.projectId,
            parentId: null,
            order: ++order,
            role: 'document',
            title: readText(n.text),
            kind: storyWritingKind(projects[plan.projectId]?.kind),
            content,
            words: countWords(content),
            planNodeId: n.id,
            createdAt: Math.min(at, ...(revs ?? []).map((r) => r.at)),
            updatedAt: at,
          })
          for (const r of revs ?? []) {
            const c = fromProse(readText(r.text ?? ''))
            revisions.push({
              id: newId(),
              spaceId,
              documentId: id,
              content: c,
              words: countWords(c),
              createdAt: r.at,
              ...(r.note ? { label: r.note } : { auto: true }),
            })
          }
        }
        return { ...rest, children }
      })
    const outline = { nodes: lift(plan.outline?.nodes ?? []) }
    const unplaced = plan.unplaced ? lift(plan.unplaced) : undefined
    if (touched) changed.push({ ...plan, outline, ...(unplaced ? { unplaced } : {}) })
  }
  return { plans: changed, documents, revisions }
}

export interface ManuscriptSection {
  ref: SceneRef
  /** Headings that start before this scene (an act, a chapter…). */
  headings: Array<{ level: 1 | 2; text: string }>
  words: number
}

/** The manuscript in reading order, with the headings between scenes. */
export function manuscriptSections(
  plan: Pick<StoryPlan, 'outline'>,
  docs: SceneDocs = new Map(),
): ManuscriptSection[] {
  let act: ID | null | undefined
  let group: ID | null | undefined
  return scenesInOrder(plan.outline).map((ref) => {
    const headings: ManuscriptSection['headings'] = []
    const a = ref.act?.id ?? null
    const g = ref.group?.id ?? null
    if (a !== act && ref.act)
      headings.push({ level: 1, text: readText(ref.act.text) || 'Untitled' })
    if ((g !== group || a !== act) && ref.group)
      headings.push({ level: 2, text: readText(ref.group.text) || 'Untitled' })
    act = a
    group = g
    return { ref, headings, words: docs.get(ref.scene.id)?.words ?? 0 }
  })
}

export function manuscriptWords(
  plan: Pick<StoryPlan, 'outline'>,
  docs: SceneDocs = new Map(),
): number {
  return scenesInOrder(plan.outline).reduce((n, r) => n + (docs.get(r.scene.id)?.words ?? 0), 0)
}

export type ExportFormat = 'md' | 'txt' | 'html'

/**
 * The whole manuscript as one document (D73), for Word and PDF: a title page,
 * each part and chapter on a new page, "* * *" between scenes in a chapter.
 * A screenplay's scenes run on as one script (its title page comes from the
 * script settings).
 */
export function manuscriptDocument(
  plan: Pick<StoryPlan, 'outline'>,
  storyTitle: string,
  kind: WritingKind,
  opts: {
    sceneTitles?: boolean
    /** The story's page setup (D77); without one, the setup most of its scenes use. */
    setup?: WritingSettings
    /** A prose book's look, front matter and chapter headings (D115). */
    book?: BookExport
  } = {},
  docs: SceneDocs = new Map(),
): Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'> {
  const title = storyTitle || 'Untitled story'
  const sections = manuscriptSections(plan, docs)
  const body = (s: ManuscriptSection) => docs.get(s.ref.scene.id)?.content?.content ?? []
  const script = kind === 'screenplay' || kind === 'tv'
  const own = opts.setup ?? commonSetup(sections.map((x) => docs.get(x.ref.scene.id)))
  if (script)
    return {
      kind,
      title,
      settings: { ...own, titlePage: { title, ...own.titlePage } },
      content: { type: 'doc', content: sections.flatMap(body) },
    }
  const book = opts.book
  const sceneTitles = book ? book.sceneTitles : !!opts.sceneTitles
  const text = (t: string): RichContent[] => (t ? [{ type: 'text', text: t }] : [])
  const words = sections.reduce((n, s) => n + s.words, 0)
  const out: RichContent[] = book
    ? frontMatter(book, title, words)
    : [
        { type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: text(title) },
        { type: 'pageBreak' },
      ]
  // Chapters are the inner headings when a book has parts and chapters, else the only ones.
  const chapterLevel = sections.some((s) => s.headings.some((h) => h.level === 2)) ? 2 : 1
  let chapter = 0
  const standard = book?.look === 'standard'
  sections.forEach((s, i) => {
    if (s.headings.length && i > 0) out.push({ type: 'pageBreak' })
    for (const h of s.headings) {
      const level = h.level + 1
      if (!book || h.level !== chapterLevel || book.chapterStyle === 'title') {
        out.push({ type: 'heading', attrs: { level }, content: text(h.text) })
        continue
      }
      chapter++
      out.push({
        type: 'heading',
        attrs: { level },
        content: text(`Chapter ${numberWord(chapter)}`),
      })
      if (book.chapterStyle === 'both')
        // Marked, so an ePub's contents can join it to its number.
        out.push({
          type: 'heading',
          attrs: { level: level + 1, chapterTitle: true },
          content: text(h.text),
        })
    }
    const words = body(s)
    const filled = words.some((n) => n.type !== 'paragraph' || (n.content ?? []).length > 0)
    // A break only goes between scenes with words in them: never straight
    // under a heading, or for a scene not written yet.
    const last = out.at(-1)
    const afterWords =
      !!last &&
      last.type !== 'heading' &&
      last.type !== 'pageBreak' &&
      last.type !== 'horizontalRule' &&
      !(last.attrs?.textAlign === 'center' && toPlainText({ type: 'doc', content: [last] }) === '#')
    if (i > 0 && !s.headings.length && afterWords && (filled || sceneTitles))
      // A manuscript marks a scene break with a centred #, as editors expect.
      out.push(
        standard
          ? { type: 'paragraph', attrs: { textAlign: 'center' }, content: text('#') }
          : { type: 'horizontalRule' },
      )
    if (sceneTitles)
      out.push({
        type: 'heading',
        attrs: { level: 4 },
        content: text(readText(s.ref.scene.text) || 'Untitled scene'),
      })
    if (filled) out.push(...words)
  })
  if (standard)
    out.push({ type: 'paragraph', attrs: { textAlign: 'center' }, content: text('# # #') })
  // A title page of its own is made above; a header or footer still comes along.
  const settings = book ? lookSettings(book.look, own, title, book.author) : own
  const { titlePage: _titlePage, ...prose } = settings
  // Only a manuscript with a title page leaves its first page bare.
  const bare = prose.headerRight && !book?.titlePage ? { ...prose, headerRight: false } : prose
  return { kind, title, settings: bare, content: { type: 'doc', content: out } }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The manuscript as a file. Scene titles are optional (most books don't print
 * them); between scenes in the same chapter there's a "* * *" break.
 */
export function exportManuscript(
  plan: Pick<StoryPlan, 'outline' | 'title'>,
  storyTitle: string,
  format: ExportFormat,
  opts: { sceneTitles?: boolean } = {},
  docs: SceneDocs = new Map(),
): string {
  const sections = manuscriptSections(plan, docs)
  const title = storyTitle || 'Untitled story'
  const body = (s: ManuscriptSection) => docs.get(s.ref.scene.id)?.content ?? null

  if (format === 'html') {
    const out: string[] = [`<h1>${esc(title)}</h1>`]
    sections.forEach((s, i) => {
      for (const h of s.headings) out.push(`<h${h.level + 1}>${esc(h.text)}</h${h.level + 1}>`)
      if (i > 0 && s.headings.length === 0) out.push('<p class="break">* * *</p>')
      if (opts.sceneTitles)
        out.push(`<h4>${esc(readText(s.ref.scene.text) || 'Untitled scene')}</h4>`)
      const html = toHtml(body(s))
      if (html) out.push(html)
    })
    return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:Georgia,serif;max-width:38em;margin:3em auto;line-height:1.7;font-size:12pt}
h1{text-align:center}h2,h3{margin-top:2.5em}p{margin:0 0 1em;text-indent:0}.break{text-align:center}</style>
</head><body>
${out.join('\n')}
</body></html>
`
  }

  const md = format === 'md'
  const out: string[] = [md ? `# ${title}` : title.toUpperCase(), '']
  sections.forEach((s, i) => {
    for (const h of s.headings) {
      out.push(
        md ? `${'#'.repeat(h.level + 1)} ${h.text}` : h.level === 1 ? h.text.toUpperCase() : h.text,
        '',
      )
    }
    if (i > 0 && s.headings.length === 0) out.push(md ? '\\* \\* \\*' : '* * *', '')
    if (opts.sceneTitles)
      out.push(md ? `#### ${readText(s.ref.scene.text)}` : readText(s.ref.scene.text), '')
    const text = md ? toMarkdown(body(s)) : toPlainText(body(s)).replace(/\n/g, '\n\n')
    if (text.trim()) out.push(text, '')
  })
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd() + '\n'
  )
}

/** Every word written in a space: all its documents (for writing sprints). */
export function spaceWords(doc: Pick<SpaceDoc, 'documents'>): number {
  let n = 0
  for (const d of Object.values(doc.documents ?? {}))
    if (isLive(d) && d.role === 'document' && !d.template) n += d.words
  return n
}

export interface SprintResult {
  at: number
  minutes: number
  words: number
  goal?: number
  /** The space it was written in (sprints from before D79 don't say). */
  spaceId?: string
}

/** Words per hour for a finished sprint (rounded). */
export const wordsPerHour = (r: Pick<SprintResult, 'minutes' | 'words'>) =>
  r.minutes > 0 ? Math.round((r.words / r.minutes) * 60) : 0

/** Where a line sits in the outline: its parent (null = top) and position. */
export function placeInOutline(
  nodes: readonly PlanNode[],
  id: ID,
  parent: ID | null = null,
): { parentId: ID | null; index: number } | null {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!
    if (n.id === id) return { parentId: parent, index: i }
    const inside = placeInOutline(n.children ?? [], id, n.id)
    if (inside) return inside
  }
  return null
}

/**
 * Duplicate a scene: a copy right after it in the outline ("… copy"), with a
 * copy of its writing. Undoable as one step.
 */
export function duplicateScene(
  doc: SpaceDoc,
  storyId: ID,
  sceneId: ID,
  ctx: OpContext,
): { sceneId: ID; patches: Patch[] } {
  const plan = currentPlan(doc, storyId)
  const node = plan ? findInPlan(plan, sceneId) : undefined
  const at = plan && placeInOutline(plan.outline.nodes, sceneId)
  if (!plan || !node || !at) throw new OpError('That scene couldn’t be found')
  const copyId = ctx.newId()
  const copy: PlanNode = { ...node, id: copyId, text: `${readText(node.text)} copy`, children: [] }
  const insert = (nodes: PlanNode[], parentId: ID | null): PlanNode[] =>
    parentId === at.parentId
      ? [...nodes.slice(0, at.index + 1), copy, ...nodes.slice(at.index + 1)]
      : nodes.map((n) => (n.children?.length ? { ...n, children: insert(n.children, n.id) } : n))
  const patches: Patch[] = [
    ...updatePlan(doc, plan.id, { outline: { nodes: insert(plan.outline.nodes, null) } }, ctx),
  ]
  const written = sceneDocuments(doc).get(sceneId)
  if (written) {
    const now = ctx.now()
    const d: WritingDoc = {
      ...written,
      id: ctx.newId(),
      title: copy.text,
      planNodeId: copyId,
      createdAt: now,
      updatedAt: now,
    }
    patches.push({ table: 'documents', id: d.id, before: null, after: d })
  }
  return { sceneId: copyId, patches }
}
