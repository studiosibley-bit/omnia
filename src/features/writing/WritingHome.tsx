/**
 * The writing dashboard (D67, D68): every document in the space, by view
 * (Recent, All, Favourites, Drafts, Archived, Templates), by place (on their
 * own, or in a project — with folders inside) and by tag; searched by title,
 * tag and words. Where you are lives in the address, so Back works.
 */
import {
  Archive,
  ChartColumn,
  Upload,
  ArchiveRestore,
  BookOpen,
  ChevronRight,
  Clock,
  Copy,
  Ellipsis,
  FileStack,
  FileText,
  Folder,
  FolderKanban,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  LayoutTemplate,
  List,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Star,
  StarOff,
  Tag,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID, WritingDoc, WritingKind, WritingSettings } from '../../core/model/types'
import {
  childrenOf,
  createDocument,
  createFromTemplate,
  duplicateDocument,
  folderTrail,
  foldersIn,
  isScript,
  kindInfo,
  liveDocuments,
  moveDocumentTo,
  saveAsTemplate,
  setupStoryOf,
  searchDocuments,
  tagsInUse,
  trashDocument,
  updateDocument,
  WRITING_KINDS,
  type Place,
} from '../../core/writing'
import { useActions, useWorkspace } from '../../state/react'
import { sceneDocuments, titleOf } from '../../core/manuscript'
import { currentPlan, scenesInOrder } from '../../core/plans'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Menu, type MenuItem } from '../../ui/Menu'
import { Segmented } from '../../ui/Segmented'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { browserStorage, loadDocumentDefaults, startingSetup } from '../../app/preferences'
import { KindIcon } from './KindIcon'
import { ProgressView, TodayCard } from './Progress'
import { IMPORT_ACCEPT, importFile } from './exchange'
import { pickFiles } from '../../ui/download'
import { PageSetupFields } from './PageSetup'
import { toPlainText } from '../../core/richText'
import styles from './Writing.module.css'
import { writingProjects } from '../../core/projectLinks'

type View =
  'recent' | 'all' | 'favourites' | 'drafts' | 'archived' | 'templates' | 'place' | 'progress'
type Sort = 'recent' | 'edited' | 'title' | 'words'
const DRAG = 'text/x-writing-doc'
const STANDALONE = 'own'

const VIEWS: Array<{ view: View; label: string; icon: typeof Clock; hint: string }> = [
  {
    view: 'recent',
    label: 'Recent',
    icon: Clock,
    hint: 'What you’ve opened or written in lately.',
  },
  { view: 'all', label: 'All documents', icon: FileStack, hint: 'Everything you’ve written here.' },
  { view: 'favourites', label: 'Favourites', icon: Star, hint: 'Starred, to find them fast.' },
  { view: 'drafts', label: 'Drafts', icon: NotebookPen, hint: 'Still being drafted or revised.' },
  {
    view: 'archived',
    label: 'Archived',
    icon: Archive,
    hint: 'Put away — out of the other lists, not deleted.',
  },
  {
    view: 'templates',
    label: 'Templates',
    icon: LayoutTemplate,
    hint: 'Starting points for new documents.',
  },
]

const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Remembered per computer. */
function useRemembered<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return (localStorage.getItem(key) as T | null) ?? initial
    } catch {
      return initial
    }
  })
  return [
    v,
    (next) => {
      setV(next)
      try {
        localStorage.setItem(key, next)
      } catch {
        /* fine */
      }
    },
  ]
}

export function WritingHome() {
  const doc = useWorkspace((s) => s.doc)!
  const { perform, undo, saveImage } = useActions()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [moving, setMoving] = useState<WritingDoc | null>(null)
  const [renaming, setRenaming] = useState<WritingDoc | null>(null)
  const [sort, setSort] = useRemembered<Sort>('studio.write.sort', 'recent')
  const [layout, setLayout] = useRemembered<'grid' | 'list'>('studio.write.layout', 'grid')
  const base = `/space/${doc.space.id}`

  const view = (params.get('view') as View | null) ?? 'recent'
  const placeKey = params.get('place') ?? STANDALONE
  const place: Place = {
    projectId: view === 'place' && placeKey !== STANDALONE ? placeKey : null,
    parentId: view === 'place' ? params.get('folder') : null,
  }
  const tag = params.get('tag')
  const query = params.get('q') ?? ''
  const go = (next: Record<string, string | null>) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(next)) v === null ? n.delete(k) : n.set(k, v)
      return n
    })

  const live = useMemo(() => liveDocuments(doc), [doc])
  const documents = live.filter((d) => d.role === 'document')
  const normal = documents.filter((d) => !d.archived && !d.template)
  // Blank "Untitled" documents left behind (R8): offered to clear away together.
  const blank = normal.filter((d) => !d.title.trim() && d.words === 0 && !d.planNodeId)
  const clearBlank = () => {
    const n = blank.length
    perform(`Move ${n} empty documents to the trash`, (ctx, d) =>
      blank.flatMap((b) => trashDocument(d!, b.id, ctx)),
    )
    toast(`Moved ${n} empty documents to the trash`, {
      action: { label: 'Undo', run: () => undo() },
    })
  }
  const projects = writingProjects(doc)

  // What this view shows.
  let shown: WritingDoc[]
  let folders: WritingDoc[] = []
  if (view === 'place') {
    // A story's scenes are organised by its outline (D69): they show as one Manuscript card.
    const here = childrenOf(doc, place.projectId, place.parentId)
      .filter((d) => !d.planNodeId)
      .filter((d) => !d.archived && !d.template)
    folders = here.filter((d) => d.role === 'folder')
    shown = here.filter((d) => d.role === 'document')
  } else if (view === 'all') shown = normal
  else if (view === 'favourites') shown = normal.filter((d) => d.favorite)
  else if (view === 'drafts') shown = normal.filter((d) => d.status !== 'done')
  else if (view === 'archived') shown = documents.filter((d) => d.archived && !d.template)
  else if (view === 'templates') shown = documents.filter((d) => d.template)
  else
    shown = [...normal]
      .sort((a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt))
      .slice(0, 24)
  if (tag) shown = shown.filter((d) => d.tags?.includes(tag))

  // Search looks everywhere in the view (in a place: everything under the current folder too).
  const pool =
    query.trim() && view === 'place'
      ? normal.filter(
          (d) =>
            d.projectId === place.projectId &&
            (!place.parentId || folderTrail(doc, d.parentId).some((f) => f.id === place.parentId)),
        )
      : shown
  const results = searchDocuments(pool, query)
  const snippets = new Map(results.map((r) => [r.document.id, r.snippet]))
  let list = results.map((r) => r.document)
  if (!query.trim() || sort !== 'recent') {
    const by: Record<Sort, (a: WritingDoc, b: WritingDoc) => number> = {
      recent: (a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt),
      edited: (a, b) => b.updatedAt - a.updatedAt,
      title: (a, b) => (a.title || 'Untitled').localeCompare(b.title || 'Untitled'),
      words: (a, b) => b.words - a.words,
    }
    if (!(view === 'place' && sort === 'recent' && !query.trim())) list = [...list].sort(by[sort])
    else list = [...list].sort((a, b) => a.order - b.order)
  }
  const totalWords = list.reduce((n, d) => n + (d.template ? 0 : d.words), 0)
  const tags = tagsInUse(normal)
  // A story's manuscript (D69): its scenes' writing, opened at the first scene.
  const manuscript = (() => {
    if (view !== 'place' || !place.projectId) return null
    const plan = currentPlan(doc, place.projectId)
    if (!plan) return null
    const refs = scenesInOrder(plan.outline)
    const docs = sceneDocuments(doc)
    const first = refs.find((r) => docs.has(r.scene.id)) ?? refs[0]
    return {
      scenes: refs.length,
      written: refs.filter((r) => (docs.get(r.scene.id)?.words ?? 0) > 0).length,
      words: refs.reduce((n, r) => n + (docs.get(r.scene.id)?.words ?? 0), 0),
      to:
        first && docs.get(first.scene.id)
          ? `${base}/write/${docs.get(first.scene.id)!.id}`
          : `${base}/story/${place.projectId}?view=manuscript`,
    }
  })()

  const placeName = (projectId: ID | null) =>
    projectId ? doc.projects[projectId]?.title || 'Untitled project' : 'On their own'
  const heading =
    view === 'place'
      ? placeName(place.projectId)
      : (VIEWS.find((v) => v.view === view)?.label ?? 'Writing')
  const trail = view === 'place' ? folderTrail(doc, place.parentId) : []

  /** Import files as new documents (D73), here (in a place) or on their own. */
  async function importDocuments() {
    const files = await pickFiles(IMPORT_ACCEPT)
    if (!files.length) return
    const where: Place = view === 'place' ? place : { projectId: null, parentId: null }
    let last: ID | null = null
    let made = 0
    for (const file of files) {
      try {
        const got = await importFile(file, (img) => saveImage(doc.space.id, img))
        const r = perform('Import document', (ctx, x) =>
          createDocument(
            x!,
            {
              title: got.title,
              kind: got.kind,
              content: got.content,
              ...where,
              ...(got.settings ? { settings: got.settings } : {}),
            },
            ctx,
          ),
        )
        if (r) {
          last = r.document.id
          made++
        }
        for (const note of got.notes) toast(`${file.name}: ${note}`)
      } catch (err) {
        toast(
          err instanceof Error && err.message ? err.message : `“${file.name}” couldn’t be read.`,
          {
            tone: 'error',
          },
        )
      }
    }
    if (made === 1 && last) navigate(`${base}/write/${last}`)
    else if (made > 1) toast(`Imported ${made} documents.`)
  }

  function newFolder() {
    const r = perform('New folder', (ctx, d) =>
      createDocument(
        d!,
        {
          title: 'New folder',
          kind: 'notes',
          role: 'folder',
          projectId: place.projectId,
          parentId: place.parentId,
        },
        ctx,
      ),
    )
    if (r) setRenaming(r.document)
  }

  function moveInto(id: ID, target: Place) {
    const d = doc.documents[id]
    if (!d || (d.projectId === target.projectId && d.parentId === target.parentId)) return
    const r = perform('Move', (ctx, x) => moveDocumentTo(x!, id, target, ctx))
    if (r)
      toast(`Moved “${d.title || 'Untitled'}”`, { action: { label: 'Undo', run: () => undo() } })
  }

  const dropTarget = (target: Place) => ({
    onDragOver: (e: DragEvent) => {
      if (e.dataTransfer.types.includes(DRAG)) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        e.currentTarget.setAttribute('data-drop', '')
      }
    },
    onDragLeave: (e: DragEvent) => e.currentTarget.removeAttribute('data-drop'),
    onDrop: (e: DragEvent) => {
      e.currentTarget.removeAttribute('data-drop')
      const id = e.dataTransfer.getData(DRAG)
      if (id) {
        e.preventDefault()
        moveInto(id, target)
      }
    },
  })

  function actionsFor(d: WritingDoc): MenuItem[] {
    const name = d.title || (d.role === 'folder' ? 'Untitled folder' : 'Untitled')
    if (d.role === 'folder')
      return [
        { label: 'Rename', icon: Pencil, opensDialog: true, onSelect: () => setRenaming(d) },
        { label: 'Move to…', icon: FolderInput, opensDialog: true, onSelect: () => setMoving(d) },
        {
          label: 'Move to trash',
          icon: Trash2,
          danger: true,
          onSelect: () => {
            perform('Move folder to trash', (ctx, x) => trashDocument(x!, d.id, ctx))
            toast(`Moved “${name}” and what’s in it to the trash`, {
              action: { label: 'Undo', run: () => undo() },
            })
          },
        },
      ]
    if (d.template)
      return [
        {
          label: 'New document from this',
          icon: Plus,
          onSelect: () => {
            const r = perform('New document', (ctx, x) => createFromTemplate(x!, d.id, {}, ctx))
            if (r) navigate(`${base}/write/${r.document.id}`)
          },
        },
        { label: 'Edit template', icon: Pencil, onSelect: () => navigate(`${base}/write/${d.id}`) },
        {
          label: 'Delete template',
          icon: Trash2,
          danger: true,
          onSelect: () => {
            perform('Delete template', (ctx, x) => trashDocument(x!, d.id, ctx))
            toast(`Moved the “${name}” template to the trash`, {
              action: { label: 'Undo', run: () => undo() },
            })
          },
        },
      ]
    return [
      {
        label: d.favorite ? 'Remove from favourites' : 'Add to favourites',
        icon: d.favorite ? StarOff : Star,
        onSelect: () =>
          perform('Favourite', (ctx, x) =>
            updateDocument(x!, d.id, { favorite: !d.favorite }, ctx),
          ),
      },
      { label: 'Rename', icon: Pencil, opensDialog: true, onSelect: () => setRenaming(d) },
      {
        label: 'Duplicate',
        icon: Copy,
        onSelect: () => perform('Duplicate document', (ctx, x) => duplicateDocument(x!, d.id, ctx)),
      },
      { label: 'Move to…', icon: FolderInput, opensDialog: true, onSelect: () => setMoving(d) },
      {
        label: 'Save as template',
        icon: LayoutTemplate,
        onSelect: () => {
          perform('Save as template', (ctx, x) => saveAsTemplate(x!, d.id, ctx))
          toast(`Saved “${name}” as a template — find it under Templates and in New document`)
        },
      },
      d.archived
        ? {
            label: 'Bring back from archive',
            icon: ArchiveRestore,
            onSelect: () =>
              perform('Unarchive', (ctx, x) => updateDocument(x!, d.id, { archived: false }, ctx)),
          }
        : {
            label: 'Archive',
            icon: Archive,
            onSelect: () => {
              perform('Archive', (ctx, x) => updateDocument(x!, d.id, { archived: true }, ctx))
              toast(`Archived “${name}”`, { action: { label: 'Undo', run: () => undo() } })
            },
          },
      {
        label: 'Move to trash',
        icon: Trash2,
        danger: true,
        onSelect: () => {
          perform('Move document to trash', (ctx, x) => trashDocument(x!, d.id, ctx))
          toast(`Moved “${name}” to the trash`, { action: { label: 'Undo', run: () => undo() } })
        },
      },
    ]
  }

  const railItem = (
    key: string,
    active: boolean,
    icon: ReactNode,
    label: string,
    count: number | null,
    onClick: () => void,
    drop?: Place,
  ) => (
    <li key={key}>
      <button
        type="button"
        className={styles.railItem}
        aria-current={active ? 'page' : undefined}
        onClick={onClick}
        {...(drop ? dropTarget(drop) : {})}
      >
        {icon}
        <span className={styles.railLabel}>{label}</span>
        {count !== null && count > 0 && <span className={styles.railCount}>{count}</span>}
      </button>
    </li>
  )

  const counts: Record<Exclude<View, 'place' | 'progress'>, number> = {
    recent: Math.min(24, normal.length),
    all: normal.length,
    favourites: normal.filter((d) => d.favorite).length,
    drafts: normal.filter((d) => d.status !== 'done').length,
    archived: documents.filter((d) => d.archived && !d.template).length,
    templates: documents.filter((d) => d.template).length,
  }

  return (
    <div className={styles.dash}>
      <aside className={styles.rail} aria-label="Writing views">
        <Button variant="primary" className={styles.railNew} onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" /> New document
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className={styles.railImport}
          onClick={() => void importDocuments()}
          title="Bring in Word, Markdown, plain text, web page or Fountain files"
        >
          <Upload size={15} aria-hidden="true" /> Import…
        </Button>
        <ul className={styles.railList}>
          {VIEWS.map((v) =>
            railItem(
              v.view,
              view === v.view && !tag,
              <v.icon size={15} aria-hidden="true" />,
              v.label,
              counts[v.view as Exclude<View, 'place' | 'progress'>],
              () =>
                go({
                  view: v.view === 'recent' ? null : v.view,
                  place: null,
                  folder: null,
                  tag: null,
                }),
            ),
          )}
          {railItem(
            'progress',
            view === 'progress',
            <ChartColumn size={15} aria-hidden="true" />,
            'Progress',
            null,
            () => go({ view: 'progress', place: null, folder: null, tag: null }),
          )}
        </ul>
        <h2 className={styles.railHead}>Places</h2>
        <ul className={styles.railList}>
          {railItem(
            STANDALONE,
            view === 'place' && !place.projectId && !tag,
            <FileText size={15} aria-hidden="true" />,
            'On their own',
            normal.filter((d) => !d.projectId).length,
            () => go({ view: 'place', place: null, folder: null, tag: null }),
            { projectId: null, parentId: null },
          )}
          {projects.map((p) =>
            railItem(
              p.id,
              view === 'place' && place.projectId === p.id && !tag,
              p.entryId ? (
                <FolderKanban size={15} aria-hidden="true" />
              ) : (
                <Folder size={15} aria-hidden="true" />
              ),
              p.title || 'Untitled project',
              normal.filter((d) => d.projectId === p.id).length,
              () => go({ view: 'place', place: p.id, folder: null, tag: null }),
              { projectId: p.id, parentId: null },
            ),
          )}
        </ul>
        {tags.length > 0 && (
          <>
            <h2 className={styles.railHead}>Tags</h2>
            <div className={styles.railTags}>
              {tags.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  className={styles.tagChip}
                  aria-pressed={tag === t.tag}
                  onClick={() =>
                    go({
                      tag: tag === t.tag ? null : t.tag,
                      view: tag === t.tag ? params.get('view') : 'all',
                      place: null,
                      folder: null,
                    })
                  }
                >
                  <Tag size={11} aria-hidden="true" /> {t.tag}
                  <span className={styles.railCount}>{t.count}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <TodayCard
          doc={doc}
          onOpen={() => go({ view: 'progress', place: null, folder: null, tag: null })}
        />
      </aside>

      {view === 'progress' ? (
        <ProgressView doc={doc} />
      ) : (
        <section className={styles.dashMain} aria-label={heading}>
          <header className={styles.dashHead}>
            <div className={styles.dashTitleRow}>
              <nav className={styles.crumbs} aria-label="Where you are">
                <h1 className={styles.homeTitle}>
                  {trail.length ? (
                    <button
                      type="button"
                      className={styles.crumb}
                      onClick={() => go({ folder: null })}
                      {...dropTarget({ projectId: place.projectId, parentId: null })}
                    >
                      {heading}
                    </button>
                  ) : (
                    heading
                  )}
                </h1>
                {trail.map((f, i) => (
                  <span key={f.id} className={styles.crumbStep}>
                    <ChevronRight size={16} aria-hidden="true" />
                    {i < trail.length - 1 ? (
                      <button
                        type="button"
                        className={styles.crumb}
                        onClick={() => go({ folder: f.id })}
                        {...dropTarget({ projectId: place.projectId, parentId: f.id })}
                      >
                        {f.title || 'Untitled folder'}
                      </button>
                    ) : (
                      <span className={styles.crumbHere}>{f.title || 'Untitled folder'}</span>
                    )}
                  </span>
                ))}
                {tag && (
                  <span className={styles.crumbStep}>
                    <ChevronRight size={16} aria-hidden="true" />
                    <span className={styles.crumbHere}>
                      <Tag size={14} aria-hidden="true" /> {tag}
                    </span>
                  </span>
                )}
              </nav>
              <div className={styles.dashActions}>
                {view === 'place' && place.projectId && doc.projects[place.projectId]?.entryId && (
                  // A planning Project's own page: its tasks, status and due date (D78).
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      navigate(`${base}/entry/${doc.projects[place.projectId!]!.entryId}`)
                    }
                  >
                    <FolderKanban size={15} aria-hidden="true" /> Project page
                  </Button>
                )}
                {view === 'place' && (
                  <Button variant="secondary" size="sm" onClick={newFolder}>
                    <FolderPlus size={15} aria-hidden="true" /> New folder
                  </Button>
                )}
              </div>
            </div>
            <p className={styles.homeLede}>
              {view === 'place'
                ? place.projectId
                  ? 'Writing that belongs to this project. Drag a document onto a folder to file it.'
                  : 'Writing that isn’t part of a project. Drag a document onto a folder to file it.'
                : (VIEWS.find((v) => v.view === view)?.hint ?? '')}{' '}
              {list.length > 0 && view !== 'templates' && (
                <span className={styles.dashTotal}>
                  {list.length} {list.length === 1 ? 'document' : 'documents'} ·{' '}
                  {totalWords.toLocaleString()} words
                </span>
              )}
            </p>
            {blank.length > 1 && (view === 'recent' || view === 'all') && !query.trim() && (
              <p className={styles.blankNote}>
                {blank.length} empty “Untitled” documents are here.{' '}
                <button type="button" className={styles.crumb} onClick={clearBlank}>
                  Move them to the trash
                </button>
              </p>
            )}
          </header>

          <div className={styles.dashTools}>
            <label className={styles.homeSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder="Search titles, tags and words…"
                aria-label="Search your writing"
                onChange={(e) => go({ q: e.target.value || null })}
              />
            </label>
            <select
              className={styles.input}
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="recent">{view === 'place' ? 'Your order' : 'Recently opened'}</option>
              <option value="edited">Last written</option>
              <option value="title">Title</option>
              <option value="words">Longest</option>
            </select>
            <div className={styles.layoutToggle} role="radiogroup" aria-label="Show as">
              <button
                type="button"
                role="radio"
                aria-checked={layout === 'grid'}
                aria-label="Cards"
                title="Cards"
                onClick={() => setLayout('grid')}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={layout === 'list'}
                aria-label="List"
                title="List"
                onClick={() => setLayout('list')}
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {view === 'place' && !place.parentId && !query.trim() && manuscript && (
            <Link to={manuscript.to} className={styles.manuscriptCard}>
              <BookOpen size={20} aria-hidden="true" />
              <span>
                <span className={styles.docTitle}>Manuscript</span>
                <span className={styles.docMeta}>
                  {manuscript.written} of {manuscript.scenes} scenes written ·{' '}
                  {manuscript.words.toLocaleString()} words — organised by the story’s outline
                </span>
              </span>
            </Link>
          )}
          {folders.length > 0 && !query.trim() && (
            <ul className={styles.folderRow} aria-label="Folders">
              {folders.map((f) => {
                const inside = live.filter((d) => d.parentId === f.id).length
                return (
                  <li
                    key={f.id}
                    className={styles.folderCard}
                    {...dropTarget({ projectId: f.projectId, parentId: f.id })}
                  >
                    <button
                      type="button"
                      className={styles.folderOpen}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG, f.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => go({ folder: f.id })}
                    >
                      <Folder size={18} aria-hidden="true" />
                      <span className={styles.docTitle}>{f.title || 'Untitled folder'}</span>
                      <span className={styles.docMeta}>
                        {inside ? `${inside} inside` : 'Empty'}
                      </span>
                    </button>
                    <CardMenu items={actionsFor(f)} name={f.title || 'Untitled folder'} />
                  </li>
                )
              })}
            </ul>
          )}

          {list.length === 0 ? (
            <Empty
              hasManuscript={!!manuscript}
              view={view}
              query={query}
              hasAny={normal.length > 0}
              onNew={() => setCreating(true)}
              onFolder={view === 'place' ? newFolder : undefined}
              folders={folders.length}
            />
          ) : layout === 'grid' ? (
            <ul className={styles.docGrid} aria-label="Documents">
              {list.map((d) => (
                <li key={d.id} className={styles.cardWrap}>
                  <DocCard
                    d={d}
                    doc={doc}
                    base={base}
                    snippet={snippets.get(d.id) ?? null}
                    showPlace={view !== 'place'}
                  />
                  <CardMenu items={actionsFor(d)} name={titleOf(doc, d) || 'Untitled'} />
                </li>
              ))}
            </ul>
          ) : (
            <table className={styles.docTable}>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Format</th>
                  <th className={styles.num}>Words</th>
                  <th>Status</th>
                  <th>Written</th>
                  {view !== 'place' && <th>Where</th>}
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {list.map((d) => (
                  <tr
                    key={d.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG, d.id)
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                  >
                    <td>
                      <Link to={`${base}/write/${d.id}`} className={styles.rowTitle}>
                        {d.favorite && (
                          <Star size={12} className={styles.starOn} aria-label="Favourite" />
                        )}
                        {titleOf(doc, d) || 'Untitled'}
                      </Link>
                      {snippets.get(d.id) && (
                        <span className={styles.rowSnippet}>{snippets.get(d.id)}</span>
                      )}
                    </td>
                    <td>
                      <span className={styles.rowKind}>
                        <KindIcon kind={d.kind} size={13} aria-hidden="true" />{' '}
                        {kindInfo(d.kind).label}
                      </span>
                    </td>
                    <td className={styles.num}>{d.words.toLocaleString()}</td>
                    <td>
                      {d.status === 'done'
                        ? 'Done'
                        : d.status === 'revising'
                          ? 'Revising'
                          : 'Drafting'}
                    </td>
                    <td>{ago(d.updatedAt)}</td>
                    {view !== 'place' && <td>{placeName(d.projectId)}</td>}
                    <td>
                      <CardMenu items={actionsFor(d)} name={d.title || 'Untitled'} inline />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <NewDocumentDialog
        open={creating}
        onOpenChange={setCreating}
        place={view === 'place' ? place : undefined}
      />
      {moving && (
        <MoveDialog
          doc={doc}
          item={moving}
          onClose={() => setMoving(null)}
          onMove={(p) => moveInto(moving.id, p)}
        />
      )}
      {renaming && (
        <RenameDialog
          item={renaming}
          onClose={() => setRenaming(null)}
          onRename={(title) =>
            perform('Rename', (ctx, x) => updateDocument(x!, renaming.id, { title }, ctx))
          }
        />
      )}
    </div>
  )
}

function CardMenu({ items, name, inline }: { items: MenuItem[]; name: string; inline?: boolean }) {
  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          className={inline ? styles.rowMenu : styles.cardMenu}
          aria-label={`Options for ${name}`}
        >
          <Ellipsis size={16} />
        </button>
      }
      items={items}
    />
  )
}

function DocCard({
  d,
  doc,
  base,
  snippet,
  showPlace,
}: {
  d: WritingDoc
  doc: SpaceDoc
  base: string
  snippet: string | null
  showPlace: boolean
}) {
  const info = kindInfo(d.kind)
  const project = d.projectId ? doc.projects[d.projectId] : undefined
  const folder = d.parentId ? doc.documents[d.parentId] : undefined
  const text = snippet ?? toPlainText(d.content).replace(/\s+/g, ' ').trim().slice(0, 160)
  return (
    <Link
      to={`${base}/write/${d.id}`}
      className={styles.docCard}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG, d.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <span className={styles.docKind}>
        <KindIcon kind={d.kind} size={13} aria-hidden="true" /> {info.label}
        {d.favorite && <Star size={12} className={styles.starOn} aria-label="Favourite" />}
        {d.status === 'done' && <span className={styles.doneBadge}>Done</span>}
      </span>
      <span className={styles.docTitle}>{titleOf(doc, d) || 'Untitled'}</span>
      <span className={styles.docSnippet} data-match={snippet ? '' : undefined}>
        {text || 'Empty'}
      </span>
      {d.tags?.length ? (
        <span className={styles.docTags}>
          {d.tags.slice(0, 3).map((t) => (
            <span key={t} className={styles.docTag}>
              {t}
            </span>
          ))}
        </span>
      ) : null}
      <span className={styles.docMeta}>
        {d.template
          ? 'Template'
          : `${d.words.toLocaleString()} ${d.words === 1 ? 'word' : 'words'}`}{' '}
        · {ago(d.updatedAt)}
        {showPlace &&
          (project || folder) &&
          ` · ${[project?.title || (project ? 'Untitled' : ''), folder?.title].filter(Boolean).join(' › ')}`}
      </span>
    </Link>
  )
}

function Empty({
  hasManuscript,
  view,
  query,
  hasAny,
  onNew,
  onFolder,
  folders,
}: {
  hasManuscript?: boolean
  view: View
  query: string
  hasAny: boolean
  onNew: () => void
  onFolder?: () => void
  folders: number
}) {
  if (query.trim()) return <p className={styles.homeLede}>Nothing matches “{query}”.</p>
  if (view === 'place' && folders > 0) return null
  if (view === 'place' && hasManuscript)
    return (
      <p className={styles.homeLede}>
        The story’s other writing — a synopsis, notes, research, a query letter — goes here, beside
        its manuscript.{' '}
        <button type="button" className={styles.crumb} onClick={onNew}>
          New document
        </button>
      </p>
    )
  const text: Record<View, string> = {
    recent: hasAny
      ? 'Nothing opened lately.'
      : 'Nothing written here yet. Start a document — choose what kind it is, and it’s set up for you.',
    all: 'Nothing written here yet.',
    favourites: 'Star a document (☆ at the top of it, or its ⋯ menu) to keep it here.',
    drafts: 'Nothing in progress — everything is marked done.',
    archived:
      'Archive finished or old documents to keep the other lists tidy. They stay searchable here.',
    templates: 'Save any document as a template (its ⋯ menu) to start new ones from it.',
    place: 'Nothing here yet.',
    progress: '',
  }
  return (
    <div className={styles.homeEmpty}>
      <FileText size={28} aria-hidden="true" />
      <p>{text[view]}</p>
      {(view === 'recent' || view === 'all' || view === 'place') && (
        <div className={styles.emptyActions}>
          <Button variant="primary" onClick={onNew}>
            <Plus size={16} aria-hidden="true" /> New document
          </Button>
          {onFolder && (
            <Button variant="secondary" onClick={onFolder}>
              <FolderPlus size={16} aria-hidden="true" /> New folder
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** Move a document or folder to another folder or project. */
function MoveDialog({
  doc,
  item,
  onClose,
  onMove,
}: {
  doc: SpaceDoc
  item: WritingDoc
  onClose: () => void
  onMove: (p: Place) => void
}) {
  const [projectId, setProjectId] = useState<ID | ''>(item.projectId ?? '')
  const [parentId, setParentId] = useState<ID | ''>(item.parentId ?? '')
  const projects = writingProjects(doc)
  // Not into itself or anything inside it.
  const inside = new Set<ID>([item.id])
  for (let grew = true; grew;) {
    grew = false
    for (const d of Object.values(doc.documents))
      if (d.parentId && inside.has(d.parentId) && !inside.has(d.id)) {
        inside.add(d.id)
        grew = true
      }
  }
  const folders = foldersIn(doc, projectId || null).filter((f) => !inside.has(f.id))
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Move “${item.title || 'Untitled'}”`}
      onSubmit={() => {
        onMove({ projectId: projectId || null, parentId: parentId || null })
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Move
          </Button>
        </>
      }
    >
      <label className={styles.field}>
        <span>Place</span>
        <select
          className={styles.input}
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value)
            setParentId('')
          }}
        >
          <option value="">On its own (not in a project)</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title || 'Untitled project'}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field} style={{ marginTop: 'var(--space-3)' }}>
        <span>Folder</span>
        <select
          className={styles.input}
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
        >
          <option value="">Not in a folder</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {'  '.repeat(f.depth)}
              {f.path}
            </option>
          ))}
        </select>
      </label>
    </Dialog>
  )
}

function RenameDialog({
  item,
  onClose,
  onRename,
}: {
  item: WritingDoc
  onClose: () => void
  onRename: (title: string) => void
}) {
  const [title, setTitle] = useState(item.title)
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={item.role === 'folder' ? 'Name this folder' : 'Rename'}
      onSubmit={() => {
        onRename(title.trim())
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={title}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        maxLength={160}
        onChange={(e) => setTitle(e.target.value)}
      />
    </Dialog>
  )
}

/** Choose a kind (or one of your templates) and where it goes, and start writing. */
export function NewDocumentDialog({
  open,
  onOpenChange,
  place,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Start here (the project and folder you're looking at). */
  place?: Place
}) {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [choice, setChoice] = useState<{ kind: WritingKind } | { template: ID }>({ kind: 'novel' })
  // Page setup (D71): a second step, starting from the kind's defaults.
  const [step, setStep] = useState<'kind' | 'setup'>('kind')
  // …and from your defaults for new documents, if you've set any (Settings, P1).
  const startFor = (next: { kind: WritingKind } | { template: ID }) =>
    'kind' in next ? startingSetup(next.kind, loadDocumentDefaults(browserStorage())) : {}
  const [setup, setSetup] = useState<WritingSettings>(() => startFor({ kind: 'novel' }))
  const pick = (next: { kind: WritingKind } | { template: ID }) => {
    setChoice(next)
    setSetup(startFor(next))
  }
  // Each time it opens, start from the defaults as they are now.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setSetup(startFor(choice))
  }
  const [projectId, setProjectId] = useState<ID | ''>(place?.projectId ?? '')
  const projects = writingProjects(doc)
  const templates = liveDocuments(doc).filter((d) => d.template && d.role === 'document')
  const parentId = place && (place.projectId ?? '') === projectId ? place.parentId : null
  // Writing in a story uses the story's page setup (D77).
  const story =
    'kind' in choice
      ? setupStoryOf(doc, { projectId: projectId || null, kind: choice.kind })
      : undefined

  function submit() {
    const where = { projectId: projectId || null, parentId }
    const r = perform('New document', (ctx, d) =>
      'template' in choice
        ? createFromTemplate(d!, choice.template, { title: title.trim(), ...where }, ctx)
        : createDocument(
            d!,
            {
              title: title.trim(),
              kind: choice.kind,
              ...where,
              // Writing in a story follows the story's setup (D77).
              ...(Object.keys(setup).length && !story ? { settings: setup } : {}),
            },
            ctx,
          ),
    )
    if (!r) return
    onOpenChange(false)
    setTitle('')
    setStep('kind')
    setSetup(startFor(choice))
    navigate(`/space/${doc.space.id}/write/${r.document.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === 'setup' && 'kind' in choice
          ? `Set up the page — ${kindInfo(choice.kind).label}`
          : 'New document'
      }
      description={
        step === 'setup'
          ? 'Already set up for this kind of writing. Change anything you like — or later, under Details.'
          : 'Each kind comes set up for that sort of writing; you can change its settings any time.'
      }
      width="lg"
      onSubmit={submit}
      footer={
        step === 'setup' ? (
          <>
            <Button variant="ghost" onClick={() => setStep('kind')}>
              Back
            </Button>
            <Button variant="primary" type="submit">
              Start writing
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {'kind' in choice && !story && (
              <Button variant="secondary" onClick={() => setStep('setup')}>
                Page setup…
              </Button>
            )}
            <Button variant="primary" type="submit">
              Start writing
            </Button>
          </>
        )
      }
    >
      {step === 'setup' && 'kind' in choice ? (
        <>
          <PageSetupFields
            settings={{ ...kindInfo(choice.kind).settings, ...setup }}
            onChange={(c) => setSetup((prev) => ({ ...prev, ...c }))}
            script={isScript(choice.kind)}
          />
          {!isScript(choice.kind) && (
            <div className={styles.field}>
              <span>Open in</span>
              <Segmented
                label="Open in"
                options={[
                  { value: 'continuous', label: 'Continuous view' },
                  { value: 'page', label: 'Page layout view' },
                ]}
                value={setup.view ?? 'continuous'}
                onChange={(view) => setSetup((prev) => ({ ...prev, view }))}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <TextField
            label="Title"
            value={title}
            autoFocus
            maxLength={160}
            placeholder="Untitled"
            onChange={(e) => setTitle(e.target.value)}
          />
          <fieldset className={styles.kinds}>
            <legend className={styles.kindsLegend}>What are you writing?</legend>
            {WRITING_KINDS.map((k) => (
              <label
                key={k.kind}
                className={styles.kindOption}
                data-selected={('kind' in choice && choice.kind === k.kind) || undefined}
              >
                <input
                  type="radio"
                  name="kind"
                  checked={'kind' in choice && choice.kind === k.kind}
                  onChange={() => pick({ kind: k.kind })}
                  className="visually-hidden"
                />
                <KindIcon kind={k.kind} size={18} aria-hidden="true" />
                <span className={styles.kindLabel}>{k.label}</span>
                <span className={styles.kindDesc}>{k.description}</span>
              </label>
            ))}
          </fieldset>
          {templates.length > 0 && (
            <fieldset className={styles.kinds}>
              <legend className={styles.kindsLegend}>Or start from one of your templates</legend>
              {templates.map((t) => (
                <label
                  key={t.id}
                  className={styles.kindOption}
                  data-selected={('template' in choice && choice.template === t.id) || undefined}
                >
                  <input
                    type="radio"
                    name="kind"
                    checked={'template' in choice && choice.template === t.id}
                    onChange={() => pick({ template: t.id })}
                    className="visually-hidden"
                  />
                  <LayoutTemplate size={18} aria-hidden="true" />
                  <span className={styles.kindLabel}>{t.title || 'Untitled template'}</span>
                  <span className={styles.kindDesc}>
                    {kindInfo(t.kind).label}
                    {t.words ? ` · ${t.words.toLocaleString()} words` : ''}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {projects.length > 0 && (
            <label className={styles.field}>
              <span>Where</span>
              <select
                className={styles.input}
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">On its own (not in a project)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    In {p.title || 'Untitled'}
                  </option>
                ))}
              </select>
              {story && (
                <span className={styles.panelHint}>
                  Uses “{story.title || 'Untitled'}”’s page setup, like the rest of its writing.
                </span>
              )}
            </label>
          )}
        </>
      )}
    </Dialog>
  )
}
