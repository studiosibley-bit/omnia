import type { Editor } from '@tiptap/core'
import { Selection } from '@tiptap/pm/state'

/** Is this arrow key leaving the scene: past its end (1) or before its start (-1)? */
export function atEdge(editor: Editor, key: string): 1 | -1 | 0 {
  const { state, view } = editor
  const { selection, doc } = state
  if (!selection.empty) return 0
  const end = Selection.atEnd(doc)
  const start = Selection.atStart(doc)
  if (key === 'ArrowRight') return selection.head === end.head ? 1 : 0
  if (key === 'ArrowLeft') return selection.head === start.head ? -1 : 0
  if (key === 'ArrowDown')
    return selection.$head.sameParent(end.$head) && view.endOfTextblock('down') ? 1 : 0
  if (key === 'ArrowUp')
    return selection.$head.sameParent(start.$head) && view.endOfTextblock('up') ? -1 : 0
  return 0
}
