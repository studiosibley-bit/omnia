/**
 * The Writing Studio's documents (D67). Pure operations returning patches,
 * like the rest of the app: structural changes (new, rename, move, trash) are
 * undoable steps; the words themselves are saved with `setContent`, which the
 * editor calls as you type (the editor keeps its own undo for typing).
 */
import type { SpaceDoc } from './doc'
import { isLive } from './doc'
import type {
  DocRevision,
  ID,
  Project,
  ProjectKind,
  RichContent,
  WritingDoc,
  WritingKind,
  WritingSettings,
} from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'
import { countWords, emptyContent, toPlainText, withoutComments } from './richText'
import { toProseContent, toScriptContent } from './screenplay'

export interface KindInfo {
  kind: WritingKind
  label: string
  description: string
  /** Lucide icon name. */
  icon: string
  settings: WritingSettings
  /** The grey hint on an empty page (never real text you'd have to delete). */
  placeholder: string
  /** What a new document of this kind starts with. */
  starter: () => RichContent
}

// Continuous view writes in a reading column of about 70 characters by default (D105; it was
// full width, D71); paper and margins are for the page view and exports.
const PAGE: WritingSettings = {
  width: 'reading',
  page: 'letter',
  orientation: 'portrait',
  margins: { top: 1, right: 1, bottom: 1, left: 1 },
}
const BOOK: WritingSettings = {
  ...PAGE,
  font: 'serif',
  size: 12,
  lineHeight: 1.7,
  indent: true,
  pageNumbers: true,
}
const PAPER: WritingSettings = {
  ...PAGE,
  font: 'times',
  size: 12,
  lineHeight: 2,
  paragraphSpacing: 0,
  indent: true,
  pageNumbers: true,
}
const SCRIPT: WritingSettings = {
  ...PAGE,
  font: 'courier',
  size: 12,
  lineHeight: 1,
  margins: { top: 1, right: 1, bottom: 1, left: 1.5 },
  pageNumbers: true,
}
const PLAIN: WritingSettings = {
  ...PAGE,
  font: 'sans',
  size: 11,
  lineHeight: 1.6,
  paragraphSpacing: 0.8,
}

/** A script starts on an empty scene heading (with its hint, "INT. LOCATION — DAY"). */
const scriptStart = (): RichContent => ({ type: 'doc', content: [{ type: 'sceneHeading' }] })

export const WRITING_KINDS: KindInfo[] = [
  {
    kind: 'novel',
    label: 'Novel / Book',
    description: 'A long work in chapters and scenes, with a manuscript organizer.',
    icon: 'BookOpen',
    settings: BOOK,
    placeholder: 'Write this scene — just start typing…',
    starter: emptyContent,
  },
  {
    kind: 'short-story',
    label: 'Short story',
    description: 'One piece of fiction, start to finish.',
    icon: 'Feather',
    settings: BOOK,
    placeholder: 'Once upon a time… or however it begins.',
    starter: emptyContent,
  },
  {
    kind: 'screenplay',
    label: 'Screenplay',
    description: 'Film formatting: scene headings, action, characters and dialogue.',
    icon: 'Clapperboard',
    settings: SCRIPT,
    placeholder: 'INT. LOCATION — DAY',
    starter: scriptStart,
  },
  {
    kind: 'tv',
    label: 'Television script',
    description: 'Screenplay formatting with act breaks, for an episode.',
    icon: 'Tv',
    settings: SCRIPT,
    placeholder: 'INT. LOCATION — DAY',
    starter: scriptStart,
  },
  {
    kind: 'essay',
    label: 'Essay / Academic paper',
    description: 'Double-spaced on the page, with headings, footnotes and page numbers.',
    icon: 'GraduationCap',
    settings: PAPER,
    placeholder: 'Start with your argument — headings and citations can come later.',
    starter: emptyContent,
  },
  {
    kind: 'article',
    label: 'Article / Blog post',
    description: 'A headline, a standfirst, and the piece.',
    icon: 'Newspaper',
    settings: PLAIN,
    placeholder: 'Write the piece — add a headline from the text style menu.',
    starter: emptyContent,
  },
  {
    kind: 'journal',
    label: 'Journal',
    description: 'Dated entries, as many as you like.',
    icon: 'NotebookPen',
    settings: {
      ...BOOK,
      indent: false,
      paragraphSpacing: 0.8,
      page: 'a5',
      margins: { top: 0.75, right: 0.75, bottom: 0.75, left: 0.75 },
    },
    placeholder: 'What’s on your mind today?',
    starter: emptyContent,
  },
  {
    kind: 'notes',
    label: 'Notes',
    description: 'Quick notes and lists.',
    icon: 'StickyNote',
    settings: PLAIN,
    placeholder: 'Jot it down…',
    starter: emptyContent,
  },
  {
    kind: 'research',
    label: 'Research document',
    description: 'Findings with headings, quotes, sources and footnotes.',
    icon: 'Library',
    settings: PLAIN,
    placeholder: 'What are you finding out? Quotes, sources and notes go here.',
    starter: emptyContent,
  },
  {
    kind: 'business',
    label: 'Business document',
    description: 'Reports, letters and proposals, ready to print.',
    icon: 'Briefcase',
    settings: { ...PLAIN, pageNumbers: true },
    placeholder: 'Start your report, letter or proposal…',
    starter: emptyContent,
  },
  {
    kind: 'custom',
    label: 'Custom',
    description: 'A blank page; set it up your way.',
    icon: 'FileText',
    settings: PLAIN,
    placeholder: 'Start writing…',
    starter: emptyContent,
  },
]

const KINDS = new Map(WRITING_KINDS.map((k) => [k.kind, k]))
export const kindInfo = (kind: WritingKind): KindInfo => KINDS.get(kind) ?? KINDS.get('custom')!
export const isScript = (kind: WritingKind) => kind === 'screenplay' || kind === 'tv'

/** A document's settings: its own, over its kind's defaults. */
export function settingsOf(d: Pick<WritingDoc, 'kind' | 'settings'>): WritingSettings {
  return { ...kindInfo(d.kind).settings, ...d.settings }
}

/* ------------------------------------------------------------------ */
/* One page setup per story (audit R3, D77)                            */
/* ------------------------------------------------------------------ */

/** What a story decides for all its writing; the rest (view, width) is each document's own. */
export const STORY_SETUP_KEYS = [
  'font',
  'size',
  'lineHeight',
  'indent',
  'paragraphSpacing',
  'page',
  'pageWidth',
  'pageHeight',
  'orientation',
  'margin',
  'margins',
  'header',
  'footer',
  'pageNumbers',
  'sceneNumbers',
  'numbersLocked',
  'revision',
  'titlePage',
] as const satisfies ReadonlyArray<keyof WritingSettings>

const STORY_KEYS = new Set<string>(STORY_SETUP_KEYS)

function pick(s: WritingSettings | undefined, story: boolean): WritingSettings {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s ?? {}))
    if (STORY_KEYS.has(k) === story && v !== undefined) out[k] = v
  return out as WritingSettings
}

const SCRIPT_STORIES = new Set<ProjectKind>(['screenplay', 'film', 'series'])

/**
 * The story whose page setup this document follows: any story or project
 * (not a planning project) holding it, when the document is the same sort of
 * writing (prose in a novel, a script in a screenplay). Others set up their own.
 */
export function setupStoryOf(
  doc: Pick<SpaceDoc, 'projects'>,
  d: Pick<WritingDoc, 'projectId' | 'kind'>,
): Project | undefined {
  const p = d.projectId ? doc.projects[d.projectId] : undefined
  if (!p || !isLive(p) || p.kind === 'plan') return undefined
  return SCRIPT_STORIES.has(p.kind) === isScript(d.kind) ? p : undefined
}

/**
 * The page setup most of these documents use, or the first one's if they all
 * differ. A story that has never been set up starts from this (audit B1).
 */
export function commonSetup(
  docs: Array<Pick<WritingDoc, 'settings'> | undefined>,
): WritingSettings {
  const counts = new Map<string, { n: number; settings: WritingSettings }>()
  for (const d of docs) {
    if (!d) continue
    const settings = pick(d.settings, true)
    const key = JSON.stringify(settings)
    const had = counts.get(key)
    counts.set(key, { n: (had?.n ?? 0) + 1, settings })
  }
  let best: { n: number; settings: WritingSettings } | undefined
  for (const c of counts.values()) if (!best || c.n > best.n) best = c
  return best?.settings ?? {}
}

/** A story's page setup: its own, or (never set) the one most of its writing uses. */
export function storySetup(doc: Pick<SpaceDoc, 'projects' | 'documents'>, story: Project) {
  if (story.writing) return story.writing
  const docs = Object.values(doc.documents).filter(
    (d) =>
      isLive(d) &&
      d.role === 'document' &&
      !d.template &&
      d.projectId === story.id &&
      setupStoryOf(doc, d)?.id === story.id,
  )
  docs.sort((a, b) => a.createdAt - b.createdAt)
  return commonSetup(docs)
}

/**
 * How a document looks and prints: its kind's defaults, then its story's page
 * setup (or its own, when it stands alone), then its own view and width.
 */
export function pageSetupOf(
  doc: Pick<SpaceDoc, 'projects' | 'documents'>,
  d: Pick<WritingDoc, 'kind' | 'settings' | 'projectId'>,
): WritingSettings {
  const story = setupStoryOf(doc, d)
  if (!story) return settingsOf(d)
  return { ...kindInfo(d.kind).settings, ...storySetup(doc, story), ...pick(d.settings, false) }
}

/**
 * Change how a document is set up. Paper, type and the rest go to its story
 * when it has one (so every scene changes together); view and width stay its own.
 */
export function setPageSetup(
  doc: SpaceDoc,
  id: ID,
  changes: WritingSettings,
  ctx: OpContext,
): Patch[] {
  const d = must(doc.documents[id], 'Document')
  const story = setupStoryOf(doc, d)
  const own = story ? pick(changes, false) : changes
  const shared = story ? pick(changes, true) : {}
  const patches: Patch[] = []
  if (story && Object.keys(shared).length) {
    const after: Project = {
      ...story,
      writing: { ...storySetup(doc, story), ...shared },
      updatedAt: ctx.now(),
    }
    patches.push({ table: 'projects', id: story.id, before: story, after })
  }
  if (Object.keys(own).length)
    patches.push(...updateDocument(doc, id, { settings: { ...d.settings, ...own } }, ctx))
  return patches
}

const must = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new OpError(`${what} not found`)
  return v
}

export function liveDocuments(doc: SpaceDoc): WritingDoc[] {
  return Object.values(doc.documents ?? {}).filter(isLive)
}

/** The documents (and folders) inside a folder or at the top of a project, in order. */
export function childrenOf(doc: SpaceDoc, projectId: ID | null, parentId: ID | null): WritingDoc[] {
  return liveDocuments(doc)
    .filter((d) => d.projectId === projectId && d.parentId === parentId)
    .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
}

export function createDocument(
  doc: SpaceDoc,
  input: {
    title?: string
    kind: WritingKind
    projectId?: ID | null
    parentId?: ID | null
    role?: WritingDoc['role']
    content?: RichContent
    planNodeId?: ID | null
    template?: boolean
    /** Set up when the document is made (New document's page setup, D71). */
    settings?: WritingSettings
  },
  ctx: OpContext,
): { document: WritingDoc; patches: Patch[] } {
  const projectId = input.projectId ?? null
  const parentId = input.parentId ?? null
  if (projectId) must(doc.projects[projectId], 'Project')
  if (parentId) must(doc.documents[parentId], 'Folder')
  const role = input.role ?? 'document'
  const content = role === 'folder' ? null : (input.content ?? kindInfo(input.kind).starter())
  const siblings = childrenOf(doc, projectId, parentId)
  const at = ctx.now()
  const document: WritingDoc = {
    id: ctx.newId(),
    spaceId: doc.space.id,
    projectId,
    parentId,
    order: siblings.reduce((m, d) => Math.max(m, d.order), 0) + 1,
    role,
    title: (input.title ?? '').replace(/[\r\n]+/g, ' ').trim(),
    kind: input.kind,
    content,
    words: countWords(content),
    ...(input.planNodeId ? { planNodeId: input.planNodeId } : {}),
    ...(input.template ? { template: true } : {}),
    ...(input.settings ? { settings: input.settings } : {}),
    createdAt: at,
    updatedAt: at,
    openedAt: at,
  }
  return {
    document,
    patches: [{ table: 'documents', id: document.id, before: null, after: document }],
  }
}

export type DocChanges = Partial<
  Pick<
    WritingDoc,
    | 'title'
    | 'kind'
    | 'settings'
    | 'tags'
    | 'favorite'
    | 'archived'
    | 'status'
    | 'goal'
    | 'template'
    | 'planNodeId'
    | 'openedAt'
    | 'comments'
  >
>

export function updateDocument(
  doc: SpaceDoc,
  id: ID,
  changes: DocChanges,
  ctx: OpContext,
): Patch[] {
  const before = must(doc.documents[id], 'Document')
  const after: WritingDoc = {
    ...before,
    ...changes,
    ...(changes.title !== undefined ? { title: changes.title.replace(/[\r\n]+/g, ' ') } : {}),
    updatedAt: ctx.now(),
  }
  return [{ table: 'documents', id, before, after }]
}

/** Save a document's words (and keep its word count current). */
export function setContent(doc: SpaceDoc, id: ID, content: RichContent, ctx: OpContext): Patch[] {
  const before = must(doc.documents[id], 'Document')
  if (before.role === 'folder') throw new OpError('A folder has no words')
  const after: WritingDoc = { ...before, content, words: countWords(content), updatedAt: ctx.now() }
  return [{ table: 'documents', id, before, after }]
}

/** Move a document or folder into `parentId` (null = top level) at `index` among its new siblings. */
export function moveDocument(
  doc: SpaceDoc,
  id: ID,
  parentId: ID | null,
  index: number,
  ctx: OpContext,
): Patch[] {
  const moving = must(doc.documents[id], 'Document')
  // Not into itself or anything inside it.
  for (let p = parentId; p; p = doc.documents[p]?.parentId ?? null)
    if (p === id) throw new OpError('A folder can’t go inside itself')
  const siblings = childrenOf(doc, moving.projectId, parentId).filter((d) => d.id !== id)
  const at = Math.max(0, Math.min(index, siblings.length))
  const order = [...siblings.slice(0, at), moving, ...siblings.slice(at)]
  const now = ctx.now()
  return order.flatMap((d, i): Patch[] => {
    const next = { order: i + 1, parentId: d.id === id ? parentId : d.parentId }
    if (d.order === next.order && d.parentId === next.parentId) return []
    const before = doc.documents[d.id]!
    return [{ table: 'documents', id: d.id, before, after: { ...before, ...next, updatedAt: now } }]
  })
}

/** Everything inside a folder (and the folder), for trashing or copying it whole. */
export function subtree(doc: SpaceDoc, id: ID): WritingDoc[] {
  const root = must(doc.documents[id], 'Document')
  const out = [root]
  for (let i = 0; i < out.length; i++)
    for (const d of Object.values(doc.documents))
      if (d.parentId === out[i]!.id && isLive(d)) out.push(d)
  return out
}

/** Move to the trash (with everything inside it). Restorable. */
export function trashDocument(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const at = ctx.now()
  return subtree(doc, id).map((d) => ({
    table: 'documents' as const,
    id: d.id,
    before: d,
    after: { ...d, deletedAt: at },
  }))
}

export function restoreDocument(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = must(doc.documents[id], 'Document')
  const { deletedAt: _gone, ...rest } = before
  // Back where it was, or at the top if its folder is gone.
  const parent = before.parentId ? doc.documents[before.parentId] : undefined
  const after: WritingDoc = {
    ...rest,
    parentId: parent && isLive(parent) ? before.parentId : null,
    updatedAt: ctx.now(),
  }
  return [{ table: 'documents', id, before, after }]
}

/** A copy beside the original ("… copy"), with copies of anything inside a folder. */
export function duplicateDocument(
  doc: SpaceDoc,
  id: ID,
  ctx: OpContext,
): { document: WritingDoc; patches: Patch[] } {
  const source = subtree(doc, id)
  const ids = new Map(source.map((d) => [d.id, ctx.newId()]))
  const at = ctx.now()
  const copies = source.map((d, i): WritingDoc => ({
    ...d,
    id: ids.get(d.id)!,
    parentId: i === 0 ? d.parentId : (ids.get(d.parentId!) ?? d.parentId),
    title: i === 0 ? `${d.title || 'Untitled'} copy` : d.title,
    // The copy isn't the writing of the scene; the original still is.
    planNodeId: null,
    favorite: false,
    createdAt: at,
    updatedAt: at,
  }))
  const first = { ...copies[0]!, order: source[0]!.order + 0.5 }
  copies[0] = first
  return {
    document: first,
    patches: copies.map((d) => ({ table: 'documents' as const, id: d.id, before: null, after: d })),
  }
}

/** A saved version of a document's words, ready to store. */
export function makeRevision(
  d: WritingDoc,
  ctx: OpContext,
  options: { label?: string; auto?: boolean; batch?: ID } = {},
): DocRevision {
  return {
    id: ctx.newId(),
    spaceId: d.spaceId,
    documentId: d.id,
    content: d.content ?? emptyContent(),
    words: d.words,
    createdAt: ctx.now(),
    ...(options.label ? { label: options.label } : {}),
    ...(options.auto ? { auto: true } : {}),
    ...(options.batch ? { batch: options.batch } : {}),
  }
}

/** Every word written in a project (or in the space's standalone documents, for null). */
export function projectWords(doc: SpaceDoc, projectId: ID | null): number {
  return liveDocuments(doc)
    .filter((d) => d.projectId === projectId && d.role === 'document' && !d.template)
    .reduce((n, d) => n + d.words, 0)
}

/** Note that a document was opened (for Recent) without counting it as an edit. */
export function markOpened(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const before = doc.documents[id]
  if (!before) return []
  return [{ table: 'documents', id, before, after: { ...before, openedAt: ctx.now() } }]
}

/** Everything trashed together with this document (a folder's contents), including it. */
function trashedWith(doc: SpaceDoc, id: ID): WritingDoc[] {
  const root = must(doc.documents[id], 'Document')
  const out = [root]
  for (let i = 0; i < out.length; i++)
    for (const d of Object.values(doc.documents))
      if (d.parentId === out[i]!.id && d.deletedAt !== undefined && d.deletedAt === root.deletedAt)
        out.push(d)
  return out
}

/** Bring back a document (or folder) from the trash, with what was trashed alongside it. */
export function restoreDocumentTree(doc: SpaceDoc, id: ID, ctx: OpContext): Patch[] {
  const [root, ...inside] = trashedWith(doc, id)
  const at = ctx.now()
  return [
    ...restoreDocument(doc, root!.id, ctx),
    ...inside.map((d) => {
      const { deletedAt: _gone, ...rest } = d
      return { table: 'documents' as const, id: d.id, before: d, after: { ...rest, updatedAt: at } }
    }),
  ]
}

/** Delete for good (from the trash): the document and anything trashed inside it. */
export function purgeDocument(doc: SpaceDoc, id: ID): Patch[] {
  return trashedWith(doc, id).map((d) => ({
    table: 'documents' as const,
    id: d.id,
    before: d,
    after: null,
  }))
}

/* ------------------------------------------------------------------ */
/* Organising (D68)                                                    */
/* ------------------------------------------------------------------ */

/** Where a document lives: a project (or none — on its own) and a folder in it (or the top). */
export interface Place {
  projectId: ID | null
  parentId: ID | null
}

/**
 * Move a document — or a folder with everything in it — to another folder or
 * project. It goes to the end of its new folder.
 */
export function moveDocumentTo(doc: SpaceDoc, id: ID, place: Place, ctx: OpContext): Patch[] {
  const moving = subtree(doc, id)
  const root = moving[0]!
  if (place.projectId) must(doc.projects[place.projectId], 'Project')
  if (place.parentId) {
    const parent = must(doc.documents[place.parentId], 'Folder')
    if (parent.role !== 'folder') throw new OpError('Documents go inside folders')
    if (parent.projectId !== place.projectId) throw new OpError('That folder is somewhere else')
    if (moving.some((d) => d.id === place.parentId))
      throw new OpError('A folder can’t go inside itself')
  }
  const at = ctx.now()
  const last = childrenOf(doc, place.projectId, place.parentId)
    .filter((d) => d.id !== id)
    .reduce((m, d) => Math.max(m, d.order), 0)
  return moving.map((d) => ({
    table: 'documents' as const,
    id: d.id,
    before: d,
    after: {
      ...d,
      projectId: place.projectId,
      ...(d.id === root.id ? { parentId: place.parentId, order: last + 1 } : {}),
      updatedAt: at,
    },
  }))
}

/** Keep a copy of a document as a template, to start new documents from. */
export function saveAsTemplate(
  doc: SpaceDoc,
  id: ID,
  ctx: OpContext,
): { document: WritingDoc; patches: Patch[] } {
  const source = must(doc.documents[id], 'Document')
  if (source.role === 'folder') throw new OpError('Only a document can be a template')
  const at = ctx.now()
  const document: WritingDoc = {
    ...source,
    id: ctx.newId(),
    projectId: null,
    parentId: null,
    order: 0,
    template: true,
    favorite: false,
    archived: false,
    planNodeId: null,
    status: undefined,
    createdAt: at,
    updatedAt: at,
    openedAt: undefined,
    // Comments are about this draft, not the template (D72).
    comments: undefined,
    content: source.content ? withoutComments(source.content) : source.content,
  }
  return {
    document,
    patches: [{ table: 'documents', id: document.id, before: null, after: document }],
  }
}

/** A new document from a template: its kind, settings, tags and words. */
export function createFromTemplate(
  doc: SpaceDoc,
  templateId: ID,
  input: { title?: string } & Partial<Place>,
  ctx: OpContext,
): { document: WritingDoc; patches: Patch[] } {
  const t = must(doc.documents[templateId], 'Template')
  const made = createDocument(
    doc,
    {
      title: input.title || t.title,
      kind: t.kind,
      projectId: input.projectId ?? null,
      parentId: input.parentId ?? null,
      content: t.content ? withoutComments(t.content) : undefined,
    },
    ctx,
  )
  const document: WritingDoc = {
    ...made.document,
    ...(t.settings ? { settings: t.settings } : {}),
    ...(t.tags?.length ? { tags: [...t.tags] } : {}),
  }
  return {
    document,
    patches: [{ table: 'documents', id: document.id, before: null, after: document }],
  }
}

/** Every folder in a place, as a path ("Drafts › Part One"), for "Move to…". */
export function foldersIn(
  doc: SpaceDoc,
  projectId: ID | null,
): Array<{ id: ID; path: string; depth: number }> {
  const out: Array<{ id: ID; path: string; depth: number }> = []
  const walk = (parentId: ID | null, prefix: string, depth: number) => {
    for (const f of childrenOf(doc, projectId, parentId).filter((d) => d.role === 'folder')) {
      const path = prefix
        ? `${prefix} › ${f.title || 'Untitled folder'}`
        : f.title || 'Untitled folder'
      out.push({ id: f.id, path, depth })
      walk(f.id, path, depth + 1)
    }
  }
  walk(null, '', 0)
  return out
}

/** The folders from the top down to (and including) a folder, for breadcrumbs. */
export function folderTrail(doc: SpaceDoc, folderId: ID | null): WritingDoc[] {
  const out: WritingDoc[] = []
  for (let id = folderId; id; id = doc.documents[id]?.parentId ?? null) {
    const f = doc.documents[id]
    if (!f || out.includes(f)) break
    out.unshift(f)
  }
  return out
}

/** Tags in use, most used first. */
export function tagsInUse(docs: readonly WritingDoc[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>()
  for (const d of docs) for (const t of d.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/**
 * Search titles, tags and the words themselves. Title matches come first;
 * each result carries the passage around its first match in the text.
 */
export function searchDocuments(
  docs: readonly WritingDoc[],
  query: string,
): Array<{ document: WritingDoc; snippet: string | null }> {
  const q = query.trim().toLowerCase()
  if (!q) return docs.map((document) => ({ document, snippet: null }))
  const out: Array<{ document: WritingDoc; snippet: string | null; score: number }> = []
  for (const d of docs) {
    const inTitle = d.title.toLowerCase().includes(q)
    const inTags = (d.tags ?? []).some((t) => t.toLowerCase().includes(q))
    const text = toPlainText(d.content).replace(/\s+/g, ' ')
    const at = text.toLowerCase().indexOf(q)
    if (!inTitle && !inTags && at < 0) continue
    let snippet: string | null = null
    if (at >= 0) {
      const from = Math.max(0, at - 60)
      const to = Math.min(text.length, at + q.length + 80)
      snippet = `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`
    }
    out.push({ document: d, snippet, score: (inTitle ? 2 : 0) + (inTags ? 1 : 0) })
  }
  return out
    .sort((a, b) => b.score - a.score)
    .map(({ document, snippet }) => ({ document, snippet }))
}

/**
 * Change what kind of document it is. Going between prose and script turns
 * the words over too (headings ↔ scene headings, paragraphs ↔ action), so
 * nothing is lost; it's one undo step.
 */
export function changeKind(doc: SpaceDoc, id: ID, kind: WritingKind, ctx: OpContext): Patch[] {
  const before = must(doc.documents[id], 'Document')
  const crossing = isScript(before.kind) !== isScript(kind)
  const content =
    crossing && before.content
      ? isScript(kind)
        ? toScriptContent(before.content)
        : toProseContent(before.content)
      : before.content
  const after: WritingDoc = {
    ...before,
    kind,
    content,
    words: countWords(content),
    updatedAt: ctx.now(),
  }
  return [{ table: 'documents', id, before, after }]
}
