/**
 * Stored writing (D67): rich text kept as ProseMirror/Tiptap JSON. These
 * helpers read and convert it without the editor, so search, word counts,
 * exports and tests don't need the editor library.
 */
import type { ID, RichContent } from './model/types'

/** A new, empty document body. */
export function emptyContent(): RichContent {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

/** Plain text to a body: a blank line (or a single line break) starts a new paragraph. */
export function fromPlainText(text: string): RichContent {
  const paras = text
    .replace(/\r\n?/g, '\n')
    .split(/\n/)
    .map((p) => p.trimEnd())
  const content: RichContent[] = []
  for (const p of paras) {
    if (p === '' && content.length && content[content.length - 1]!.content === undefined) continue
    content.push(
      p ? { type: 'paragraph', content: [{ type: 'text', text: p }] } : { type: 'paragraph' },
    )
  }
  // Drop trailing empty paragraphs, keep at least one.
  while (content.length > 1 && !content[content.length - 1]!.content) content.pop()
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

const BLOCKS = new Set([
  'paragraph',
  'heading',
  'blockquote',
  'listItem',
  'tableCell',
  'tableHeader',
  'codeBlock',
  'horizontalRule',
  'pageBreak',
  // Screenplay elements (D67).
  'sceneHeading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'shot',
])

/** The words as plain text, one block per line. */
export function toPlainText(content: RichContent | null | undefined): string {
  if (!content) return ''
  const out: string[] = []
  let line = ''
  const walk = (n: RichContent) => {
    if (n.type === 'text') line += n.text ?? ''
    else if (n.type === 'hardBreak') line += '\n'
    else if (n.type === 'mention') line += String(n.attrs?.label ?? '')
    else if (n.type === 'footnote') return // footnotes aren't part of the running text
    for (const c of n.content ?? []) walk(c)
    if (BLOCKS.has(n.type)) {
      out.push(line)
      line = ''
    }
  }
  walk(content)
  if (line) out.push(line)
  return out.join('\n')
}

/** Words in a body (footnotes not counted, like most word processors' main count). */
export function countWords(content: RichContent | null | undefined): number {
  const text = toPlainText(content).trim()
  if (!text) return 0
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

/** Characters, with and without spaces. */
export function countCharacters(content: RichContent | null | undefined) {
  const text = toPlainText(content).replace(/\n/g, '')
  return { withSpaces: text.length, withoutSpaces: text.replace(/\s/g, '').length }
}

/** Pictures stored in the app that a body shows (by id). */
export function contentImageIds(content: RichContent): ID[] {
  const ids: ID[] = []
  const walk = (n: RichContent) => {
    if (n.type === 'image' && typeof n.attrs?.imageId === 'string') ids.push(n.attrs.imageId)
    for (const c of n.content ?? []) walk(c)
  }
  walk(content)
  return ids
}

/** A copy of a body with the ids it refers to (pictures, mentioned entries) mapped through `ref`. */
export function mapContent(content: RichContent, ref: (id: ID) => ID): RichContent {
  const attrs = content.attrs
  const next: RichContent = { ...content }
  if (attrs) {
    const a = { ...attrs }
    if (typeof a.imageId === 'string') a.imageId = ref(a.imageId)
    if (content.type === 'mention' && typeof a.id === 'string') a.id = ref(a.id)
    next.attrs = a
  }
  if (content.content) next.content = content.content.map((c) => mapContent(c, ref))
  return next
}

/** The headings in a body, for a document outline: level, text, and position among blocks. */
export function headingsOf(content: RichContent | null | undefined) {
  const out: Array<{ level: number; text: string; index: number }> = []
  ;(content?.content ?? []).forEach((n, index) => {
    if (n.type === 'heading' || n.type === 'sceneHeading') {
      const text = toPlainText({ type: 'doc', content: [n] }).trim()
      if (text) out.push({ level: Number(n.attrs?.level ?? 1), text, index })
    }
  })
  return out
}
