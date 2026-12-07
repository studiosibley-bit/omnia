/**
 * @-mentions in writing (audit L1): type "@" and a name to link a character,
 * place, source — any entry in the space — right in the text.
 *
 * A mention is a small inline piece holding the entry's id and the name it had
 * (`label`, kept as a fallback). It shows the entry's current name with a soft
 * underline — no "@" — so the page reads as ordinary prose, and exports print
 * just the name. ⌘/Ctrl-click opens the entry.
 *
 * Typing "@…" is watched by a small plugin (`mentionQuery`); the list of
 * suggestions is drawn by React (`MentionSuggest`), which handles the keys
 * while it's open.
 */
import { Node, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state'

export interface MentionQuery {
  /** Where the "@" is, and the end of what's typed after it. */
  from: number
  to: number
  query: string
}

interface SuggestState {
  query: MentionQuery | null
  /** The "@" whose list was closed with Escape. */
  closedAt: number | null
}

const suggestKey = new PluginKey<SuggestState>('mentionSuggest')

/** The "@…" being typed, if the suggestions should show. */
export function mentionQuery(state: EditorState): MentionQuery | null {
  return suggestKey.getState(state)?.query ?? null
}

/** Close the suggestions (Escape). */
export function closeMentionSuggest(view: {
  state: EditorState
  dispatch: (tr: Transaction) => void
}) {
  view.dispatch(view.state.tr.setMeta(suggestKey, 'close'))
}

export interface MentionStorage {
  titleOf: (id: string) => string | undefined
  isLive: (id: string) => boolean
  open: (id: string) => void
  /** While the suggestions are open, they take ↑ ↓ Enter Tab Escape. */
  onKey: ((e: KeyboardEvent) => boolean) | null
  /** A plain click on a mention: offer to open it or change its wording (MentionCard). */
  reveal: ((id: string, el: HTMLElement, pos: number) => void) | null
}

/** "@" at the start of a line or after a space / opening bracket or quote, then up to two words. */
const TRIGGER = /(?:^|[\s([{“‘"'])@([^\s@]{0,40}(?: [^\s@]{1,40})?)$/

function findQuery(state: EditorState): MentionQuery | null {
  const { selection } = state
  if (!selection.empty) return null
  const $from = selection.$from
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null
  const start = Math.max(0, $from.parentOffset - 90)
  const before = $from.parent.textBetween(start, $from.parentOffset, undefined, '￼')
  const m = TRIGGER.exec(before)
  if (!m) return null
  const query = m[1]!
  return { from: $from.pos - query.length - 1, to: $from.pos, query }
}

export const Mention = Node.create<Record<string, never>, MentionStorage>({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-id'),
        renderHTML: (a) => ({ 'data-id': a.id }),
      },
      label: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-label') ?? el.textContent ?? '',
        renderHTML: (a) => ({ 'data-label': a.label }),
      },
      // What the text says, when it isn't the full name: "Gran", "Wren" (D104).
      shown: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-shown') || null,
        renderHTML: (a) => (a.shown ? { 'data-shown': a.shown } : {}),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-mention]' }]
  },

  // Copying gives the entry's current name, as on screen (B1).
  renderHTML({ node, HTMLAttributes }) {
    const name = this.storage.titleOf(String(node.attrs.id ?? '')) ?? String(node.attrs.label ?? '')
    return [
      'span',
      mergeAttributes({ 'data-mention': '', class: 'doc-mention' }, HTMLAttributes, {
        'data-label': name,
      }),
      node.attrs.shown ? String(node.attrs.shown) : name,
    ]
  },

  renderText({ node }) {
    if (node.attrs.shown) return String(node.attrs.shown)
    return this.storage.titleOf(String(node.attrs.id ?? '')) ?? String(node.attrs.label ?? '')
  },

  addStorage() {
    return {
      titleOf: () => undefined,
      isLive: () => true,
      open: () => {},
      onKey: null,
      reveal: null,
    }
  },

  addNodeView() {
    const storage = this.storage
    return ({ node, getPos }) => {
      const dom = document.createElement('span')
      dom.className = 'doc-mention'
      dom.setAttribute('data-mention', '')
      const id = String(node.attrs.id ?? '')
      const full = storage.titleOf(id) ?? String(node.attrs.label ?? '')
      const shown = node.attrs.shown ? String(node.attrs.shown) : ''
      const name = shown && shown !== full ? `${shown} (${full})` : full
      dom.textContent = shown || full
      if (!storage.isLive(id)) {
        dom.setAttribute('data-missing', '')
        dom.title = `${name} — this entry is in the trash or gone`
      } else {
        const mac = /Mac|iPhone|iPad/.test(navigator.platform)
        dom.title = `${name} — click to see or change, ${mac ? '⌘' : 'Ctrl'}-click to open`
      }
      dom.addEventListener('mousedown', (e) => {
        if (!storage.isLive(id)) return
        if (e.metaKey || e.ctrlKey) {
          e.preventDefault()
          storage.open(id)
        }
      })
      // A plain click places the cursor as usual and offers "Open …" beside the name.
      dom.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || !storage.isLive(id)) return
        const pos = getPos()
        if (pos !== undefined) storage.reveal?.(id, dom, pos)
      })
      return { dom }
    }
  },

  addProseMirrorPlugins() {
    const storage = this.storage
    return [
      new Plugin<SuggestState>({
        key: suggestKey,
        state: {
          init: () => ({ query: null, closedAt: null }),
          apply: (tr, prev, _old, state) => {
            const q = findQuery(state)
            // Escape closes the list until that "@" goes.
            if (tr.getMeta(suggestKey) === 'close')
              return { query: null, closedAt: q?.from ?? null }
            if (!q) return { query: null, closedAt: null }
            if (q.from === prev.closedAt) return prev
            // Only typing opens it — not moving the cursor into an old "@word".
            if (!tr.docChanged && !prev.query) return prev
            return { query: q, closedAt: null }
          },
        },
        props: {
          // "Bram ." → "Bram.": punctuation typed straight after a name's
          // automatic space takes the space's place (B2).
          handleTextInput: (view, from, to, text) => {
            if (from !== to || !/^[.,;:!?)\]}”’…]$/.test(text)) return false
            const $pos = view.state.doc.resolve(from)
            const before = $pos.nodeBefore
            if (!before?.isText || before.text !== ' ') return false
            // Only at the end of what's written so far, not mid-sentence.
            const after = $pos.nodeAfter
            if (after?.isText && !/^\s/.test(after.text ?? '')) return false
            const prev = $pos.parent.childBefore($pos.parentOffset - 1).node
            if (prev?.type.name !== 'mention') return false
            view.dispatch(view.state.tr.insertText(text, from - 1, from))
            return true
          },
          handleKeyDown: (view, event) => {
            if (!suggestKey.getState(view.state)?.query) return false
            return storage.onKey?.(event) ?? false
          },
        },
      }),
    ]
  },
})
