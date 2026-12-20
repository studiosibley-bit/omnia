/**
 * The whole story in one scroll (D128): every scene of a story, one after another, in
 * the Writing Studio — prose or screenplay. Each scene is still its own document (its
 * own versions, comments and word count); you just don't have to open them one by one.
 *
 * Only scenes near the screen get an editor; the rest show their words exactly as the
 * editor draws them (same markup, same styles), so nothing jumps as you scroll. The
 * scene you're writing in is "the" document: the toolbar, side panel, title and address
 * follow it. Clicking a scene in the sidebar scrolls here instead of opening a new page.
 */
import type { Editor } from '@tiptap/core'
import { PenLine } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { ensureSceneDocument, sceneDocuments } from '../../core/manuscript'
import { readText } from '../../core/mentions'
import type { ID, StoryPlan, WritingDoc } from '../../core/model/types'
import { scenesInOrder } from '../../core/plans'
import { changedLines, storyLabels } from '../../core/production'
import { toHtml } from '../../core/richText'
import { continuedCues, scriptLines } from '../../core/screenplay'
import { pageSetupOf } from '../../core/writing'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { atEdge } from './editor/atEdge'
import { DocumentEditor } from './editor/DocumentEditor'
import { useWritingExtensions } from './useWritingExtensions'
import styles from './Writing.module.css'

/** How far beyond the screen a scene gets its editor (screens, either way). */
const NEAR = '150% 0px'

export function StoryFlow({
  doc,
  plan,
  storyId,
  current,
  script,
  top,
  onActive,
  onVisible,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  storyId: ID
  /** The scene document being written (from the address). */
  current: WritingDoc
  script: boolean
  /** Shown above the first scene (a script's title page). */
  top?: React.ReactNode
  /** The scene you're now writing in, and its editor (null when it goes). */
  onActive: (d: WritingDoc, editor: Editor | null) => void
  /** The scene you've scrolled to (the one near the top of the page), as it changes. */
  onVisible?: (sceneId: ID) => void
}) {
  const { perform } = useActions()
  const refs = useMemo(() => scenesInOrder(plan.outline), [plan.outline])
  const docs = sceneDocuments(doc)
  const setup = pageSetupOf(doc, current)
  const locked = !!setup.numbersLocked
  const revision = setup.revision?.level ?? 0
  // Scene numbers across the whole story, for the scenes drawn without an editor.
  const labels = script
    ? storyLabels(
        refs.map((r) => docs.get(r.scene.id)?.content ?? null),
        locked,
      )
    : []

  // Which scenes are near the screen.
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState<Set<ID>>(() => new Set([current.planNodeId ?? '']))
  useEffect(() => {
    const el = box.current
    if (!el) return
    const scroller = scrollParent(el)
    const io = new IntersectionObserver(
      (entries) =>
        setNear((was) => {
          const next = new Set(was)
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.scene!
            if (e.isIntersecting) next.add(id)
            else next.delete(id)
          }
          return next.size === was.size && [...next].every((x) => was.has(x)) ? was : next
        }),
      { root: scroller, rootMargin: NEAR },
    )
    for (const s of el.querySelectorAll<HTMLElement>('[data-scene]')) io.observe(s)
    return () => io.disconnect()
  }, [refs.length])

  // Where you are as you scroll: the last scene starting above a line just below the top
  // of the page (less than the shortest scene, so one not written yet still gets its turn).
  // Told only when it changes.
  const visibleRef = useRef(onVisible)
  useEffect(() => {
    visibleRef.current = onVisible
  })
  useEffect(() => {
    const el = box.current
    const scroller = el && scrollParent(el)
    if (!el || !scroller) return
    let shown: string | null = null
    const look = () => {
      const r = scroller.getBoundingClientRect()
      const line = r.top + Math.min(r.height / 4, 72)
      let at: string | null = null
      for (const sec of el.querySelectorAll<HTMLElement>('[data-scene]')) {
        if (sec.getBoundingClientRect().top <= line) at = sec.dataset.scene!
        else break
      }
      // Above the first scene (the title page): the first scene.
      at ??= el.querySelector<HTMLElement>('[data-scene]')?.dataset.scene ?? null
      // Scrolled to the very end: the last scene, even if it's too short to reach the line.
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        const all = el.querySelectorAll<HTMLElement>('[data-scene]')
        at = all[all.length - 1]?.dataset.scene ?? at
      }
      if (at && at !== shown) {
        shown = at
        visibleRef.current?.(at)
      }
    }
    look()
    scroller.addEventListener('scroll', look, { passive: true })
    // Scenes fill in (and grow as you write) without a scroll: look again then too.
    const ro = new ResizeObserver(look)
    ro.observe(el)
    return () => {
      scroller.removeEventListener('scroll', look)
      ro.disconnect()
    }
  }, [refs.length])

  // The editors there are, by scene; and the scene you're writing in.
  const editors = useRef(new Map<ID, Editor>())
  const active = useRef<ID | null>(current.planNodeId ?? null)
  // The same, for drawing: its editor never goes while you're in it.
  const [activeId, setActiveId] = useState<ID | null>(current.planNodeId ?? null)
  const [wanted, setWanted] = useState<{ id: ID; at: 'start' | 'end' } | null>(null)

  const onEditor = useCallback(
    (sceneId: ID, editor: Editor | null, gone?: Editor) => {
      if (editor) {
        editors.current.set(sceneId, editor)
        // The scene you came to: its editor drives the toolbar straight away.
        const d = docs.get(sceneId)
        if (sceneId === active.current && d) onActive(d, editor)
      } else if (editors.current.get(sceneId) === gone) editors.current.delete(sceneId)
      if (!editor && active.current === sceneId) {
        const d = docs.get(sceneId)
        if (d) onActive(d, null)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const onFocus = useCallback(
    (sceneId: ID, d: WritingDoc, editor: Editor) => {
      active.current = sceneId
      setActiveId(sceneId)
      onActive(d, editor)
    },
    [onActive],
  )

  // Opened from the sidebar (or a link): go to that scene, and put the caret in it.
  useLayoutEffect(() => {
    const id = current.planNodeId
    if (!id || id === active.current) return
    active.current = id
    setActiveId(id)
    const el = box.current?.querySelector<HTMLElement>(`[data-scene="${CSS.escape(id)}"]`)
    if (el) el.scrollIntoView({ block: 'start' })
    setNear((was) => (was.has(id) ? was : new Set([...was, id])))
    setWanted({ id, at: 'start' })
  }, [current.planNodeId])
  // The first scene opened: start there.
  useLayoutEffect(() => {
    const id = current.planNodeId
    const el = id && box.current?.querySelector<HTMLElement>(`[data-scene="${CSS.escape(id)}"]`)
    if (el && refs[0]?.scene.id !== id) el.scrollIntoView({ block: 'start' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // An arrow key at a scene's edge: on into the next or previous written scene.
  function edge(sceneId: ID, dir: 1 | -1) {
    const i = refs.findIndex((r) => r.scene.id === sceneId)
    for (let j = i + dir; j >= 0 && j < refs.length; j += dir) {
      const id = refs[j]!.scene.id
      if (!docs.get(id)) continue
      const ed = editors.current.get(id)
      if (ed) ed.commands.focus(dir === 1 ? 'start' : 'end')
      else {
        setNear((was) => new Set([...was, id]))
        setWanted({ id, at: dir === 1 ? 'start' : 'end' })
      }
      box.current
        ?.querySelector<HTMLElement>(`[data-scene="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: 'nearest' })
      return true
    }
    return false
  }
  const latest = useRef(edge)
  useLayoutEffect(() => {
    latest.current = edge
  })
  const onEdge = useCallback((sceneId: ID, dir: 1 | -1) => latest.current(sceneId, dir), [])

  function start(sceneId: ID) {
    const r = perform('Write', (ctx, x) => ensureSceneDocument(x!, storyId, sceneId, ctx))
    if (!r) return
    setNear((was) => new Set([...was, sceneId]))
    setWanted({ id: sceneId, at: 'start' })
  }

  return (
    <div ref={box} className={styles.flow} data-script={script || undefined}>
      {top}
      {refs.map((r, i) => {
        const id = r.scene.id
        const d = docs.get(id)
        const title = readText(r.scene.text) || 'Untitled scene'
        return (
          <section
            key={id}
            data-scene={id}
            className={styles.flowScene}
            aria-label={`Scene ${r.number}: ${title}`}
          >
            <div className={styles.flowLabel} aria-hidden="true">
              <span>{r.number}</span> {title}
            </div>
            {d ? (
              <FlowScene
                doc={doc}
                sceneId={id}
                document={d}
                near={near.has(id) || activeId === id}
                html={
                  d.words
                    ? toHtml(
                        d.content,
                        script
                          ? {
                              contd: continuedCues(scriptLines(d.content)),
                              numbers: setup.sceneNumbers ? labels[i] : undefined,
                              changed: changedLines(d.content, revision),
                            }
                          : {},
                      )
                    : ''
                }
                focusAt={wanted?.id === id ? wanted.at : undefined}
                onFocused={() => setWanted(null)}
                onEditor={onEditor}
                onFocus={onFocus}
                onEdge={onEdge}
              />
            ) : (
              <div className={styles.flowEmpty}>
                <span>Not written yet.</span>
                <Button variant="secondary" size="sm" onClick={() => start(id)}>
                  <PenLine size={14} aria-hidden="true" /> Start writing it here
                </Button>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

const FlowScene = memo(function FlowScene({
  doc,
  sceneId,
  document: d,
  near,
  html,
  focusAt,
  onFocused,
  onEditor,
  onFocus,
  onEdge,
}: {
  doc: SpaceDoc
  sceneId: ID
  document: WritingDoc
  near: boolean
  html: string
  focusAt?: 'start' | 'end'
  onFocused: () => void
  onEditor: (sceneId: ID, editor: Editor | null, gone?: Editor) => void
  onFocus: (sceneId: ID, d: WritingDoc, editor: Editor) => void
  onEdge: (sceneId: ID, dir: 1 | -1) => boolean
}) {
  const setup = pageSetupOf(doc, d)
  const { extensions, prepare, script } = useWritingExtensions(doc, d, setup)
  const [editor, setEditor] = useState<Editor | null>(null)
  const dRef = useRef(d)
  useEffect(() => {
    dRef.current = d
  })

  useEffect(() => {
    if (!editor) return
    onEditor(sceneId, editor)
    const focus = () => onFocus(sceneId, dRef.current, editor)
    editor.on('focus', focus)
    return () => {
      editor.off('focus', focus)
      onEditor(sceneId, null, editor)
    }
  }, [editor, sceneId, onEditor, onFocus])

  useEffect(() => {
    if (editor && focusAt) {
      editor.commands.focus(focusAt)
      onFocused()
    }
  }, [editor, focusAt, onFocused])

  if (!near)
    return (
      <div
        className={styles.canvas}
        data-script={script || undefined}
        data-scene-numbers={(script && setup.sceneNumbers) || undefined}
        data-font={setup.font}
        data-width={setup.width}
        data-indent={setup.indent || undefined}
        style={
          {
            '--doc-size': `${setup.size ?? 12}pt`,
            '--doc-leading': setup.lineHeight ?? 1.6,
            '--doc-para': setup.paragraphSpacing ?? 0.6,
          } as React.CSSProperties
        }
      >
        {/* Our own writing, turned to HTML with every piece of text escaped (core/richText). */}
        <div className="doc-prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    )

  return (
    <div
      onKeyDown={(e) => {
        if (!editor || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return
        const dir = atEdge(editor, e.key)
        if (dir && onEdge(sceneId, dir)) e.preventDefault()
      }}
    >
      <DocumentEditor
        document={d}
        settings={{ ...setup, view: 'continuous' }}
        extensions={extensions}
        onReady={setEditor}
        prepare={prepare}
        embedded
        label={d.title}
      />
    </div>
  )
})

/** The nearest box around an element that scrolls up and down. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  let p = el.parentElement
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement
  return p
}
