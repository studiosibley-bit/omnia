/**
 * The screenplay editor (D70): its own Tiptap setup, sharing find and
 * replace, counting and undo with the document editor but nothing else, so
 * scripts never change how ordinary documents behave.
 *
 *  - Elements: scene heading, action, character, parenthetical, dialogue,
 *    transition, shot, act heading — each its own node, formatted to industry
 *    margins by the stylesheet.
 *  - Enter goes to what usually comes next (character → dialogue → action…);
 *    on an empty line it returns to action. Tab / Shift-Tab step an empty line
 *    through action → character → transition → scene heading; on a speech,
 *    Tab adds a parenthetical. ⌘1–⌘8 set the element. Typing "INT." makes a
 *    scene heading, "CUT TO:" a transition, "(" on a dialogue line a
 *    parenthetical.
 *  - Suggestions as you type (characters — including the space's Character
 *    entries — places, times of day, transitions): ↑↓ to choose, Tab or Enter
 *    to take one, Esc to dismiss.
 *  - Live page breaks and the page count by the industry line rule, and
 *    (CONT'D) when a speaker continues after action — shown, not stored.
 */
import { Extension, Node, mergeAttributes, type AnyExtension, type Editor } from '@tiptap/core'
import type { RichContent } from '../../../core/model/types'
import { sceneLabels, startNumbering, type Numbering } from '../../../core/production'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Italic from '@tiptap/extension-italic'
import Text from '@tiptap/extension-text'
import Underline from '@tiptap/extension-underline'
import { CharacterCount, Dropcursor, Gapcursor, Placeholder, UndoRedo } from '@tiptap/extensions'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import {
  continuedCues,
  detectElement,
  elementInfo,
  NEXT_ON_ENTER,
  paginate,
  SCRIPT_ELEMENTS,
  suggest,
  TAB_CYCLE,
  TAB_ON_TEXT,
  type ScriptElement,
  type ScriptLine,
} from '../../../core/screenplay'
import { PageBreak } from './extensions'
import { SearchReplace } from './searchReplace'
import { Comment } from './annotations'

/** One node per element. Each is a line of text (bold, italic and underline allowed). */
const elementNodes = SCRIPT_ELEMENTS.map((el, i) =>
  Node.create({
    name: el.type,
    group: 'block',
    content: 'text*',
    marks: 'bold italic underline',
    defining: true,
    // Action is the default line (what an empty document or a split becomes).
    priority: el.type === 'action' ? 1100 : 1000 - i,
    parseHTML: () => [{ tag: `p[data-el="${el.type}"]` }],
    // The revision a line was last changed in, and a locked scene number (D125).
    addAttributes: () => ({
      rev: {
        default: null,
        parseHTML: (e) => Number(e.getAttribute('data-rev')) || null,
        renderHTML: (a) => (a.rev ? { 'data-rev': a.rev } : {}),
      },
      ...(el.type === 'sceneHeading'
        ? {
            number: {
              default: null,
              parseHTML: (e) => e.getAttribute('data-number') || null,
              renderHTML: (a) => (a.number ? { 'data-number': a.number } : {}),
            },
          }
        : {}),
    }),
    renderHTML: ({ HTMLAttributes }) => [
      'p',
      mergeAttributes(HTMLAttributes, { 'data-el': el.type }),
      0,
    ],
  }),
)

/** The script as lines, read straight from the editor's document. */
export function linesOf(doc: PMNode): ScriptLine[] {
  const out: ScriptLine[] = []
  doc.forEach((n) => {
    if (elementInfo(n.type.name))
      out.push({ type: n.type.name as ScriptElement, text: n.textContent })
    else out.push({ type: 'action', text: n.textContent })
  })
  return out
}

/* ---------- Pages and (CONT'D) ---------- */

export const pagesKey = new PluginKey<{ decorations: DecorationSet; pages: number }>('scriptPages')

function pageDecorations(doc: PMNode) {
  const lines = linesOf(doc)
  const breaks = new Set(paginate(lines))
  const contd = continuedCues(lines)
  const decos: Decoration[] = []
  let page = 1
  doc.forEach((node, offset, index) => {
    if (breaks.has(index)) {
      page++
      const n = page
      decos.push(
        Decoration.widget(
          offset,
          () => {
            const el = document.createElement('div')
            el.className = 'script-page-break'
            el.setAttribute('contenteditable', 'false')
            el.innerHTML = `<span>${n}.</span>`
            el.title = `Page ${n}`
            return el
          },
          { side: -1, key: `page-${n}` },
        ),
      )
    }
    if (contd.has(index))
      decos.push(Decoration.node(offset, offset + node.nodeSize, { 'data-contd': '' }))
  })
  return {
    decorations: DecorationSet.create(doc, decos),
    pages: lines.length ? breaks.size + 1 : 0,
  }
}

const Pages = Extension.create({
  name: 'scriptPages',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: pagesKey,
        state: {
          init: (_, state) => pageDecorations(state.doc),
          apply: (tr, prev, _old, state) => (tr.docChanged ? pageDecorations(state.doc) : prev),
        },
        props: { decorations: (state) => pagesKey.getState(state)?.decorations },
      }),
    ]
  },
})

/* ---------- Scene numbers and revisions (D125) ---------- */

export interface ProductionState {
  /** Numbers are locked: headings keep their stored ones. */
  locked: boolean
  /** Where numbering stands as this document begins (fresh each time it's asked). */
  numbering: () => Numbering
  /** The revision being made (0: none): changed lines are marked with it. */
  revision: number
}

export const productionKey = new PluginKey<DecorationSet>('scriptProduction')
/** Set on a transaction that only re-reads the production state (or sets marks itself). */
export const PRODUCTION_META = 'scriptProduction'

/** Just what numbering reads (each line's kind, words and stored number): cheap on every keystroke. */
function asContent(doc: PMNode): RichContent {
  const content: RichContent[] = []
  doc.forEach((n) =>
    content.push({
      type: n.type.name,
      ...(n.attrs.number ? { attrs: { number: n.attrs.number } } : {}),
      content: n.textContent ? [{ type: 'text', text: n.textContent }] : [],
    }),
  )
  return { type: 'doc', content }
}

function productionDecorations(doc: PMNode, p: ProductionState) {
  const labels = sceneLabels(asContent(doc), p.locked, p.numbering())
  const decos: Decoration[] = []
  doc.forEach((node, offset, i) => {
    const attrs: Record<string, string> = {}
    if (labels[i]) attrs['data-n'] = labels[i]!
    if (p.revision && node.attrs.rev === p.revision) attrs['data-changed'] = ''
    if (Object.keys(attrs).length)
      decos.push(Decoration.node(offset, offset + node.nodeSize, attrs))
  })
  return DecorationSet.create(doc, decos)
}

/** The top-level lines a change touched: what differs between the two documents. */
function changedRange(before: PMNode, after: PMNode): [number, number] | null {
  if (before === after) return null
  let a = 0
  const min = Math.min(before.childCount, after.childCount)
  while (a < min && before.child(a) === after.child(a)) a++
  let b = 0
  while (
    b < min - a &&
    before.child(before.childCount - 1 - b) === after.child(after.childCount - 1 - b)
  )
    b++
  const end = after.childCount - b
  if (a === after.childCount && end === a) return null
  // Lines only taken away: mark the line where they were.
  return end > a
    ? [a, end]
    : [Math.min(a, after.childCount - 1), Math.min(a, after.childCount - 1) + 1]
}

const Production = Extension.create<{ state: () => ProductionState }>({
  name: 'scriptProduction',
  addOptions: () => ({
    state: () => ({ locked: false, numbering: startNumbering, revision: 0 }),
  }),
  addProseMirrorPlugins() {
    const get = this.options.state
    return [
      new Plugin({
        key: productionKey,
        state: {
          init: (_, state) => productionDecorations(state.doc, get()),
          apply: (tr, prev, _old, state) =>
            tr.docChanged || tr.getMeta(PRODUCTION_META)
              ? productionDecorations(state.doc, get())
              : prev,
        },
        props: { decorations: (state) => productionKey.getState(state) },
        // While a revision is on, every line changed is marked with it.
        // While a revision is on, every line changed is marked with it; while numbers are
        // locked, a new scene keeps the number it's given (12A) from the moment it's written.
        appendTransaction(trs, oldState, newState) {
          if (!trs.some((t) => t.docChanged && !t.getMeta(PRODUCTION_META))) return null
          const p = get()
          const range = p.revision ? changedRange(oldState.doc, newState.doc) : null
          const labels = p.locked ? sceneLabels(asContent(newState.doc), true, p.numbering()) : []
          const tr = newState.tr
          newState.doc.forEach((node, offset, i) => {
            let attrs = node.attrs
            if (range && i >= range[0] && i < range[1] && elementInfo(node.type.name))
              if (attrs.rev !== p.revision) attrs = { ...attrs, rev: p.revision }
            if (labels[i] && node.type.name === 'sceneHeading' && !attrs.number)
              attrs = { ...attrs, number: labels[i] }
            if (attrs !== node.attrs) tr.setNodeMarkup(offset, undefined, attrs)
          })
          return tr.docChanged ? tr.setMeta(PRODUCTION_META, true) : null
        },
      }),
    ]
  },
})

/** Give the open script's lines new attributes (numbers, marks), line for line, as one step. */
export function setLineAttrs(editor: Editor, content: RichContent) {
  const lines = content.content ?? []
  const tr = editor.state.tr
  editor.state.doc.forEach((node, offset, i) => {
    const want = lines[i]?.attrs ?? {}
    const next = { ...node.attrs }
    for (const k of ['rev', 'number'])
      if (k in next) next[k] = (want as Record<string, unknown>)[k] ?? null
    if (JSON.stringify(next) !== JSON.stringify(node.attrs))
      tr.setNodeMarkup(offset, undefined, next)
  })
  tr.setMeta(PRODUCTION_META, true)
  editor.view.dispatch(tr)
}

/** Read the production state again (after it changes outside the editor). */
export function refreshProduction(editor: Editor) {
  if (editor.isDestroyed) return
  editor.view.dispatch(editor.state.tr.setMeta(PRODUCTION_META, true))
}

/* ---------- Suggestions ---------- */

export interface SuggestState {
  items: string[]
  index: number
  /** Where the line's text is (replaced when a suggestion is taken). */
  from: number
  to: number
  /** Text the person dismissed suggestions for (Esc), until it changes. */
  dismissed: string | null
}

export const suggestKey = new PluginKey<SuggestState>('scriptSuggest')
const NONE: SuggestState = { items: [], index: 0, from: 0, to: 0, dismissed: null }

function suggestionsFor(
  state: EditorState,
  prev: SuggestState,
  names: () => string[],
): SuggestState {
  const { selection } = state
  const $from = selection.$from
  const parent = $from.parent
  const type = parent.type.name
  if (
    !selection.empty ||
    !['sceneHeading', 'character', 'transition'].includes(type) ||
    $from.parentOffset !== parent.content.size
  )
    return { ...NONE, dismissed: prev.dismissed }
  const text = parent.textContent
  if (prev.dismissed !== null && prev.dismissed === text) return { ...NONE, dismissed: text }
  // Everything but the line being typed (it isn't a known name or place yet).
  const index = $from.index(0)
  const lines = linesOf(state.doc).filter((_, i) => i !== index)
  const items = suggest(type as ScriptElement, text, lines, names()).slice(0, 8)
  const start = $from.start()
  return {
    items,
    index: Math.min(prev.index, Math.max(0, items.length - 1)),
    from: start,
    to: start + parent.content.size,
    dismissed: null,
  }
}

const Suggest = Extension.create<{ names: () => string[] }>({
  name: 'scriptSuggest',
  // Before the element keys, so Enter and Tab take a suggestion when one is showing.
  priority: 1200,
  addOptions: () => ({ names: () => [] }),
  addProseMirrorPlugins() {
    const names = () => this.options.names()
    const take = (
      state: EditorState,
      dispatch: ((tr: import('@tiptap/pm/state').Transaction) => void) | undefined,
    ) => {
      const s = suggestKey.getState(state)
      const pick = s?.items[s.index]
      if (!s || !pick) return false
      if (dispatch) {
        const tr = state.tr.insertText(pick, s.from, s.to)
        tr.setSelection(TextSelection.create(tr.doc, s.from + pick.length))
        dispatch(tr)
      }
      return true
    }
    return [
      new Plugin<SuggestState>({
        key: suggestKey,
        state: {
          init: () => NONE,
          apply(tr, prev, _old, state) {
            const meta = tr.getMeta(suggestKey) as Partial<SuggestState> | undefined
            const base = meta ? { ...prev, ...meta } : prev
            if (!tr.docChanged && !tr.selectionSet && !meta) return prev
            if (meta && 'index' in meta && !tr.docChanged) return base
            return suggestionsFor(state, base, names)
          },
        },
        props: {
          handleKeyDown(view, event) {
            const s = suggestKey.getState(view.state)
            if (!s?.items.length) return false
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              const step = event.key === 'ArrowDown' ? 1 : -1
              view.dispatch(
                view.state.tr.setMeta(suggestKey, {
                  index: (s.index + step + s.items.length) % s.items.length,
                }),
              )
              return true
            }
            if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey)
              return take(view.state, view.dispatch)
            if (event.key === 'Escape') {
              view.dispatch(
                view.state.tr.setMeta(suggestKey, {
                  dismissed: view.state.selection.$from.parent.textContent,
                  items: [],
                }),
              )
              return true
            }
            return false
          },
        },
      }),
    ]
  },
})

/** Take a suggestion by its number (a click in the list). */
export function takeSuggestion(view: import('@tiptap/pm/view').EditorView, index: number) {
  const s = suggestKey.getState(view.state)
  const pick = s?.items[index]
  if (!s || !pick) return
  const tr = view.state.tr.insertText(pick, s.from, s.to)
  tr.setSelection(TextSelection.create(tr.doc, s.from + pick.length))
  view.dispatch(tr)
  view.focus()
}

/* ---------- The element keys ---------- */

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    screenplay: { setElement: (type: ScriptElement) => ReturnType }
  }
}

const Keys = Extension.create({
  name: 'screenplayKeys',
  priority: 1000,
  addCommands() {
    return {
      setElement:
        (type) =>
        ({ commands }) =>
          commands.setNode(type),
    }
  },
  addKeyboardShortcuts() {
    const current = () => {
      const { $from, empty } = this.editor.state.selection
      return {
        node: $from.parent,
        type: $from.parent.type.name as ScriptElement,
        empty,
        atEnd: $from.parentOffset === $from.parent.content.size,
      }
    }
    const keys: Record<string, () => boolean> = {
      Enter: () => {
        const c = current()
        if (!elementInfo(c.type)) return false
        const text = c.node.textContent
        // Enter on an empty line (other than action): back to action.
        if (!text.trim() && c.type !== 'action') return this.editor.commands.setNode('action')
        // An action line that's really a heading or transition becomes one first.
        const really = detectElement(c.type, text) ?? c.type
        const next = NEXT_ON_ENTER[really]
        return this.editor
          .chain()
          .command(({ tr, state }) => {
            if (really !== c.type)
              tr.setNodeMarkup(state.selection.$from.before(), state.schema.nodes[really])
            return true
          })
          .command(({ tr, state }) => {
            const pos = tr.selection.from
            if (!c.atEnd) {
              // Splitting mid-line keeps the element on both halves.
              tr.split(pos)
              return true
            }
            tr.split(pos, 1, [{ type: state.schema.nodes[next]! }])
            return true
          })
          .scrollIntoView()
          .run()
      },
      Tab: () => {
        const c = current()
        if (!elementInfo(c.type)) return false
        if (!c.node.textContent.trim()) {
          const i = TAB_CYCLE.indexOf(c.type)
          return this.editor.commands.setNode(TAB_CYCLE[(i + 1) % TAB_CYCLE.length]!)
        }
        const to = TAB_ON_TEXT[c.type]
        if (!to) return true // keep Tab from leaving the page
        if (to === 'parenthetical') {
          // A new parenthetical line after this one, with the cursor inside "( )".
          return this.editor
            .chain()
            .command(({ tr, state }) => {
              const end = state.selection.$from.end()
              tr.insert(
                end + 1,
                state.schema.nodes.parenthetical!.create(null, state.schema.text('()')),
              )
              tr.setSelection(TextSelection.create(tr.doc, end + 3))
              return true
            })
            .scrollIntoView()
            .run()
        }
        return this.editor.commands.setNode(to)
      },
      'Shift-Tab': () => {
        const c = current()
        if (!elementInfo(c.type)) return false
        if (c.node.textContent.trim()) return true
        const i = TAB_CYCLE.indexOf(c.type)
        return this.editor.commands.setNode(
          TAB_CYCLE[(i - 1 + TAB_CYCLE.length) % TAB_CYCLE.length]!,
        )
      },
    }
    for (const el of SCRIPT_ELEMENTS)
      keys[`Mod-${el.key}`] = () => this.editor.commands.setNode(el.type)
    return keys
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          // "(" at the start of an empty dialogue line starts a parenthetical: "(|)".
          handleTextInput(view, from, _to, text) {
            const $from = view.state.selection.$from
            if (text !== '(' || $from.parent.type.name !== 'dialogue' || $from.parent.textContent)
              return false
            const tr = view.state.tr.setNodeMarkup(
              $from.before(),
              view.state.schema.nodes.parenthetical,
            )
            tr.insertText('()', from)
            tr.setSelection(TextSelection.create(tr.doc, from + 1))
            view.dispatch(tr)
            return true
          },
        },
      }),
    ]
  },
})

/** The screenplay editor's extensions. `names` gives extra character names (the space's Characters). */
export function scriptExtensions(
  names: () => string[],
  production?: () => ProductionState,
): AnyExtension[] {
  return [
    Document.extend({ content: 'block+' }),
    Text,
    ...elementNodes,
    PageBreak,
    Bold,
    Italic,
    Underline,
    UndoRedo,
    Dropcursor,
    Gapcursor,
    CharacterCount,
    SearchReplace,
    Comment,
    Placeholder.configure({
      placeholder: ({ node }) => elementInfo(node.type.name)?.hint ?? '',
      showOnlyCurrent: true,
      includeChildren: false,
    }),
    Keys,
    Suggest.configure({ names }),
    Pages,
    ...(production ? [Production.configure({ state: production })] : []),
  ]
}
