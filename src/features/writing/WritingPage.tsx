/**
 * One document in the Writing Studio (D67):
 *
 *   [‹ Writing]  Title · kind                  [Focus] [Full screen] [Panel] […]
 *   [formatting toolbar]
 *   [documents] |      the page      | [outline · details · history]
 *   [words · goal · saved]
 *
 * The side columns fold away; Focus hides everything but the page (Esc
 * leaves), and Full screen fills the display.
 */
import type { Editor } from '@tiptap/core'
import {
  browserStorage,
  loadFocusOptions,
  saveFocusOptions,
  type FocusOptions,
} from '../../app/preferences'
import { useTypewriter } from './editor/focusAids'
import {
  AlignVerticalJustifyCenter,
  ChevronLeft,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Focus,
  ListTree,
  Folder,
  PanelLeft,
  PanelRight,
  Rows3,
  Pilcrow,
  Plus,
  Printer,
  Star,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID, WritingDoc } from '../../core/model/types'
import {
  childrenOf,
  createDocument,
  duplicateDocument,
  kindInfo,
  trashDocument,
  updateDocument,
  isScript,
  pageSetupOf,
} from '../../core/writing'
import { useActions, useWorkspace } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import { NotFound } from '../space/SpaceLayout'
import { DocumentEditor } from './editor/DocumentEditor'
import { ReplaceAcross, type ReplaceStart } from './ReplaceAcross'
import { refreshProduction } from './editor/screenplay'
import { ScriptSuggest, ScriptToolbar, TitlePageCard, TitlePageDialog } from './editor/ScriptTools'
import type { RichContent } from '../../core/model/types'
import { FindBar } from './editor/FindBar'
import { exportDocument, exportFormats } from './exchange'
import { StatusBar } from './editor/StatusBar'
import { MentionCard, MentionSuggest } from './editor/MentionSuggest'
import { Toolbar } from './editor/Toolbar'
import { SidePanel, type PanelTab } from './Panels'
import type { CommentDraft } from './CommentsPanel'
import { StoryOrganizer } from './StoryOrganizer'
import { StoryFlow } from './StoryFlow'
import { useWritingExtensions } from './useWritingExtensions'
import { renameSceneDocument, sceneOf, titleOf } from '../../core/manuscript'
import { namesIn, withCurrentNames } from '../../core/richText'
import { scenesInOrder, unitLabel } from '../../core/plans'
import { useNarrow } from '../../ui/useNarrow'
import styles from './Writing.module.css'

/** Panel choices are remembered per computer. */
function useRemembered<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  return [
    v,
    (next: T) => {
      setV(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* not remembered; fine */
      }
    },
  ]
}

export default function WritingPage() {
  const { docId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const d = doc.documents[docId]
  const base = `/space/${doc.space.id}`
  if (!d || d.deletedAt !== undefined || d.role === 'folder')
    return (
      <NotFound
        title="This document couldn’t be found"
        body="It may have been moved to the trash."
        to={`${base}/write`}
        back="Back to Writing"
      />
    )
  // A script and a prose document use different editors: switching kind starts the right one.
  // The scenes of one story share a page, so moving between them (D128) doesn't start over.
  const kind = isScript(d.kind) ? 'script' : 'prose'
  const key = d.planNodeId && d.projectId ? `story:${d.projectId}:${kind}` : `${d.id}:${kind}`
  return <Writing key={key} doc={doc} document={d} />
}

function Writing({ doc, document: d }: { doc: SpaceDoc; document: WritingDoc }) {
  const { perform, undo, loadImage } = useActions()
  const navigate = useNavigate()
  const base = `/space/${doc.space.id}`
  const [editor, setEditor] = useState<Editor | null>(null)
  const [navOpen, setNavOpen] = useRemembered('studio.write.nav', true)
  const [panelOpen, setPanelOpen] = useRemembered('studio.write.panel', false)
  const [tab, setTab] = useRemembered<PanelTab>('studio.write.tab', 'outline')
  // On a laptop-sized window the documents list and the side panel take turns
  // (audit R2): showing one tucks the other away, so the page keeps its room.
  // What you chose is still remembered for a wider window.
  const narrow = useNarrow('(max-width: 80rem)')
  // On a small window (audit W4) the side panel starts folded away, so the writing keeps its
  // room; its button brings it back while you want it. Wider again, your usual choice returns.
  const small = useNarrow('(max-width: 64rem)')
  const [smallPanel, setSmallPanel] = useState(false)
  const [wasSmall, setWasSmall] = useState(small)
  if (small !== wasSmall) {
    setWasSmall(small)
    setSmallPanel(false)
  }
  const panelWanted = small ? smallPanel : panelOpen
  const [front, setFront] = useState<'nav' | 'panel'>('panel')
  const showNav = navOpen && !(narrow && panelWanted && front === 'panel')
  const showPanel = panelWanted && !(narrow && navOpen && front === 'nav')
  const toggleNav = () => {
    if (showNav) setNavOpen(false)
    else {
      setNavOpen(true)
      setFront('nav')
    }
  }
  const openPanel = useCallback(() => {
    if (small) setSmallPanel(true)
    else setPanelOpen(true)
    setFront('panel')
  }, [setPanelOpen, small])
  const togglePanel = () =>
    showPanel ? (small ? setSmallPanel(false) : setPanelOpen(false)) : openPanel()
  const [find, setFind] = useState(false)
  // Find and replace across the whole story or space (D111), carried on from the find bar.
  const [across, setAcross] = useState<ReplaceStart | null>(null)
  const [focus, setFocus] = useState(false)
  // Focus mode's aids, remembered on this computer (D105).
  const [focusOpts, setFocusOpts] = useState(() => loadFocusOptions(browserStorage()))
  const setFocusOpt = (changes: Partial<FocusOptions>) =>
    setFocusOpts((o) => {
      const next = { ...o, ...changes }
      saveFocusOptions(browserStorage(), next)
      return next
    })
  useTypewriter(editor, focus && focusOpts.typewriter)
  const script = isScript(d.kind)
  // Paper, type, header and footer come from the story when it has one (D77).
  const setup = pageSetupOf(doc, d)
  const [titlePage, setTitlePage] = useState(false)
  const { extensions, prepare } = useWritingExtensions(doc, d, setup)
  const onReady = useCallback((e: Editor | null) => setEditor(e), [])
  // Numbers locked or unlocked, or a revision started, elsewhere: draw them again.
  const productionKey = `${!!setup.numbersLocked}:${setup.revision?.level ?? 0}`
  useEffect(() => {
    if (editor && script) refreshProduction(editor)
  }, [editor, script, productionKey])

  // A comment being written on the selected words (D72), shown in the panel.
  const [draft, setDraft] = useState<CommentDraft | null>(null)
  const startComment = useCallback(() => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    if (empty) {
      toast('Select the words you want to comment on first.')
      return
    }
    setDraft({ from, to, quote: editor.state.doc.textBetween(from, to, ' ', ' ').slice(0, 300) })
    setFocus(false)
    openPanel()
    setTab('comments')
  }, [editor, openPanel, setTab, setDraft])

  // Focus mode hides the app around the page too.
  useEffect(() => {
    const root = document.documentElement
    if (focus) root.dataset.writingFocus = ''
    else delete root.dataset.writingFocus
    return () => {
      delete root.dataset.writingFocus
    }
  }, [focus])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'f' && !e.shiftKey) {
        e.preventDefault()
        setFind(true)
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setFocus((f) => !f)
      } else if (mod && e.altKey && e.code === 'KeyM') {
        e.preventDefault()
        startComment()
      } else if (e.key === 'Escape' && focus && !find) {
        setFocus(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, find, startComment])

  const info = kindInfo(d.kind)
  const project = d.projectId ? doc.projects[d.projectId] : undefined
  // The writing of a scene (or part) of a story (D69): the outline is its organizer.
  const scene = sceneOf(doc, d)
  const sceneNumber = scene
    ? scenesInOrder(scene.plan.outline).find((r) => r.scene.id === scene.node.id)?.number
    : undefined
  const title = scene ? titleOf(doc, d) : d.title
  // A story's scenes in one scroll (D128), unless you'd rather see one at a time.
  const [flowOn, setFlowOn] = useRemembered('studio.write.flow', true)
  const flow = !!scene && !!project && flowOn
  // The scene you've scrolled to, shown in the sidebar (D128).
  const [visible, setVisible] = useState<ID | null>(null)
  const onActive = useCallback(
    (next: WritingDoc, e: Editor | null) => {
      setEditor(e)
      if (next.id !== d.id) navigate(`${base}/write/${next.id}`, { replace: true })
    },
    [d.id, base, navigate],
  )

  return (
    <div
      className={styles.page}
      data-focus={focus || undefined}
      data-typewriter={(focus && focusOpts.typewriter) || undefined}
      data-dim={(focus && focusOpts.dim) || undefined}
    >
      <header className={styles.head}>
        <Link className={styles.back} to={`${base}/write`} title="All writing">
          <ChevronLeft size={16} aria-hidden="true" /> Writing
        </Link>
        {!focus && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={showNav ? 'Hide documents' : 'Show documents'}
            aria-pressed={showNav}
            onClick={toggleNav}
          >
            <PanelLeft size={16} />
          </Button>
        )}
        {/* A heading for screen readers; the name itself is a field (D96). */}
        <h1 className="visually-hidden">
          {title.trim() || (scene ? 'Untitled scene' : 'Untitled')}
        </h1>
        <AutoTextarea
          singleLine
          className={styles.title}
          value={title}
          placeholder={scene ? 'Untitled scene' : 'Untitled'}
          aria-label={scene ? 'Scene title' : 'Document title'}
          onChange={(next) =>
            perform(
              'Rename document',
              (ctx, x) =>
                scene
                  ? renameSceneDocument(x!, d.id, next, ctx)
                  : updateDocument(x!, d.id, { title: next }, ctx),
              { coalesceKey: `doc-title:${d.id}` },
            )
          }
          onEnter={() => editor?.commands.focus('start')}
        />
        <span className={styles.kind}>
          {scene
            ? `${sceneNumber ? `Scene ${sceneNumber}` : unitLabel(scene.plan, scene.node.kind ?? 'scene')} · ${project?.title || 'Untitled story'}`
            : `${info.label}${project ? ` · ${project.title || 'Untitled'}` : ''}`}
        </span>
        {scene && project && (
          <Link
            className={styles.planLink}
            to={`${base}/story/${project.id}?view=outline&scene=${scene.node.id}`}
            title="This scene in the Story Planner: its summary, who’s in it, where, threads…"
          >
            <ListTree size={14} aria-hidden="true" /> Plan
          </Link>
        )}
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label={d.favorite ? 'Remove from favourites' : 'Add to favourites'}
          aria-pressed={!!d.favorite}
          onClick={() =>
            perform('Favourite', (ctx, x) =>
              updateDocument(x!, d.id, { favorite: !d.favorite }, ctx),
            )
          }
        >
          <Star size={16} className={d.favorite ? styles.starOn : undefined} />
        </Button>
        {scene && project && !focus && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Whole story in one scroll"
            aria-pressed={flow}
            title={
              flow
                ? 'Showing the whole story: every scene one after another. Click to see just this scene.'
                : 'Show the whole story: every scene one after another, in one scroll'
            }
            onClick={() => {
              setEditor(null)
              setFlowOn(!flow)
            }}
          >
            <Rows3 size={16} />
          </Button>
        )}
        {!script && !flow && (
          <span
            className={styles.viewToggle}
            title="Continuous: one flowing column, easy to read. Page layout: real pages, with margins, headers, footers and page breaks."
          >
            <Segmented
              label="View"
              options={[
                { value: 'continuous', label: 'Continuous' },
                { value: 'page', label: 'Page layout' },
              ]}
              value={setup.view ?? 'continuous'}
              onChange={(view) =>
                perform(
                  'Change view',
                  (ctx, x) =>
                    updateDocument(
                      x!,
                      d.id,
                      { settings: { ...x!.documents[d.id]?.settings, view } },
                      ctx,
                    ),
                  { record: false },
                )
              }
            />
          </span>
        )}
        {focus && (
          <>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={focusOpts.typewriter}
              title="Keep the line you’re typing in the middle of the screen"
              onClick={() => setFocusOpt({ typewriter: !focusOpts.typewriter })}
            >
              <AlignVerticalJustifyCenter size={15} aria-hidden="true" /> Typewriter
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={focusOpts.dim}
              title="Fade every paragraph but the one you’re writing"
              onClick={() => setFocusOpt({ dim: !focusOpts.dim })}
            >
              <Pilcrow size={15} aria-hidden="true" /> Dim the rest
            </Button>
          </>
        )}
        <Button
          variant={focus ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={focus}
          title="Focus — just the page (⇧⌘F; Esc to leave)"
          onClick={() => setFocus(!focus)}
        >
          <Focus size={15} aria-hidden="true" /> Focus
        </Button>
        {!focus && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={showPanel ? 'Hide panel' : 'Show outline, details and history'}
            aria-pressed={showPanel}
            onClick={togglePanel}
          >
            <PanelRight size={16} />
          </Button>
        )}
        <Menu
          align="end"
          trigger={
            <Button variant="ghost" size="sm" iconOnly aria-label="Document options">
              <Ellipsis size={16} />
            </Button>
          }
          items={[
            ...exportFormats(d.kind).map((f) => ({
              label: f.format === 'print' ? f.label : `Export: ${f.label}`,
              icon: f.format === 'print' ? Printer : Download,
              onSelect: () => {
                // The words as they are on screen, even if the last save is a moment away.
                const content = withCurrentNames(
                  (editor?.getJSON() as RichContent | undefined) ?? d.content,
                  namesIn(doc),
                )
                void exportDocument(
                  { ...d, title, content, settings: setup },
                  f.format,
                  loadImage,
                ).catch(() =>
                  toast('That export didn’t work. Please try again.', { tone: 'error' }),
                )
              },
            })),
            {
              label: 'Duplicate',
              icon: Copy,
              onSelect: () => {
                editor?.commands.blur()
                const r = perform('Duplicate document', (ctx, x) =>
                  duplicateDocument(x!, d.id, ctx),
                )
                if (r) navigate(`${base}/write/${r.document.id}`)
              },
            },
            {
              label: 'Move to trash',
              icon: Trash2,
              danger: true,
              onSelect: () => {
                editor?.commands.blur()
                perform('Move document to trash', (ctx, x) => trashDocument(x!, d.id, ctx))
                navigate(`${base}/write`)
                toast(`Moved “${d.title || 'Untitled'}” to the trash`, {
                  action: { label: 'Undo', run: () => undo() },
                })
              },
            },
          ]}
        />
      </header>

      {editor &&
        !focus &&
        (script ? (
          <ScriptToolbar
            key={`tools:${d.id}`}
            editor={editor}
            document={d}
            settings={setup}
            onFind={() => setFind(true)}
            onTitlePage={() => setTitlePage(true)}
            onComment={startComment}
          />
        ) : (
          <Toolbar
            key={`tools:${d.id}`}
            editor={editor}
            spaceId={doc.space.id}
            onFind={() => setFind(true)}
            onComment={startComment}
          />
        ))}
      {editor && find && (
        <FindBar
          key={`find:${d.id}`}
          editor={editor}
          onClose={() => setFind(false)}
          across={{
            label: project ? 'In the whole story…' : 'In the whole space…',
            open: setAcross,
          }}
        />
      )}
      {across && (
        <ReplaceAcross
          doc={doc}
          storyId={project?.id ?? null}
          start={across}
          onClose={() => setAcross(null)}
        />
      )}

      <div className={styles.body}>
        {showNav &&
          !focus &&
          (scene && project ? (
            <StoryOrganizer
              doc={doc}
              plan={scene.plan}
              storyId={project.id}
              currentNodeId={(flow && visible) || scene.node.id}
            />
          ) : (
            <DocNav doc={doc} current={d} />
          ))}
        <div
          className={styles.scroller}
          onClick={(e) => !flow && e.target === e.currentTarget && editor?.commands.focus('end')}
        >
          {flow && scene && project ? (
            <StoryFlow
              doc={doc}
              plan={scene.plan}
              storyId={project.id}
              current={d}
              script={script}
              onActive={onActive}
              onVisible={setVisible}
              top={
                script && !focus ? (
                  <TitlePageCard document={d} settings={setup} onEdit={() => setTitlePage(true)} />
                ) : undefined
              }
            />
          ) : (
            <>
              {script && !focus && (
                <TitlePageCard document={d} settings={setup} onEdit={() => setTitlePage(true)} />
              )}
              <DocumentEditor
                key={d.id}
                document={d}
                settings={setup}
                extensions={extensions}
                onReady={onReady}
                prepare={prepare}
              />
            </>
          )}
          {script && editor && <ScriptSuggest editor={editor} />}
          {editor && <MentionSuggest editor={editor} />}
          {editor && <MentionCard editor={editor} />}
        </div>
        {showPanel && !focus && (
          <SidePanel
            doc={doc}
            tab={tab}
            onTab={setTab}
            editor={editor}
            document={d}
            draft={draft}
            onDraftDone={() => setDraft(null)}
          />
        )}
      </div>

      {editor && (
        <StatusBar
          key={`status:${d.id}`}
          editor={editor}
          goal={d.goal}
          paged={!script && setup.view === 'page'}
        />
      )}
      {titlePage && (
        <TitlePageDialog document={d} settings={setup} onClose={() => setTitlePage(false)} />
      )}
    </div>
  )
}

/** The documents beside this one: the same project's, or the space's standalone ones. */
function DocNav({ doc, current }: { doc: SpaceDoc; current: WritingDoc }) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const base = `/space/${doc.space.id}`
  const project = current.projectId ? doc.projects[current.projectId] : undefined
  const [open, setOpen] = useState<Set<ID>>(() => {
    const s = new Set<ID>()
    for (let p = current.parentId; p; p = doc.documents[p]?.parentId ?? null) s.add(p)
    return s
  })

  function add() {
    const r = perform('New document', (ctx, x) =>
      createDocument(
        x!,
        { title: '', kind: current.kind, projectId: current.projectId, parentId: current.parentId },
        ctx,
      ),
    )
    if (r) navigate(`${base}/write/${r.document.id}`)
  }

  const rows = (parentId: ID | null, depth: number): React.ReactNode[] =>
    childrenOf(doc, current.projectId, parentId)
      .filter((x) => !x.archived && !x.template)
      .flatMap((x) => {
        const isOpen = open.has(x.id)
        const row =
          x.role === 'folder' ? (
            <li key={x.id}>
              <button
                type="button"
                className={styles.navRow}
                style={{ paddingLeft: `${0.5 + depth}rem` }}
                aria-expanded={isOpen}
                onClick={() =>
                  setOpen((s) => {
                    const n = new Set(s)
                    if (n.has(x.id)) n.delete(x.id)
                    else n.add(x.id)
                    return n
                  })
                }
              >
                <Folder size={14} aria-hidden="true" />
                <span className={styles.navTitle}>{x.title || 'Untitled folder'}</span>
              </button>
            </li>
          ) : (
            <li key={x.id}>
              <NavLink
                to={`${base}/write/${x.id}`}
                className={styles.navRow}
                style={{ paddingLeft: `${0.5 + depth}rem` }}
              >
                <FileText size={14} aria-hidden="true" />
                <span className={styles.navTitle}>{x.title || 'Untitled'}</span>
                <span className={styles.navWords}>{x.words ? x.words.toLocaleString() : ''}</span>
              </NavLink>
            </li>
          )
        return x.role === 'folder' && isOpen ? [row, ...rows(x.id, depth + 1)] : [row]
      })

  return (
    <nav className={styles.nav} aria-label="Documents">
      <div className={styles.navHead}>
        <span>{project ? project.title || 'Untitled' : 'Documents'}</span>
        <Button size="sm" variant="ghost" iconOnly aria-label="New document here" onClick={add}>
          <Plus size={14} />
        </Button>
      </div>
      <ul className={styles.navList}>{rows(null, 0)}</ul>
    </nav>
  )
}
