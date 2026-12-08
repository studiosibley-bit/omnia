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
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { ID, RichContent, WritingDoc, WritingSettings } from '../../../core/model/types'
import { markSceneDrafted } from '../../../core/manuscript'
import { countWords } from '../../../core/richText'
import { logWords } from '../../../core/writingStats'
import { isScript, markOpened, setContent, settingsOf } from '../../../core/writing'
import { useActions, useWorkspaceStore } from '../../../state/react'
import { toast } from '../../../ui/toast'
import { fontStack, marginsOf, pageSize, PX_PER_INCH } from '../../../core/pageSetup'
import { Paged, pagedKey, type PageLayout } from './paged'
import { getPageZoom, setPageZoom, usePageZoom } from './zoom'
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
  prepare,
  settings,
  embedded = false,
  label,
}: {
  document: WritingDoc
  /** How it's set up, with its story's page setup filled in (D77); its own otherwise. */
  settings?: WritingSettings
  extensions: AnyExtension[]
  /** Adjust stored words to fit this editor (prose opened as a script becomes script lines). */
  prepare?: (content: RichContent | null) => RichContent | null
  /** The editor, once it exists (and null when it goes). */
  onReady?: (editor: Editor | null) => void
  className?: string
  style?: CSSProperties
  /**
   * One of many editors on a page (the Manuscript tab's Write mode, D110): opening it
   * isn't "opening the document" (no Recent entry, no version kept for coming back),
   * since scenes open just by being scrolled past.
   */
  embedded?: boolean
  /** What screen readers call it (the document's title, otherwise). */
  label?: string
}) {
  const { perform, keepRevision, listRevisions } = useActions()
  const store = useWorkspaceStore()
  const dirty = useRef(false)
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firstChangeAt = useRef(0)
  /** Words pasted or dropped in since the last save (not counted as written, audit W5). */
  const pasted = useRef(0)
  const lastVersionAt = useRef(Date.now())
  const id = d.id

  // Writing saved in local storage at the last moment, newer than what's stored: use it.
  const rescue = useRef<Rescue | null>(null)
  if (rescue.current === null) {
    const r = readRescue(id)
    rescue.current = r && r.at > d.updatedAt ? r : { at: 0, content: null as never }
  }
  const recovered = rescue.current.at > 0

  // The page layout view (D71): the pages' size and margins, read by the Paged extension.
  const s = settings ?? settingsOf(d)
  const script = isScript(d.kind)
  const paged = !script && s.view === 'page'
  const page = pageSize(s)
  const margins = marginsOf(s)
  const px = (inches: number) => Math.round(inches * PX_PER_INCH)
  const layout: PageLayout | null = paged
    ? {
        height: px(page.height),
        top: px(margins.top),
        bottom: px(margins.bottom),
        left: px(margins.left),
        right: px(margins.right),
        header: s.header?.trim() ?? '',
        footer: s.footer?.trim() ?? '',
        pageNumbers: !!s.pageNumbers,
      }
    : null
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const layoutKey = JSON.stringify(layout)

  const editor = useEditor(
    {
      extensions: script
        ? extensions
        : [...extensions, Paged.configure({ layout: () => layoutRef.current })],
      content:
        (prepare
          ? prepare(recovered ? rescue.current.content : d.content)
          : recovered
            ? rescue.current.content
            : d.content) ?? undefined,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: 'doc-prose',
          spellcheck: 'true',
          'aria-label': label || d.title || 'Document',
        },
      },
      onUpdate: ({ transaction: tr }) => {
        dirty.current = true
        // Pasted or dropped words aren't words written today (audit W5): note them so the
        // save can leave them out.
        const how = tr.getMeta('uiEvent') as string | undefined
        if (how === 'paste' || how === 'drop')
          pasted.current += Math.max(
            0,
            countWords(tr.doc.toJSON() as RichContent) -
              countWords(tr.before.toJSON() as RichContent),
          )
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

  // The words as last loaded or saved. Different words in the store came from elsewhere
  // (a find and replace across the story, or undoing one, D111): show those instead, so
  // this editor's next save can't put the old words back.
  const known = useRef<RichContent | null>(d.content)
  useEffect(() => {
    if (!editor) return
    return store.subscribe((state) => {
      const now = state.doc?.documents[id]?.content
      if (!now || now === known.current || editor.isDestroyed) return
      known.current = now
      const { from } = editor.state.selection
      editor.commands.setContent((prepare ? prepare(now) : now) ?? null, { emitUpdate: false })
      dirty.current = false
      editor.commands.setTextSelection(Math.min(from, editor.state.doc.content.size))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, id])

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
    known.current = content
    const skip = pasted.current
    pasted.current = 0
    perform(
      'Write',
      (ctx, doc) => {
        const before = doc!.documents[id]?.words ?? 0
        const patches = setContent(doc!, id, content, ctx)
        // A scene's writing (D69): an idea scene with words becomes "drafted".
        const words = (patches[0]?.after as { words?: number } | null)?.words ?? 0
        return [
          ...patches,
          ...markSceneDrafted(doc!, id, words, ctx),
          // Today's words (D72): what this save added, less anything pasted in (W5).
          ...(d.template ? [] : logWords(doc!, words - before - skip, ctx, d.projectId)),
        ]
      },
      { record: false },
    )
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
    if (!embedded)
      perform('Open document', (ctx, doc) => markOpened(doc!, id, ctx), {
        record: false,
      })
    if (!embedded && d.words > 0 && Date.now() - d.updatedAt > SESSION)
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

  // Settings changed (view, paper, margins, header…): lay the pages out again.
  useEffect(() => {
    if (!editor || editor.isDestroyed || script) return
    editor.view.dispatch(
      editor.state.tr.setMeta(pagedKey, 'refresh').setMeta('addToHistory', false),
    )
  }, [editor, layoutKey, script, s.font, s.size, s.lineHeight, s.paragraphSpacing, s.indent])

  // A page wider than the writing area shrinks to fit (it's only drawn smaller; nothing reflows).
  const frame = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, height: 0, room: 0 })
  const pageWidth = px(page.width)
  useLayoutEffect(() => {
    const el = frame.current
    if (!paged || !el) return
    const prose = el.querySelector<HTMLElement>('.doc-prose')
    const update = () => {
      const room = el.clientWidth - 32
      const scale = room > 0 && room < pageWidth ? room / pageWidth : 1
      const height = prose?.offsetHeight ?? 0
      setFit((f) =>
        Math.abs(f.scale - scale) < 0.001 && f.height === height && f.room === room
          ? f
          : { scale, height, room },
      )
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    if (prose) ro.observe(prose)
    return () => ro.disconnect()
  }, [paged, pageWidth, editor])

  // Pinch (or ⌘/Ctrl + scroll) over the pages zooms only the pages, around the pointer.
  const zoom = usePageZoom()
  const scale = fit.scale * zoom
  const anchor = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  useEffect(() => {
    const el = frame.current
    if (!paged || !el) return
    const zoomAt = (next: number, x: number, y: number) => {
      const prose = el.querySelector<HTMLElement>('.doc-prose')
      if (prose) {
        const r = prose.getBoundingClientRect()
        const now = r.width / (prose.offsetWidth || 1) || 1
        anchor.current = { x, y, px: (x - r.left) / now, py: (y - r.top) / now }
      }
      setPageZoom(next)
    }
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      // Trackpad pinches send small steps; a mouse wheel sends big ones.
      const step = Math.max(-40, Math.min(40, e.deltaY))
      zoomAt(getPageZoom() * Math.exp(-step * 0.01), e.clientX, e.clientY)
    }
    // Safari and the Mac app send pinches as gesture events.
    type Gesture = UIEvent & { scale: number; clientX: number; clientY: number }
    let start = 1
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      start = getPageZoom()
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      const g = e as Gesture
      zoomAt(start * g.scale, g.clientX, g.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', onGestureStart)
    el.addEventListener('gesturechange', onGestureChange)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', onGestureStart)
      el.removeEventListener('gesturechange', onGestureChange)
    }
  }, [paged])

  // Keep the spot under the pointer where it was.
  useLayoutEffect(() => {
    const a = anchor.current
    const el = frame.current
    anchor.current = null
    if (!a || !el) return
    const prose = el.querySelector<HTMLElement>('.doc-prose')
    if (!prose) return
    const r = prose.getBoundingClientRect()
    el.scrollLeft += r.left + a.px * scale - a.x
    const scroller = scrollParent(el)
    if (scroller) scroller.scrollTop += r.top + a.py * scale - a.y
  }, [scale])

  // Switching between page and regular view keeps your place (audit W2): the text at the top of
  // the screen is noted as you scroll, and brought back to the top after the switch.
  const place = useRef<number | null>(null)
  const switching = useRef(false)
  useEffect(() => {
    const el = frame.current
    const scroller = el && scrollParent(el)
    if (!editor || !scroller || embedded) return
    let raf = 0
    const note = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (switching.current || editor.isDestroyed) return
        const r = editor.view.dom.getBoundingClientRect()
        const top = Math.max(scroller.getBoundingClientRect().top, r.top) + 8
        place.current = editor.view.posAtCoords({ left: r.left + r.width / 2, top })?.pos ?? null
      })
    }
    note()
    scroller.addEventListener('scroll', note, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      scroller.removeEventListener('scroll', note)
    }
  }, [editor, embedded])
  const shown = useRef(paged)
  useLayoutEffect(() => {
    if (shown.current === paged) return
    shown.current = paged
    const el = frame.current
    const scroller = el && scrollParent(el)
    const pos = place.current
    if (!editor || !scroller || pos === null) return
    switching.current = true
    // The new view settles over a few frames (its pages are measured, then drawn smaller to
    // fit): follow the text until it stays put for a few frames, for up to about a second —
    // or until you scroll yourself.
    let raf = 0
    let frames = 0
    let still = 0
    const stop = () => {
      cancelAnimationFrame(raf)
      switching.current = false
      for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
        scroller.removeEventListener(t, stop)
    }
    for (const t of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
      scroller.addEventListener(t, stop, { passive: true })
    const follow = () => {
      raf = requestAnimationFrame(() => {
        if (editor.isDestroyed) return stop()
        const at = Math.min(pos, editor.state.doc.content.size)
        const off = editor.view.coordsAtPos(at).top - scroller.getBoundingClientRect().top - 8
        if (Math.abs(off) > 1) {
          scroller.scrollTop += off
          still = 0
        } else still++
        if (still >= 5 || ++frames >= 60) stop()
        else follow()
      })
    }
    follow()
    return stop
  }, [paged, editor])

  // Zoomed past the writing area's width, the pages scroll sideways within it.
  const wide = paged && pageWidth * scale > fit.room + 1

  return (
    <div
      ref={frame}
      className={styles.canvasFrame}
      data-view={paged ? 'page' : 'continuous'}
      data-wide={wide || undefined}
      style={
        paged && scale !== 1
          ? ({ '--page-scale': scale, height: fit.height * scale + 48 } as CSSProperties)
          : undefined
      }
    >
      <EditorContent
        editor={editor}
        className={[styles.canvas, className].filter(Boolean).join(' ')}
        data-font={s.font}
        data-width={s.width}
        data-view={paged ? 'page' : 'continuous'}
        data-indent={s.indent || undefined}
        data-script={script || undefined}
        data-scene-numbers={(script && s.sceneNumbers) || undefined}
        style={
          {
            '--doc-size': `${s.size ?? 12}pt`,
            '--doc-leading': s.lineHeight ?? 1.6,
            '--doc-para': s.paragraphSpacing ?? 0.6,
            ...(script ? {} : { '--doc-font': fontStack(s.font) }),
            ...(paged
              ? {
                  '--page-w': `${pageWidth}px`,
                  '--page-h': `${px(page.height)}px`,
                  '--page-mt': `${px(margins.top)}px`,
                  '--page-mr': `${px(margins.right)}px`,
                  '--page-ml': `${px(margins.left)}px`,
                }
              : {}),
            ...(wide ? { width: `${pageWidth * scale + 32}px` } : {}),
            ...style,
          } as CSSProperties
        }
      />
    </div>
  )
}

/** The nearest box around an element that scrolls up and down. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement
  return p
}
