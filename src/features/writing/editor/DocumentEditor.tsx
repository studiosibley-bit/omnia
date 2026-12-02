/**
 * The writing canvas (D67): a Tiptap editor for one document, with reliable
 * autosave.
 *
 * Saving: half a second after you pause (and at least every few seconds while
 * you type non-stop), and straight away when you leave the page, switch
 * windows or close the app. In case the app closes before that save lands, a
 * rescue copy is written to local storage at the last moment and offered back
 * the next time the document opens. The editor keeps its own undo for typing.
 */
import type { AnyExtension, Editor } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef, type CSSProperties } from 'react'
import type { ID, RichContent, WritingDoc } from '../../../core/model/types'
import { markOpened, setContent, settingsOf } from '../../../core/writing'
import { useActions, useWorkspaceStore } from '../../../state/react'
import { toast } from '../../../ui/toast'
import styles from '../Writing.module.css'

const PAUSE = 500
const MAX_WAIT = 4000
/** A version is kept automatically after this long writing (and when you come back after a break). */
const SESSION = 20 * 60_000

const rescueKey = (id: ID) => `studio.unsaved.${id}`

type Rescue = { at: number; content: RichContent }

function readRescue(id: ID): Rescue | null {
  try {
    const raw = localStorage.getItem(rescueKey(id))
    return raw ? (JSON.parse(raw) as Rescue) : null
  } catch {
    return null
  }
}

export function DocumentEditor({
  document: d,
  extensions,
  onReady,
  className,
  style,
}: {
  document: WritingDoc
  extensions: AnyExtension[]
  /** The editor, once it exists (and null when it goes). */
  onReady?: (editor: Editor | null) => void
  className?: string
  style?: CSSProperties
}) {
  const { perform, keepRevision, listRevisions } = useActions()
  const store = useWorkspaceStore()
  const dirty = useRef(false)
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firstChangeAt = useRef(0)
  const lastVersionAt = useRef(Date.now())
  const id = d.id

  // Writing saved in local storage at the last moment, newer than what's stored: use it.
  const rescue = useRef<Rescue | null>(null)
  if (rescue.current === null) {
    const r = readRescue(id)
    rescue.current = r && r.at > d.updatedAt ? r : { at: 0, content: null as never }
  }
  const recovered = rescue.current.at > 0

  const editor = useEditor(
    {
      extensions,
      content: recovered ? rescue.current.content : (d.content ?? undefined),
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: 'doc-prose',
          spellcheck: 'true',
          'aria-label': d.title || 'Document',
        },
      },
      onUpdate: () => {
        dirty.current = true
        const now = Date.now()
        if (!firstChangeAt.current) firstChangeAt.current = now
        if (pauseTimer.current) clearTimeout(pauseTimer.current)
        // Save after a pause, but never let non-stop typing go unsaved for long.
        const wait = now - firstChangeAt.current > MAX_WAIT ? 0 : PAUSE
        pauseTimer.current = setTimeout(save, wait)
      },
    },
    [id],
  )

  /** Put the words in the store (which writes them to disk shortly after). */
  function save() {
    if (pauseTimer.current) {
      clearTimeout(pauseTimer.current)
      pauseTimer.current = null
    }
    if (!dirty.current || !editor || editor.isDestroyed) return
    dirty.current = false
    firstChangeAt.current = 0
    const content = editor.getJSON() as RichContent
    perform('Write', (ctx, doc) => setContent(doc!, id, content, ctx), { record: false })
    if (Date.now() - lastVersionAt.current > SESSION) {
      lastVersionAt.current = Date.now()
      void keepRevision(id, { auto: true })
    }
  }

  /** Save and write to disk now; clear the rescue copy once it's safely stored. */
  async function saveNow() {
    save()
    await store.getState().flush()
    try {
      localStorage.removeItem(rescueKey(id))
    } catch {
      /* storage blocked: nothing to clear */
    }
  }

  /** Last moment before the page goes away: keep a rescue copy synchronously. */
  function writeRescue() {
    if (!editor || editor.isDestroyed) return
    const unsaved = dirty.current || store.getState().save.status !== 'saved'
    if (!unsaved) return
    try {
      localStorage.setItem(
        rescueKey(id),
        JSON.stringify({ at: Date.now(), content: editor.getJSON() } satisfies Rescue),
      )
    } catch {
      /* storage full or blocked: the regular save is still on its way */
    }
    save()
    void store.getState().flush()
  }

  useEffect(() => {
    onReady?.(editor)
    return () => onReady?.(null)
  }, [editor, onReady])

  useEffect(() => {
    if (!editor) return
    // Opening: note it for Recent; keep a version if coming back after a break.
    perform('Open document', (ctx, doc) => markOpened(doc!, id, ctx), {
      record: false,
    })
    if (d.words > 0 && Date.now() - d.updatedAt > SESSION)
      void listRevisions(id).then((revs) => {
        if (!revs[0] || revs[0].createdAt < d.updatedAt) void keepRevision(id, { auto: true })
      })
    if (recovered) {
      dirty.current = true
      void saveNow()
      toast('Recovered writing that hadn’t finished saving when the app closed.')
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') writeRescue()
    }
    window.addEventListener('pagehide', writeRescue)
    window.addEventListener('beforeunload', writeRescue)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', writeRescue)
      window.removeEventListener('beforeunload', writeRescue)
      document.removeEventListener('visibilitychange', onHide)
      // Leaving the document (another page, another document): save it now.
      void saveNow()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // Saves on blur too (clicking into the toolbar or sidebar).
  useEffect(() => {
    if (!editor) return
    const onBlur = () => save()
    editor.on('blur', onBlur)
    return () => {
      editor.off('blur', onBlur)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  const s = settingsOf(d)
  return (
    <EditorContent
      editor={editor}
      className={[styles.canvas, className].filter(Boolean).join(' ')}
      data-font={s.font}
      data-width={s.width}
      data-indent={s.indent || undefined}
      style={
        {
          '--doc-size': `${s.size ?? 12}pt`,
          '--doc-leading': s.lineHeight ?? 1.6,
          ...style,
        } as CSSProperties
      }
    />
  )
}
