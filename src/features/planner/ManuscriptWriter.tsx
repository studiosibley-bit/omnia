/**
 * The Manuscript tab's Write mode (D110, writer review P2-1): write straight
 * through the book. Each scene is its own editor, one after another, and each
 * still saves to its own document — so versions, comments and word counts stay
 * per scene.
 *
 * Only scenes near the screen get an editor (a full-length book has 300); the
 * rest show their words as in Read mode, which is about the same height, so
 * scrolling doesn't jump. ↑ / ↓ (and ← / →) at a scene's edge go on into the
 * next or previous one.
 */
import type { Editor } from '@tiptap/core'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { ID, WritingDoc, WritingSettings } from '../../core/model/types'
import { DocumentEditor } from '../writing/editor/DocumentEditor'
import { atEdge } from '../writing/editor/atEdge'
import { documentExtensions } from '../writing/editor/extensions'
import styles from './Manuscript.module.css'

/** The look of Read mode, so a scene doesn't change size when its editor appears. */
const LOOK = {
  '--doc-size': '1.0625rem',
  '--doc-leading': 1.75,
  // Read mode's paragraphs are 1em apart: 1 / 1.75 of a line.
  '--doc-para': 0.5714,
  '--doc-font': 'var(--font-serif, Georgia, serif)',
} as CSSProperties

export function SceneWriter({
  sceneId,
  label,
  document: d,
  html,
  near,
  settings,
  autoFocus,
  onEditor,
  onEdge,
}: {
  sceneId: ID
  /** "Scene 3: The storm", for screen readers. */
  label: string
  document: WritingDoc
  /** The scene's words as HTML, shown while it has no editor. */
  html: string
  /** Near the screen: give it an editor. */
  near: boolean
  settings: WritingSettings
  /** Put the caret in it as soon as it's ready (a scene just started). */
  autoFocus?: boolean
  /** The scene's editor, once it exists, and null when it goes (with the one that went). */
  onEditor: (sceneId: ID, editor: Editor | null, gone?: Editor) => void
  /** An arrow key at the scene's edge: go on into the next (1) or previous (-1) scene. */
  onEdge: (sceneId: ID, direction: 1 | -1) => boolean
}) {
  const extensions = useMemo(() => documentExtensions('Write this scene…'), [])
  const [editor, setEditor] = useState<Editor | null>(null)
  const continuous = useMemo(() => ({ ...settings, view: 'continuous' as const }), [settings])

  useEffect(() => {
    if (!editor) return
    onEditor(sceneId, editor)
    if (autoFocus) editor.commands.focus('start')
    return () => onEditor(sceneId, null, editor)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, sceneId])

  if (!near)
    return html ? (
      // Our own writing, turned to HTML with every piece of text escaped (core/richText).
      <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />
    ) : (
      <div className={styles.prose} />
    )

  return (
    <div
      className={styles.sceneEditor}
      onKeyDown={(e) => {
        if (!editor || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return
        const dir = atEdge(editor, e.key)
        if (dir && onEdge(sceneId, dir)) e.preventDefault()
      }}
    >
      <DocumentEditor
        document={d}
        settings={continuous}
        extensions={extensions}
        onReady={setEditor}
        className={styles.msEditor}
        style={LOOK}
        embedded
        label={label}
      />
    </div>
  )
}
