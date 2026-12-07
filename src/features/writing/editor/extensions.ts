/**
 * The Writing Studio's editor setup (D67), built on Tiptap (ProseMirror).
 *
 * `documentExtensions` is the standard document editor. Specialised modes
 * (the screenplay editor) build their own list from the shared pieces here,
 * so they never change how ordinary documents behave.
 */
import { Extension, Node, mergeAttributes, type AnyExtension } from '@tiptap/core'
import { Comment, Footnote } from './annotations'
import Image from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyleKit } from '@tiptap/extension-text-style'
import { CharacterCount, Placeholder } from '@tiptap/extensions'
import { ReactNodeViewRenderer } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { ImageView } from './ImageView'
import { SearchReplace } from './searchReplace'
import { Mention } from './mention'
import { CurrentBlock } from './focusAids'
import { SmartPunctuation } from './smartPunctuation'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: { setPageBreak: () => ReturnType }
    indent: { indent: () => ReturnType; outdent: () => ReturnType }
  }
}

/** A forced page break: shown as a line in the editor, a new page when printed or exported. */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML: () => [{ tag: 'div[data-page-break]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-page-break': '', class: 'page-break' }),
  ],
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent({ type: this.name }).createParagraphNear().run(),
    }
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.setPageBreak() }
  },
})

const MAX_INDENT = 8

/**
 * Paragraph indentation (not lists — they nest instead). Tab and Shift-Tab
 * indent outside lists and tables; inside them, Tab keeps its usual meaning.
 */
export const Indent = Extension.create({
  name: 'indent',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'blockquote'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => Number(el.getAttribute('data-indent')) || 0,
            renderHTML: (attrs) =>
              attrs.indent
                ? { 'data-indent': attrs.indent, style: `margin-left: ${attrs.indent * 2}em` }
                : {},
          },
        },
      },
    ]
  },
  addCommands() {
    const shift =
      (by: number) =>
      () =>
      ({
        tr,
        state,
        dispatch,
      }: {
        tr: import('@tiptap/pm/state').Transaction
        state: import('@tiptap/pm/state').EditorState
        dispatch?: unknown
      }) => {
        const { from, to } = state.selection
        let changed = false
        state.doc.nodesBetween(from, to, (node, pos) => {
          if (!['paragraph', 'heading', 'blockquote'].includes(node.type.name)) return
          const now = Number(node.attrs.indent ?? 0)
          const next = Math.max(0, Math.min(MAX_INDENT, now + by))
          if (next !== now) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next })
            changed = true
          }
          return node.type.name !== 'blockquote'
        })
        return changed && !!dispatch
      }
    return { indent: shift(1), outdent: shift(-1) }
  },
  addKeyboardShortcuts() {
    const inside = () =>
      this.editor.isActive('listItem') ||
      this.editor.isActive('table') ||
      this.editor.isActive('codeBlock')
    return {
      Tab: () => (inside() ? false : (this.editor.commands.indent(), true)),
      'Shift-Tab': () => (inside() ? false : (this.editor.commands.outdent(), true)),
    }
  },
})

/** Pictures are stored in the app (by id), not inside the text; the view loads them. */
export const StoredImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      imageId: { default: null, parseHTML: (el) => el.getAttribute('data-image-id') },
      /** Width as a share of the column: 25, 50, 75 or 100 (%). */
      width: { default: 100, parseHTML: (el) => Number(el.getAttribute('data-width')) || 100 },
      align: { default: 'center', parseHTML: (el) => el.getAttribute('data-align') ?? 'center' },
    }
  },
  renderHTML({ HTMLAttributes }) {
    const { imageId, width, align, ...rest } = HTMLAttributes as Record<string, unknown>
    return [
      'img',
      mergeAttributes(rest, {
        'data-image-id': imageId,
        'data-width': width,
        'data-align': align,
      }),
    ]
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView)
  },
}).configure({ inline: false, allowBase64: false })

/** Fonts offered in the toolbar: what's on every computer, plus the app's own Inter. */
export const FONTS: Array<{ label: string; value: string }> = [
  { label: 'Serif', value: 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif' },
  { label: 'Sans', value: '"Inter Variable", Inter, system-ui, sans-serif' },
  { label: 'Times', value: '"Times New Roman", Times, serif' },
  { label: 'Palatino', value: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
  { label: 'Garamond', value: 'Garamond, "EB Garamond", "Times New Roman", serif' },
  { label: 'Helvetica', value: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  { label: 'Courier', value: '"Courier Prime", "Courier New", Courier, monospace' },
]

/** The pieces every mode shares: counting, find and replace, placeholder text. */
export function sharedExtensions(placeholder: string): AnyExtension[] {
  return [
    CharacterCount,
    SearchReplace,
    Comment,
    Mention,
    CurrentBlock,
    Placeholder.configure({ placeholder, includeChildren: false }),
  ]
}

/** The standard document editor. */
export function documentExtensions(placeholder = 'Start writing…'): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      codeBlock: false,
    }),
    TextStyleKit,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    TableKit.configure({ table: { resizable: true } }),
    StoredImage,
    PageBreak,
    Indent,
    Footnote,
    SmartPunctuation,
    ...sharedExtensions(placeholder),
  ]
}
