/**
 * Find and replace (D67): highlights every match, steps through them, and
 * replaces one or all — each replace is one undo step in the editor.
 */
import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export interface SearchState {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  matches: Array<{ from: number; to: number }>
  current: number
}

export const searchKey = new PluginKey<SearchState>('searchReplace')

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    searchReplace: {
      setSearch: (
        query: string,
        options?: { caseSensitive?: boolean; wholeWord?: boolean },
      ) => ReturnType
      findNext: () => ReturnType
      findPrevious: () => ReturnType
      replaceCurrent: (replacement: string) => ReturnType
      replaceAll: (replacement: string) => ReturnType
      clearSearch: () => ReturnType
    }
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every match of `query` in the document, as document positions. */
export function findMatches(
  doc: PMNode,
  query: string,
  caseSensitive = false,
  wholeWord = false,
): Array<{ from: number; to: number }> {
  if (!query) return []
  const re = new RegExp(
    wholeWord ? `(?<![\\p{L}\\p{N}])${escape(query)}(?![\\p{L}\\p{N}])` : escape(query),
    caseSensitive ? 'gu' : 'giu',
  )
  const out: Array<{ from: number; to: number }> = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    // The block's text, one character per position, so offsets map straight back.
    let text = ''
    node.forEach((child) => {
      text += child.isText ? child.text! : '￼'.repeat(child.nodeSize)
    })
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue
      out.push({ from: pos + 1 + m.index!, to: pos + 1 + m.index! + m[0].length })
    }
    return false
  })
  return out
}

const EMPTY: SearchState = {
  query: '',
  caseSensitive: false,
  wholeWord: false,
  matches: [],
  current: 0,
}

export const SearchReplace = Extension.create({
  name: 'searchReplace',

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => EMPTY,
          apply(tr, prev, _old, state) {
            const meta = tr.getMeta(searchKey) as Partial<SearchState> | undefined
            const next = meta ? { ...prev, ...meta } : prev
            if (!meta && !tr.docChanged) return prev
            if (!next.query) return { ...next, matches: [], current: 0 }
            const matches = findMatches(state.doc, next.query, next.caseSensitive, next.wholeWord)
            const current = Math.min(next.current, Math.max(0, matches.length - 1))
            return { ...next, matches, current }
          },
        },
        props: {
          decorations(state) {
            const s = searchKey.getState(state)
            if (!s?.matches.length) return null
            return DecorationSet.create(
              state.doc,
              s.matches.map((m, i) =>
                Decoration.inline(m.from, m.to, {
                  class: i === s.current ? 'search-match search-match-current' : 'search-match',
                }),
              ),
            )
          },
        },
      }),
    ]
  },

  addCommands() {
    const goTo =
      (step: number) =>
      () =>
      ({ state, tr, dispatch, view }: import('@tiptap/core').CommandProps) => {
        const s = searchKey.getState(state)
        if (!s?.matches.length) return false
        const current = (s.current + step + s.matches.length) % s.matches.length
        const m = s.matches[current]!
        if (dispatch) {
          tr.setMeta(searchKey, { current })
          tr.setSelection(TextSelection.create(tr.doc, m.from, m.to)).scrollIntoView()
          dispatch(tr)
          view?.focus()
        }
        return true
      }
    return {
      setSearch:
        (query, options = {}) =>
        ({ tr, dispatch }) => {
          if (dispatch)
            dispatch(
              tr.setMeta(searchKey, {
                query,
                caseSensitive: !!options.caseSensitive,
                wholeWord: !!options.wholeWord,
                current: 0,
              }),
            )
          return true
        },
      findNext: goTo(1),
      findPrevious: goTo(-1),
      replaceCurrent:
        (replacement) =>
        ({ state, tr, dispatch }) => {
          const s = searchKey.getState(state)
          const m = s?.matches[s.current]
          if (!m) return false
          if (dispatch) {
            if (replacement) tr.insertText(replacement, m.from, m.to)
            else tr.delete(m.from, m.to)
            dispatch(tr)
          }
          return true
        },
      replaceAll:
        (replacement) =>
        ({ state, tr, dispatch }) => {
          const s = searchKey.getState(state)
          if (!s?.matches.length) return false
          if (dispatch) {
            // From the end, so earlier positions stay valid.
            for (const m of [...s.matches].reverse()) {
              if (replacement) tr.insertText(replacement, m.from, m.to)
              else tr.delete(m.from, m.to)
            }
            dispatch(tr)
          }
          return true
        },
      clearSearch:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(searchKey, { ...EMPTY }))
          return true
        },
    }
  },
})
