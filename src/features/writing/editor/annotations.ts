/**
 * Footnotes and comments in the editor (D72).
 *
 * A footnote is a small marker in the text (numbered automatically) holding
 * its note; the notes are listed at the end of the document, and clicking one
 * selects its marker to edit it. A comment is a mark on the words it's about,
 * carrying the comment's id; the comment itself lives on the document and is
 * shown in the side panel.
 */
import { Mark, Node, mergeAttributes, type Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    footnote: { insertFootnote: (note?: string, sourceId?: string) => ReturnType }
    comment: { setComment: (id: string) => ReturnType }
  }
}

const notesKey = new PluginKey('footnoteList')

function footnoteList(doc: PMNode) {
  const notes: Array<{ pos: number; note: string }> = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'footnote') notes.push({ pos, note: String(n.attrs.note ?? '') })
    return true
  })
  if (!notes.length) return DecorationSet.empty
  const key = `notes-${notes.map((n) => `${n.pos}:${n.note}`).join('|')}`
  return DecorationSet.create(doc, [
    Decoration.widget(
      doc.content.size,
      (view) => {
        const aside = document.createElement('aside')
        aside.className = 'doc-footnotes'
        aside.setAttribute('contenteditable', 'false')
        aside.setAttribute('aria-label', 'Footnotes')
        const ol = document.createElement('ol')
        for (const n of notes) {
          const li = document.createElement('li')
          const b = document.createElement('button')
          b.type = 'button'
          b.textContent = n.note || 'Empty note — click to write it'
          if (!n.note) b.className = 'is-empty'
          b.title = 'Edit this footnote'
          b.addEventListener('mousedown', (e) => {
            e.preventDefault()
            const tr = view.state.tr.setSelection(NodeSelection.create(view.state.doc, n.pos))
            view.dispatch(tr.scrollIntoView())
            view.focus()
          })
          li.appendChild(b)
          ol.appendChild(li)
        }
        aside.appendChild(ol)
        return aside
      },
      { side: 1, key, ignoreSelection: true },
    ),
  ])
}

export const Footnote = Node.create({
  name: 'footnote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes: () => ({
    note: {
      default: '',
      parseHTML: (el) => el.getAttribute('data-note') ?? el.getAttribute('title') ?? '',
      renderHTML: (attrs) => ({ 'data-note': attrs.note, title: attrs.note }),
    },
    /** A citation (audit L6): the Source entry it cites. */
    sourceId: {
      default: null,
      parseHTML: (el) => el.getAttribute('data-source'),
      renderHTML: (attrs) => (attrs.sourceId ? { 'data-source': attrs.sourceId } : {}),
    },
  }),
  parseHTML: () => [{ tag: 'sup[data-footnote]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'sup',
    mergeAttributes(HTMLAttributes, { 'data-footnote': '', class: 'footnote-ref' }),
  ],
  renderText: () => '',
  addCommands() {
    return {
      insertFootnote:
        (note = '', sourceId) =>
        ({ state, tr, dispatch }) => {
          const at = state.selection.to
          if (dispatch) {
            tr.insert(at, this.type.create({ note, sourceId: sourceId ?? null }))
            tr.setSelection(NodeSelection.create(tr.doc, at))
            dispatch(tr.scrollIntoView())
          }
          return true
        },
    }
  },
  addKeyboardShortcuts() {
    return { 'Mod-Alt-f': () => this.editor.commands.insertFootnote() }
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      key: notesKey,
      state: {
        init: (_c, state) => footnoteList(state.doc),
        apply: (tr, prev) => (tr.docChanged ? footnoteList(tr.doc) : prev),
      },
      props: { decorations: (state) => notesKey.getState(state) },
    }),
  ],
})

export const Comment = Mark.create({
  name: 'comment',
  inclusive: false,
  // Comments can overlap: several on the same words.
  excludes: '',
  addAttributes: () => ({
    id: {
      default: null,
      parseHTML: (el) => el.getAttribute('data-comment'),
      renderHTML: (attrs) => ({ 'data-comment': attrs.id }),
    },
    resolved: {
      default: false,
      parseHTML: (el) => el.hasAttribute('data-resolved'),
      renderHTML: (attrs) => (attrs.resolved ? { 'data-resolved': '' } : {}),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-comment]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'span',
    mergeAttributes(HTMLAttributes, { class: 'comment-mark' }),
    0,
  ],
  addCommands() {
    return {
      setComment:
        (id) =>
        ({ commands }) =>
          commands.setMark(this.name, { id, resolved: false }),
    }
  },
})

/** Where a comment's words are in the document now. */
export function commentRanges(editor: Editor, id: string) {
  const ranges: Array<{ from: number; to: number }> = []
  editor.state.doc.descendants((n, pos) => {
    if (n.isText && n.marks.some((m) => m.type.name === 'comment' && m.attrs.id === id)) {
      const last = ranges[ranges.length - 1]
      if (last && last.to === pos) last.to = pos + n.nodeSize
      else ranges.push({ from: pos, to: pos + n.nodeSize })
    }
    return true
  })
  return ranges
}

/** Change (or take away) a comment's mark everywhere it is. */
function restyle(editor: Editor, id: string, resolved: boolean | null) {
  const type = editor.schema.marks.comment
  if (!type) return
  const { tr } = editor.state
  for (const r of commentRanges(editor, id)) {
    editor.state.doc.nodesBetween(r.from, r.to, (n, pos) => {
      for (const m of n.marks)
        if (m.type === type && m.attrs.id === id) {
          const from = Math.max(pos, r.from)
          const to = Math.min(pos + n.nodeSize, r.to)
          tr.removeMark(from, to, m)
          if (resolved !== null) tr.addMark(from, to, type.create({ id, resolved }))
        }
    })
  }
  if (tr.docChanged) editor.view.dispatch(tr)
}

export const removeCommentMarks = (editor: Editor, id: string) => restyle(editor, id, null)
export const markCommentResolved = (editor: Editor, id: string, resolved: boolean) =>
  restyle(editor, id, resolved)

/** Select a comment's words and bring them into view. */
export function showComment(editor: Editor, id: string) {
  const r = commentRanges(editor, id)[0]
  if (!r) return false
  const tr = editor.state.tr.setSelection(TextSelection.create(editor.state.doc, r.from, r.to))
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
  return true
}

/** The comments (ids) at the cursor. */
export function commentsAtCursor(editor: Editor): string[] {
  const { $from, empty, from, to } = editor.state.selection
  const ids = new Set<string>()
  const add = (marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[]) => {
    for (const m of marks) if (m.type.name === 'comment') ids.add(String(m.attrs.id))
  }
  if (empty) add($from.marks().length ? $from.marks() : ($from.nodeAfter?.marks ?? []))
  else editor.state.doc.nodesBetween(from, to, (n) => add(n.marks))
  return [...ids]
}
