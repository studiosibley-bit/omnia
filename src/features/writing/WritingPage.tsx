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
  ChevronLeft,
  Copy,
  Ellipsis,
  FileText,
  Focus,
  Folder,
  PanelLeft,
  PanelRight,
  Plus,
  Star,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
} from '../../core/writing'
import { useActions, useWorkspace } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { NotFound } from '../space/SpaceLayout'
import { DocumentEditor } from './editor/DocumentEditor'
import { documentExtensions } from './editor/extensions'
import { FindBar } from './editor/FindBar'
import { StatusBar } from './editor/StatusBar'
import { Toolbar } from './editor/Toolbar'
import { SidePanel, type PanelTab } from './Panels'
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
  return <Writing key={d.id} doc={doc} document={d} />
}

function Writing({ doc, document: d }: { doc: SpaceDoc; document: WritingDoc }) {
  const { perform, undo } = useActions()
  const navigate = useNavigate()
  const base = `/space/${doc.space.id}`
  const [editor, setEditor] = useState<Editor | null>(null)
  const [navOpen, setNavOpen] = useRemembered('studio.write.nav', true)
  const [panelOpen, setPanelOpen] = useRemembered('studio.write.panel', false)
  const [tab, setTab] = useRemembered<PanelTab>('studio.write.tab', 'outline')
  const [find, setFind] = useState(false)
  const [focus, setFocus] = useState(false)
  const extensions = useMemo(() => documentExtensions(kindInfo(d.kind).placeholder), [d.kind])
  const onReady = useCallback((e: Editor | null) => setEditor(e), [])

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
      } else if (e.key === 'Escape' && focus && !find) {
        setFocus(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, find])

  const info = kindInfo(d.kind)
  const project = d.projectId ? doc.projects[d.projectId] : undefined

  return (
    <div className={styles.page} data-focus={focus || undefined}>
      <header className={styles.head}>
        <Link className={styles.back} to={`${base}/write`} title="All writing">
          <ChevronLeft size={16} aria-hidden="true" /> Writing
        </Link>
        {!focus && (
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label={navOpen ? 'Hide documents' : 'Show documents'}
            aria-pressed={navOpen}
            onClick={() => setNavOpen(!navOpen)}
          >
            <PanelLeft size={16} />
          </Button>
        )}
        <AutoTextarea
          singleLine
          className={styles.title}
          value={d.title}
          placeholder="Untitled"
          aria-label="Document title"
          onChange={(title) =>
            perform('Rename document', (ctx, x) => updateDocument(x!, d.id, { title }, ctx), {
              coalesceKey: `doc-title:${d.id}`,
            })
          }
          onEnter={() => editor?.commands.focus('start')}
        />
        <span className={styles.kind}>
          {info.label}
          {project && ` · ${project.title || 'Untitled'}`}
        </span>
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
            aria-label={panelOpen ? 'Hide panel' : 'Show outline, details and history'}
            aria-pressed={panelOpen}
            onClick={() => setPanelOpen(!panelOpen)}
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

      {editor && !focus && (
        <Toolbar editor={editor} spaceId={doc.space.id} onFind={() => setFind(true)} />
      )}
      {editor && find && <FindBar editor={editor} onClose={() => setFind(false)} />}

      <div className={styles.body}>
        {navOpen && !focus && <DocNav doc={doc} current={d} />}
        <div
          className={styles.scroller}
          onClick={(e) => e.target === e.currentTarget && editor?.commands.focus('end')}
        >
          <DocumentEditor document={d} extensions={extensions} onReady={onReady} />
        </div>
        {panelOpen && !focus && <SidePanel tab={tab} onTab={setTab} editor={editor} document={d} />}
      </div>

      {editor && <StatusBar editor={editor} goal={d.goal} />}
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
