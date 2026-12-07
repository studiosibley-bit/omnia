/**
 * Focus mode aids (D105):
 *  - `CurrentBlock` marks the paragraph the cursor is in (`doc-current`), so
 *    Focus can fade the others when you ask it to;
 *  - `useTypewriter` keeps the line you're typing in the middle of the
 *    screen, the way a typewriter's carriage keeps the line in one place.
 */
import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { useEffect } from 'react'

const currentKey = new PluginKey('currentBlock')

export const CurrentBlock = Extension.create({
  name: 'currentBlock',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: currentKey,
        props: {
          decorations(state) {
            const { $head } = state.selection
            if ($head.depth < 1) return null
            const from = $head.before(1)
            const node = state.doc.nodeAt(from)
            if (!node) return null
            return DecorationSet.create(state.doc, [
              Decoration.node(from, from + node.nodeSize, { class: 'doc-current' }),
            ])
          },
        },
      }),
    ]
  },
})

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let e = el?.parentElement; e; e = e.parentElement) {
    const o = getComputedStyle(e).overflowY
    if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e
  }
  return null
}

/** While `on`, typing (or moving with the keys) keeps the cursor's line at the middle. */
export function useTypewriter(editor: Editor | null, on: boolean) {
  useEffect(() => {
    if (!editor || !on) return
    let pointer = false
    const down = () => (pointer = true)
    const up = () => (pointer = false)
    const dom = editor.view.dom as HTMLElement
    dom.addEventListener('mousedown', down)
    window.addEventListener('mouseup', up)
    const centre = () => {
      if (editor.isDestroyed || pointer) return
      const scroller = scrollParent(dom)
      if (!scroller) return
      let top: number
      try {
        top = editor.view.coordsAtPos(editor.state.selection.head).top
      } catch {
        return
      }
      const box = scroller.getBoundingClientRect()
      const off = top - (box.top + scroller.clientHeight / 2)
      if (Math.abs(off) > 2) scroller.scrollTop += off
    }
    // After the browser has laid out the change.
    const later = () => requestAnimationFrame(centre)
    editor.on('selectionUpdate', later)
    editor.on('update', later)
    later()
    return () => {
      editor.off('selectionUpdate', later)
      editor.off('update', later)
      dom.removeEventListener('mousedown', down)
      window.removeEventListener('mouseup', up)
    }
  }, [editor, on])
}
