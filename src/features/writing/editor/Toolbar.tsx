/**
 * The formatting toolbar (D67). Every control runs a real editor command and
 * reflects where the cursor is (bold on, heading 2, centred…).
 */
import type { Editor } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { useEditorState } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookMarked,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquarePlus,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Search,
  SeparatorHorizontal,
  Strikethrough,
  Superscript,
  Table,
  Underline,
  Undo2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { citationOf } from '../../../core/citations'
import { isLive } from '../../../core/doc'
import type { ID } from '../../../core/model/types'
import { useActions, useWorkspace, useWorkspaceStore } from '../../../state/react'
import { EntityPicker } from '../../entries/EntityPicker'
import { useMentions } from '../../mentions/MentionContext'
import { ImageError, prepareImage } from '../../../ui/images'
import { Menu } from '../../../ui/Menu'
import { toast } from '../../../ui/toast'
import { FONTS } from './extensions'
import { SizeField } from '../../../ui/SizeField'
import styles from '../Writing.module.css'

function Tool({
  label,
  shortcut,
  active,
  disabled,
  onRun,
  children,
}: {
  label: string
  shortcut?: string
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
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the editor's selection: act on mouse down without taking focus.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRun}
    >
      {children}
    </button>
  )
}

const BLOCKS = [
  { value: 'p', label: 'Normal text' },
  { value: 'h1', label: 'Title' },
  { value: 'h2', label: 'Heading' },
  { value: 'h3', label: 'Subheading' },
  { value: 'h4', label: 'Small heading' },
] as const

export function Toolbar({
  editor,
  spaceId,
  onFind,
  onComment,
}: {
  editor: Editor
  spaceId: string
  /** Find and replace; without it, no button (the Manuscript's Write mode, D110). */
  onFind?: () => void
  /** Comment on the selected words (D72); without it, no button. */
  onComment?: () => void
}) {
  const { saveImage } = useActions()
  const file = useRef<HTMLInputElement>(null)
  const [linking, setLinking] = useState<string | null>(null)
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive('heading', { level: 1 })
        ? 'h1'
        : e.isActive('heading', { level: 2 })
          ? 'h2'
          : e.isActive('heading', { level: 3 })
            ? 'h3'
            : e.isActive('heading', { level: 4 })
              ? 'h4'
              : 'p',
      font: (e.getAttributes('textStyle').fontFamily as string | undefined) ?? '',
      size: (e.getAttributes('textStyle').fontSize as string | undefined) ?? '',
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      justify: e.isActive({ textAlign: 'justify' }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      hasSelection: !e.state.selection.empty,
      footnote: footnoteAt(e),
    }),
  })
  const run = () => editor.chain().focus()

  // ⌘K: add or edit a link where the cursor is (only while writing in this editor).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return
      let focused = false
      try {
        focused = !editor.isDestroyed && editor.isFocused
      } catch {
        focused = false // not on screen yet
      }
      if (!focused) return
      e.preventDefault()
      e.stopPropagation()
      setLinking((editor.getAttributes('link').href as string | undefined) ?? '')
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editor])

  async function addPictures(files: FileList | null) {
    if (!files?.length) return
    for (const f of Array.from(files)) {
      try {
        const imageId = await saveImage(spaceId, await prepareImage(f, 2000))
        run()
          .insertContent({ type: 'image', attrs: { imageId, alt: f.name.replace(/\.[^.]+$/, '') } })
          .run()
      } catch (err) {
        toast(err instanceof ImageError ? err.message : `“${f.name}” couldn’t be added.`, {
          tone: 'error',
        })
      }
    }
    if (file.current) file.current.value = ''
  }

  function applyLink(href: string) {
    const url = href.trim()
    if (!url) run().extendMarkRange('link').unsetLink().run()
    else
      run()
        .extendMarkRange('link')
        .setLink({ href: /^[a-z]+:/i.test(url) ? url : `https://${url}` })
        .run()
    setLinking(null)
  }

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
      <div className={styles.toolGroup}>
        <Tool
          label="Undo typing"
          shortcut="⌘Z"
          disabled={!st.canUndo}
          onRun={() => run().undo().run()}
        >
          <Undo2 size={15} />
        </Tool>
        <Tool
          label="Redo typing"
          shortcut="⇧⌘Z"
          disabled={!st.canRedo}
          onRun={() => run().redo().run()}
        >
          <Redo2 size={15} />
        </Tool>
      </div>

      <div className={styles.toolGroup}>
        <select
          className={styles.toolSelect}
          aria-label="Text style"
          value={st.block}
          onChange={(e) => {
            const v = e.target.value
            if (v === 'p') run().setParagraph().run()
            else
              run()
                .setHeading({ level: Number(v.slice(1)) as 1 | 2 | 3 | 4 })
                .run()
          }}
        >
          {BLOCKS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
        <select
          className={styles.toolSelect}
          aria-label="Font"
          value={st.font}
          onChange={(e) =>
            e.target.value
              ? run().setFontFamily(e.target.value).run()
              : run().unsetFontFamily().run()
          }
        >
          <option value="">Document font</option>
          {FONTS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <SizeField
          compact
          label="Text size"
          emptyLabel="Size"
          value={st.size ? Number.parseFloat(st.size) : undefined}
          onChange={(n) =>
            n === undefined ? run().unsetFontSize().run() : run().setFontSize(`${n}pt`).run()
          }
        />
      </div>

      <div className={styles.toolGroup}>
        <Tool label="Bold" shortcut="⌘B" active={st.bold} onRun={() => run().toggleBold().run()}>
          <Bold size={15} />
        </Tool>
        <Tool
          label="Italic"
          shortcut="⌘I"
          active={st.italic}
          onRun={() => run().toggleItalic().run()}
        >
          <Italic size={15} />
        </Tool>
        <Tool
          label="Underline"
          shortcut="⌘U"
          active={st.underline}
          onRun={() => run().toggleUnderline().run()}
        >
          <Underline size={15} />
        </Tool>
        <Tool
          label="Strikethrough"
          shortcut="⇧⌘S"
          active={st.strike}
          onRun={() => run().toggleStrike().run()}
        >
          <Strikethrough size={15} />
        </Tool>
      </div>

      <div className={styles.toolGroup}>
        <Tool label="Align left" active={st.left} onRun={() => run().setTextAlign('left').run()}>
          <AlignLeft size={15} />
        </Tool>
        <Tool label="Centre" active={st.center} onRun={() => run().setTextAlign('center').run()}>
          <AlignCenter size={15} />
        </Tool>
        <Tool label="Align right" active={st.right} onRun={() => run().setTextAlign('right').run()}>
          <AlignRight size={15} />
        </Tool>
        <Tool label="Justify" active={st.justify} onRun={() => run().setTextAlign('justify').run()}>
          <AlignJustify size={15} />
        </Tool>
      </div>

      <div className={styles.toolGroup}>
        <Tool label="Bulleted list" active={st.bullet} onRun={() => run().toggleBulletList().run()}>
          <List size={15} />
        </Tool>
        <Tool
          label="Numbered list"
          active={st.ordered}
          onRun={() => run().toggleOrderedList().run()}
        >
          <ListOrdered size={15} />
        </Tool>
        <Tool
          label="Decrease indent"
          shortcut="⇧Tab"
          onRun={() =>
            st.bullet || st.ordered ? run().liftListItem('listItem').run() : run().outdent().run()
          }
        >
          <IndentDecrease size={15} />
        </Tool>
        <Tool
          label="Increase indent"
          shortcut="Tab"
          onRun={() =>
            st.bullet || st.ordered ? run().sinkListItem('listItem').run() : run().indent().run()
          }
        >
          <IndentIncrease size={15} />
        </Tool>
        <Tool label="Block quote" active={st.quote} onRun={() => run().toggleBlockquote().run()}>
          <Quote size={15} />
        </Tool>
      </div>

      <div className={styles.toolGroup}>
        <Tool
          label={st.link ? 'Edit link' : 'Add link'}
          shortcut="⌘K"
          active={st.link}
          onRun={() => setLinking((editor.getAttributes('link').href as string | undefined) ?? '')}
        >
          <Link2 size={15} />
        </Tool>
        <Tool label="Add pictures" onRun={() => file.current?.click()}>
          <ImagePlus size={15} />
        </Tool>
        <input
          ref={file}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Choose pictures"
          onChange={(e) => void addPictures(e.target.files)}
        />
        <Menu
          align="start"
          trigger={
            <button
              type="button"
              className={styles.tool}
              aria-label="Table"
              title="Table"
              aria-pressed={st.table}
              onMouseDown={(e) => e.preventDefault()}
            >
              <Table size={15} />
            </button>
          }
          items={
            st.table
              ? [
                  { label: 'Add row above', onSelect: () => run().addRowBefore().run() },
                  { label: 'Add row below', onSelect: () => run().addRowAfter().run() },
                  { label: 'Add column left', onSelect: () => run().addColumnBefore().run() },
                  { label: 'Add column right', onSelect: () => run().addColumnAfter().run() },
                  { label: 'Header row on/off', onSelect: () => run().toggleHeaderRow().run() },
                  { label: 'Merge or split cells', onSelect: () => run().mergeOrSplit().run() },
                  { label: 'Delete row', onSelect: () => run().deleteRow().run() },
                  { label: 'Delete column', onSelect: () => run().deleteColumn().run() },
                  {
                    label: 'Delete table',
                    danger: true,
                    onSelect: () => run().deleteTable().run(),
                  },
                ]
              : [
                  {
                    label: 'Insert table (3 × 3)',
                    onSelect: () =>
                      run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
                  },
                  {
                    label: 'Insert table (2 × 2)',
                    onSelect: () =>
                      run().insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run(),
                  },
                ]
          }
        />
        <Tool label="Footnote" shortcut="⌥⌘F" onRun={() => run().insertFootnote().run()}>
          <Superscript size={15} />
        </Tool>
        <CiteTool editor={editor} />
        {onComment && (
          <Tool
            label={st.hasSelection ? 'Comment on these words' : 'Comment (select some words first)'}
            shortcut="⌥⌘M"
            onRun={onComment}
          >
            <MessageSquarePlus size={15} />
          </Tool>
        )}
        <Tool label="Page break" shortcut="⌘Enter" onRun={() => run().setPageBreak().run()}>
          <SeparatorHorizontal size={15} />
        </Tool>
        <Tool label="Divider line" onRun={() => run().setHorizontalRule().run()}>
          <Minus size={15} />
        </Tool>
        <Tool
          label="Clear formatting"
          onRun={() => run().unsetAllMarks().clearNodes().unsetTextAlign().run()}
        >
          <RemoveFormatting size={15} />
        </Tool>
      </div>

      {onFind && (
        <div className={styles.toolGroup}>
          <Tool label="Find and replace" shortcut="⌘F" onRun={onFind}>
            <Search size={15} />
          </Tool>
        </div>
      )}

      {linking !== null && (
        <form
          className={styles.linkBar}
          onSubmit={(e) => {
            e.preventDefault()
            applyLink(linking)
          }}
        >
          <input
            autoFocus
            className={styles.linkInput}
            value={linking}
            placeholder="Paste or type a link — leave empty to remove"
            aria-label="Link address"
            onChange={(e) => setLinking(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setLinking(null)
                editor.commands.focus()
              }
            }}
          />
          <button type="submit" className={styles.linkApply}>
            {linking.trim() ? 'Apply' : 'Remove link'}
          </button>
        </form>
      )}
      {st.footnote && linking === null && (
        <FootnoteBar key={st.footnote.pos} editor={editor} {...st.footnote} />
      )}
    </div>
  )
}

/** The footnote the cursor has selected (clicking its number selects it). */
function footnoteAt(
  e: Editor,
): { pos: number; note: string; number: number; sourceId: string | null } | null {
  const sel = e.state.selection
  if (!(sel instanceof NodeSelection) || sel.node.type.name !== 'footnote') return null
  let number = 0
  e.state.doc.nodesBetween(0, sel.from + 1, (n) => {
    if (n.type.name === 'footnote') number++
    return true
  })
  const sourceId = sel.node.attrs.sourceId ? String(sel.node.attrs.sourceId) : null
  return { pos: sel.from, note: String(sel.node.attrs.note ?? ''), number, sourceId }
}

/** Write or change a footnote's note (D72). */
function FootnoteBar({
  editor,
  pos,
  note,
  number,
  sourceId,
}: {
  editor: Editor
  pos: number
  note: string
  number: number
  /** A citation (L6): the source it names. */
  sourceId: string | null
}) {
  const mentions = useMentions()
  const source = sourceId && mentions.isLive(sourceId) ? sourceId : null
  const [text, setText] = useState(note)
  const input = useRef<HTMLInputElement>(null)
  // A new (empty) footnote: straight into writing its note, once the editor has settled.
  useEffect(() => {
    if (note) return
    const t = setTimeout(() => input.current?.focus(), 30)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const done = () => {
    const after = Math.min(pos + 1, editor.state.doc.content.size)
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, after)),
    )
    editor.view.focus()
  }
  const save = () => {
    const node = editor.state.doc.nodeAt(pos)
    if (node?.type.name === 'footnote' && node.attrs.note !== text.trim())
      editor.view.dispatch(
        // Keep what it cites (sourceId) — only the words change.
        editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, note: text.trim() }),
      )
    done()
  }
  return (
    <form
      className={styles.linkBar}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <span className={styles.footnoteLabel}>
        {source ? `Citation ${number}` : `Footnote ${number}`}
      </span>
      <input
        ref={input}
        className={styles.linkInput}
        value={text}
        maxLength={2000}
        placeholder="Write the note — Enter to save"
        aria-label={`Footnote ${number}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') done()
        }}
      />
      <button type="submit" className={styles.linkApply}>
        Save
      </button>
      {source && (
        <button
          type="button"
          className={styles.linkApply}
          title={`Open ${mentions.titleOf(source) ?? 'the source'}`}
          onClick={() => mentions.open(source)}
        >
          Open source
        </button>
      )}
      <button
        type="button"
        className={styles.linkApply}
        onClick={() => {
          editor
            .chain()
            .focus()
            .deleteRange({ from: pos, to: pos + 1 })
            .run()
        }}
      >
        Remove
      </button>
    </form>
  )
}

const NONE: ReadonlySet<ID> = new Set()

/**
 * Cite a source (audit L6): pick one of the space's Sources (or name a new
 * one) and a footnote with "Author, Title (Date)." goes in where you are. The
 * source then lists this document under "Mentioned in".
 */
function CiteTool({ editor }: { editor: Editor }) {
  const doc = useWorkspace((s) => s.doc)
  const store = useWorkspaceStore()
  const { create } = useMentions()
  const sourceTypes = doc
    ? Object.values(doc.entityTypes).filter((t) => isLive(t) && t.presetKey === 'source')
    : []
  if (!doc || sourceTypes.length === 0) return null
  const cite = (id: ID) => {
    const source = store.getState().doc?.entities[id]
    if (!source) return
    editor.chain().focus().insertFootnote(citationOf(source), id).run()
  }
  return (
    <EntityPicker
      doc={doc}
      exclude={NONE}
      typeIds={new Set(sourceTypes.map((t) => t.id))}
      label="Cite a source"
      placeholder="Search sources, or name a new one…"
      onPick={cite}
      createTypes={sourceTypes}
      onCreate={(title, typeId) => {
        const id = create(title, typeId ?? sourceTypes[0]!.id)
        if (id) cite(id)
      }}
      trigger={
        <button
          type="button"
          className={styles.tool}
          aria-label="Cite a source"
          title="Cite a source — adds a footnote naming it"
          onMouseDown={(e) => e.preventDefault()}
        >
          <BookMarked size={15} />
        </button>
      }
    />
  )
}
