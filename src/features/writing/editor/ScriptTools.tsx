/**
 * The screenplay editor's tools (D70): the toolbar (element picker, page
 * count, scene numbers, title page), the suggestions list under the cursor,
 * and the title page.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import {
  Bold,
  ClipboardList,
  FileText,
  Hash,
  Italic,
  Lock,
  MessageSquarePlus,
  Redo2,
  Search,
  Underline,
  Undo2,
} from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import type {
  TitlePage as TitlePageData,
  WritingDoc,
  WritingSettings,
} from '../../../core/model/types'
import { breakdown, breakdownWorld, type Breakdown } from '../../../core/breakdown'
import {
  elementInfo,
  SCRIPT_ELEMENTS,
  scriptLines,
  type ScriptElement,
} from '../../../core/screenplay'
import {
  clearRevisionMarks,
  lockNumbers,
  revisionColour,
  revisionDate,
  revisionLabel,
} from '../../../core/production'
import { setContent, setPageSetup, settingsOf, setupStoryOf } from '../../../core/writing'
import { Menu, type MenuItem } from '../../../ui/Menu'
import { useActions, useWorkspace } from '../../../state/react'
import { Button } from '../../../ui/Button'
import { Dialog } from '../../../ui/Dialog'
import { TextField } from '../../../ui/TextField'
import { BreakdownDialog } from '../BreakdownDialog'
import { pagesKey, setLineAttrs, suggestKey, takeSuggestion } from './screenplay'
import styles from '../Writing.module.css'

const mod =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

function Tool({
  label,
  active,
  disabled,
  onRun,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onRun: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
    >
      {children}
    </button>
  )
}

export function ScriptToolbar({
  editor,
  document: d,
  settings,
  onFind,
  onTitlePage,
  onComment,
}: {
  editor: Editor
  document: WritingDoc
  /** With its story's page setup filled in (D77). */
  settings?: WritingSettings
  onFind: () => void
  onTitlePage: () => void
  onComment: () => void
}) {
  const { perform } = useActions()
  const doc = useWorkspace((s) => s.doc)
  // Worked out when it's opened, from the script as it is then.
  const [shown, setShown] = useState<Breakdown | null>(null)
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      element: e.state.selection.$from.parent.type.name,
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      pages: pagesKey.getState(e.state)?.pages ?? 0,
    }),
  })
  const setup = settings ?? settingsOf(d)
  const sceneNumbers = !!setup.sceneNumbers
  const locked = !!setup.numbersLocked
  // Level 0 is a clean draft (revisions stopped).
  const revision = setup.revision?.level ? setup.revision : undefined
  const run = () => editor.chain().focus()
  /* Production (D125): locked scene numbers and revisions, for the script's whole story. */
  const production: MenuItem[] = doc
    ? [
        locked
          ? {
              label: 'Unlock scene numbers (number them 1, 2, 3… again)',
              onSelect: () => {
                const r = lockNumbers(doc, d, editor.getJSON(), false)
                setLineAttrs(editor, r.open)
                perform('Unlock scene numbers', (ctx, x) => [
                  ...setPageSetup(x!, d.id, { numbersLocked: false }, ctx),
                  ...r.others.flatMap((o) => setContent(x!, o.id, o.content, ctx)),
                ])
              },
            }
          : {
              label: 'Lock scene numbers (new scenes become 12A, 12B…)',
              onSelect: () => {
                const r = lockNumbers(doc, d, editor.getJSON(), true)
                setLineAttrs(editor, r.open)
                perform('Lock scene numbers', (ctx, x) => [
                  ...setPageSetup(x!, d.id, { numbersLocked: true, sceneNumbers: true }, ctx),
                  ...r.others.flatMap((o) => setContent(x!, o.id, o.content, ctx)),
                ])
              },
            },
        {
          label: `Start the ${revisionColour((revision?.level ?? 0) + 1).name} revision (mark changes with *)`,
          onSelect: () =>
            perform('Start a revision', (ctx, x) =>
              setPageSetup(
                x!,
                d.id,
                { revision: { level: (revision?.level ?? 0) + 1, date: revisionDate(new Date()) } },
                ctx,
              ),
            ),
        },
        ...(revision
          ? [
              {
                label: 'Clear the change marks (*)',
                onSelect: () => {
                  const r = clearRevisionMarks(doc, d, editor.getJSON())
                  setLineAttrs(editor, r.open)
                  perform('Clear the change marks', (ctx, x) =>
                    r.others.flatMap((o) => setContent(x!, o.id, o.content, ctx)),
                  )
                },
              },
              {
                label: 'Stop revisions (a clean draft, no colour or marks)',
                onSelect: () => {
                  const r = clearRevisionMarks(doc, d, editor.getJSON())
                  setLineAttrs(editor, r.open)
                  perform('Stop revisions', (ctx, x) => [
                    ...setPageSetup(x!, d.id, { revision: { level: 0 } }, ctx),
                    ...r.others.flatMap((o) => setContent(x!, o.id, o.content, ctx)),
                  ])
                },
              },
            ]
          : []),
      ]
    : []
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Screenplay">
      <div className={styles.toolGroup}>
        <Tool label={`Undo (${mod}Z)`} disabled={!st.canUndo} onRun={() => run().undo().run()}>
          <Undo2 size={15} />
        </Tool>
        <Tool label={`Redo (⇧${mod}Z)`} disabled={!st.canRedo} onRun={() => run().redo().run()}>
          <Redo2 size={15} />
        </Tool>
      </div>
      <div className={styles.toolGroup}>
        <select
          className={`${styles.toolSelect} ${styles.elementSelect}`}
          aria-label="Element"
          title="The kind of line (Enter and Tab change it as you write)"
          value={elementInfo(st.element) ? st.element : 'action'}
          onChange={(e) =>
            run()
              .setElement(e.target.value as ScriptElement)
              .run()
          }
        >
          {SCRIPT_ELEMENTS.map((el) => (
            <option key={el.type} value={el.type}>
              {el.label} ({mod}
              {el.key})
            </option>
          ))}
        </select>
      </div>
      <div className={styles.toolGroup}>
        <Tool label={`Bold (${mod}B)`} active={st.bold} onRun={() => run().toggleBold().run()}>
          <Bold size={15} />
        </Tool>
        <Tool
          label={`Italic (${mod}I)`}
          active={st.italic}
          onRun={() => run().toggleItalic().run()}
        >
          <Italic size={15} />
        </Tool>
        <Tool
          label={`Underline (${mod}U)`}
          active={st.underline}
          onRun={() => run().toggleUnderline().run()}
        >
          <Underline size={15} />
        </Tool>
      </div>
      <div className={styles.toolGroup}>
        <Tool
          label={sceneNumbers ? 'Hide scene numbers' : 'Number the scenes'}
          active={sceneNumbers}
          onRun={() =>
            perform('Scene numbers', (ctx, x) =>
              setPageSetup(x!, d.id, { sceneNumbers: !sceneNumbers }, ctx),
            )
          }
        >
          <Hash size={15} />
        </Tool>
        <Menu
          align="start"
          items={production}
          trigger={
            <button
              type="button"
              className={styles.tool}
              aria-label="Production: lock scene numbers, revisions"
              title={
                [locked && 'Scene numbers locked', revision && revisionLabel(revision)]
                  .filter(Boolean)
                  .join(' · ') || 'Production: lock scene numbers, revisions'
              }
              aria-pressed={locked || !!revision}
              disabled={!doc}
              onMouseDown={(e) => e.preventDefault()}
            >
              <Lock size={15} />
            </button>
          }
        />
        <Tool label="Title page" onRun={onTitlePage}>
          <FileText size={15} />
        </Tool>
        <Tool label={`Comment on the selected words (⌥${mod}M)`} onRun={onComment}>
          <MessageSquarePlus size={15} />
        </Tool>
        <Tool label={`Find and replace (${mod}F)`} onRun={onFind}>
          <Search size={15} />
        </Tool>
        <Tool
          label="Breakdown: who and where is in every scene"
          disabled={!doc}
          onRun={() =>
            doc &&
            setShown(breakdown([{ lines: scriptLines(editor.getJSON()) }], breakdownWorld(doc)))
          }
        >
          <ClipboardList size={15} />
        </Tool>
      </div>
      {shown && (
        <BreakdownDialog title={d.title} breakdown={shown} onClose={() => setShown(null)} />
      )}
      {revision && (
        <span
          className={styles.revisionChip}
          style={{ '--rev-tint': revisionColour(revision.level).tint } as CSSProperties}
          title="Lines changed in this revision are marked * in the right margin"
        >
          {revisionLabel(revision)}
        </span>
      )}
      <span
        className={styles.scriptPages}
        title="Pages by the industry rule (about a minute of screen time each)"
      >
        {st.pages} {st.pages === 1 ? 'page' : 'pages'}
      </span>
    </div>
  )
}

/** Suggestions under the cursor: characters, places, times of day, transitions. */
export function ScriptSuggest({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const st = suggestKey.getState(e.state)
      if (!st?.items.length || !e.isFocused) return null
      let box: { left: number; top: number } | null = null
      try {
        const c = e.view.coordsAtPos(st.to)
        box = { left: c.left, top: c.bottom + 4 }
      } catch {
        box = null
      }
      return box ? { items: st.items, index: st.index, ...box } : null
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  if (!s) return null
  return (
    <ul
      className={styles.suggest}
      style={{ left: s.left, top: s.top }}
      role="listbox"
      aria-label="Suggestions"
    >
      {s.items.map((item, i) => (
        <li key={item} role="option" aria-selected={i === s.index}>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              takeSuggestion(editor.view, i)
            }}
          >
            {item}
          </button>
        </li>
      ))}
      <li className={styles.suggestHint} aria-hidden="true">
        Tab or Enter to take · Esc to dismiss
      </li>
    </ul>
  )
}

/** The title page, as it will print: shown above the script. */
export function TitlePageCard({
  document: d,
  settings,
  onEdit,
}: {
  document: WritingDoc
  settings?: WritingSettings
  onEdit: () => void
}) {
  const doc = useWorkspace((s) => s.doc)
  const t = (settings ?? settingsOf(d)).titlePage ?? {}
  // A scene of a screenplay shares its story's title page.
  const story = doc && setupStoryOf(doc, d)
  const title = t.title || story?.title || d.title || 'Untitled'
  return (
    <button type="button" className={styles.titlePage} onClick={onEdit} title="Edit the title page">
      <span className={styles.tpTitle}>{title.toUpperCase()}</span>
      <span className={styles.tpCredit}>{t.credit || 'Written by'}</span>
      <span className={styles.tpAuthors}>{t.authors || 'Your name'}</span>
      {t.source && <span className={styles.tpSource}>{t.source}</span>}
      <span className={styles.tpFoot}>
        <span>{t.contact}</span>
        <span>{t.draft}</span>
      </span>
    </button>
  )
}

export function TitlePageDialog({
  document: d,
  settings,
  onClose,
}: {
  document: WritingDoc
  settings?: WritingSettings
  onClose: () => void
}) {
  const { perform } = useActions()
  const doc = useWorkspace((s) => s.doc)
  const story = doc && setupStoryOf(doc, d)
  const [t, setT] = useState<TitlePageData>(() => ({
    title: story?.title ?? d.title,
    credit: 'Written by',
    ...(settings ?? settingsOf(d)).titlePage,
  }))
  const field = (key: keyof TitlePageData, label: string, placeholder: string) => (
    <TextField
      label={label}
      value={t[key] ?? ''}
      placeholder={placeholder}
      onChange={(e) => setT({ ...t, [key]: e.target.value })}
    />
  )
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Title page"
      description={
        story
          ? `The front page of “${story.title || 'the story'}”, as it prints — shared by all its scenes.`
          : 'The front page of the script, as it prints.'
      }
      onSubmit={() => {
        perform('Title page', (ctx, x) => setPageSetup(x!, d.id, { titlePage: t }, ctx))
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
      <div className={styles.tpFields}>
        {field('title', 'Title', 'THE GLASS ORCHARD')}
        {field('credit', 'Credit', 'Written by')}
        {field('authors', 'Writer(s)', 'Your name')}
        {field('source', 'Based on (optional)', 'Based on the novel by…')}
        {field('draft', 'Draft (optional)', 'First draft — December 2026')}
        {field('contact', 'Contact (optional)', 'Email, phone or agent')}
      </div>
    </Dialog>
  )
}
