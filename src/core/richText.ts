/**
 * Stored writing (D67): rich text kept as ProseMirror/Tiptap JSON. These
 * helpers read and convert it without the editor, so search, word counts,
 * exports and tests don't need the editor library.
 */
import type { ID, RichContent } from './model/types'

/** The words a mention puts on the page: its short form if it has one, else the name (D104). */
export function mentionText(n: RichContent): string {
  return String(n.attrs?.shown || n.attrs?.label || '')
}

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

/** The same words without comment marks (a template or export shouldn't carry comments, D72). */
export function withoutComments(content: RichContent): RichContent {
  const walk = (n: RichContent): RichContent => {
    const marks = n.marks?.filter((m) => m.type !== 'comment')
    const out: RichContent = { ...n }
    if (n.marks) {
      if (marks?.length) out.marks = marks
      else delete out.marks
    }
    if (n.content) out.content = n.content.map(walk)
    return out
  }
  return walk(content)
}

/** Footnotes in a body, in order (D72). */
export function footnotesOf(content: RichContent | null | undefined): string[] {
  const out: string[] = []
  const walk = (n: RichContent) => {
    if (n.type === 'footnote') out.push(String(n.attrs?.note ?? ''))
    for (const c of n.content ?? []) walk(c)
  }
  if (content) walk(content)
  return out
}

/** The words as plain text, one block per line. */
export function toPlainText(content: RichContent | null | undefined): string {
  if (!content) return ''
  const out: string[] = []
  let line = ''
  const walk = (n: RichContent) => {
    if (n.type === 'text') line += n.text ?? ''
    else if (n.type === 'hardBreak') line += '\n'
    else if (n.type === 'mention') line += mentionText(n)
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
    // A footnote citing a source (audit L6).
    if (content.type === 'footnote' && typeof a.sourceId === 'string') a.sourceId = ref(a.sourceId)
    next.attrs = a
  }
  if (content.content) next.content = content.content.map((c) => mapContent(c, ref))
  return next
}

/**
 * A copy of a body whose mentions carry their entry's current name (B1). A
 * mention stores the name it had when it was made; the editor shows the
 * current one, so everything that leaves the editor — exports, the
 * manuscript, copy and paste — must too. Unchanged bodies come back as-is.
 */
export function withCurrentNames<T extends RichContent | null | undefined>(
  content: T,
  titleOf: (id: ID) => string | undefined,
): T {
  if (!content) return content
  const walk = (n: RichContent): RichContent => {
    if (n.type === 'mention') {
      const name = typeof n.attrs?.id === 'string' ? titleOf(n.attrs.id) : undefined
      return name && name !== n.attrs?.label ? { ...n, attrs: { ...n.attrs, label: name } } : n
    }
    if (!n.content) return n
    const kids = n.content.map(walk)
    return kids.some((k, i) => k !== n.content![i]) ? { ...n, content: kids } : n
  }
  return walk(content) as T
}

/** Names for `withCurrentNames`, read from a space. */
export function namesIn(doc: { entities: Record<ID, { title: string }> }) {
  return (id: ID) => doc.entities[id]?.title || undefined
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

/**
 * Prose (paragraphs separated by blank lines) to a body; a single line break
 * inside a paragraph is kept as a line break. Used for scene drafts written
 * before the Writing Studio (D69) and plain-text imports.
 */
export function fromProse(text: string): RichContent {
  const paras = text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (!paras.length) return emptyContent()
  return {
    type: 'doc',
    content: paras.map((p) => {
      const lines = p.split('\n')
      const content: RichContent[] = []
      lines.forEach((l, i) => {
        if (i > 0) content.push({ type: 'hardBreak' })
        if (l) content.push({ type: 'text', text: l })
      })
      return { type: 'paragraph', content }
    }),
  }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Simple, faithful HTML for a body: headings, paragraphs, emphasis, lists, quotes, breaks. */
const SCRIPT_BLOCKS = new Set([
  'sceneHeading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'shot',
  'actHeading',
])

export function toHtml(
  content: RichContent | null | undefined,
  opts: {
    /** Where a stored picture can be found (a data: URL when printing, D73). */
    imageSrc?: (imageId: string) => string | undefined
    /** Script lines (by position) whose character cue shows (CONT'D) (D124). */
    contd?: ReadonlySet<number>
    /** Scripts: each line's scene number (headings), by index (D125). */
    numbers?: ReadonlyArray<string | null>
    /** Scripts: lines changed in the current revision, by index (D125). */
    changed?: ReadonlySet<number>
  } = {},
): string {
  let fn = 0
  const inline = (nodes: RichContent[] = []): string =>
    nodes
      .map((n) => {
        if (n.type === 'hardBreak') return '<br>'
        if (n.type === 'mention') return esc(mentionText(n))
        if (n.type === 'footnote') {
          fn++
          return `<sup><a href="#fn${fn}" id="ref${fn}">${fn}</a></sup>`
        }
        if (n.type !== 'text') return inline(n.content)
        let t = esc(n.text ?? '')
        for (const m of n.marks ?? []) {
          if (m.type === 'bold') t = `<strong>${t}</strong>`
          else if (m.type === 'italic') t = `<em>${t}</em>`
          else if (m.type === 'underline') t = `<u>${t}</u>`
          else if (m.type === 'strike') t = `<s>${t}</s>`
          // Only web and email links (never script: links) make it into HTML.
          else if (
            m.type === 'link' &&
            typeof m.attrs?.href === 'string' &&
            /^(https?:|mailto:)/i.test(m.attrs.href)
          )
            t = `<a href="${esc(m.attrs.href)}">${t}</a>`
        }
        return t
      })
      .join('')
  const align = (n: RichContent) => {
    const css: string[] = []
    const a = String(n.attrs?.textAlign ?? '')
    if (/^(center|right|justify)$/.test(a)) css.push(`text-align:${a}`)
    const indent = Number(n.attrs?.indent ?? 0)
    if (indent > 0) css.push(`margin-left:${Math.min(8, indent) * 2}em`)
    return css.length ? ` style="${css.join(';')}"` : ''
  }
  const block = (n: RichContent, at = -1): string => {
    // A script's lines keep their element, so a page can lay them out as a screenplay (D124).
    if (SCRIPT_BLOCKS.has(n.type)) {
      const contd = n.type === 'character' && opts.contd?.has(at) ? ' data-contd' : ''
      const num = opts.numbers?.[at]
      const marks =
        (num ? ` data-n="${esc(num)}"` : '') + (opts.changed?.has(at) ? ' data-changed' : '')
      return `<p data-el="${n.type}"${contd}${marks}>${inline(n.content)}</p>`
    }
    switch (n.type) {
      case 'heading': {
        const l = Math.min(6, Number(n.attrs?.level ?? 2))
        return `<h${l}${align(n)}>${inline(n.content)}</h${l}>`
      }
      case 'paragraph':
        return `<p${align(n)}>${inline(n.content)}</p>`
      case 'blockquote':
        return `<blockquote>${(n.content ?? []).map(block).join('')}</blockquote>`
      case 'bulletList':
        return `<ul>${(n.content ?? []).map(block).join('')}</ul>`
      case 'orderedList':
        return `<ol>${(n.content ?? []).map(block).join('')}</ol>`
      case 'listItem':
        return `<li>${(n.content ?? []).map(block).join('')}</li>`
      case 'horizontalRule':
        return '<hr>'
      case 'pageBreak':
        return '<div class="page-break" style="break-after:page"></div>'
      case 'image': {
        const src = n.attrs?.imageId ? opts.imageSrc?.(String(n.attrs.imageId)) : undefined
        if (!src) return ''
        const w = Math.min(100, Math.max(10, Number(n.attrs?.width ?? 100)))
        const where =
          n.attrs?.align === 'left' ? 'left' : n.attrs?.align === 'right' ? 'right' : 'center'
        return `<p class="picture" style="text-align:${where}"><img src="${esc(src)}" alt="${esc(String(n.attrs?.alt ?? ''))}" style="width:${w}%"></p>`
      }
      case 'table':
        return `<table>${(n.content ?? []).map(block).join('')}</table>`
      case 'tableRow':
        return `<tr>${(n.content ?? []).map(block).join('')}</tr>`
      case 'tableCell':
      case 'tableHeader': {
        const tag = n.type === 'tableHeader' ? 'th' : 'td'
        return `<${tag}>${(n.content ?? []).map(block).join('')}</${tag}>`
      }
      default:
        return n.content ? `<p>${inline(n.content)}</p>` : ''
    }
  }
  const body = (content?.content ?? []).map((n, i) => block(n, i)).join('\n')
  const notes = footnotesOf(content)
  if (!notes.length) return body
  return `${body}\n<hr>\n<ol class="footnotes">${notes
    .map((t, i) => `<li id="fn${i + 1}">${esc(t)}</li>`)
    .join('')}</ol>`
}

/** Simple Markdown for a body. */
export function toMarkdown(content: RichContent | null | undefined): string {
  let fn = 0
  const inline = (nodes: RichContent[] = []): string =>
    nodes
      .map((n) => {
        if (n.type === 'hardBreak') return '  \n'
        if (n.type === 'mention') return mentionText(n)
        if (n.type === 'footnote') return `[^${++fn}]`
        if (n.type !== 'text') return inline(n.content)
        let t = n.text ?? ''
        for (const m of n.marks ?? []) {
          if (m.type === 'bold') t = `**${t}**`
          else if (m.type === 'italic') t = `*${t}*`
          else if (m.type === 'strike') t = `~~${t}~~`
          else if (m.type === 'link' && typeof m.attrs?.href === 'string')
            t = `[${t}](${m.attrs.href})`
        }
        return t
      })
      .join('')
  const block = (n: RichContent, prefix = ''): string => {
    switch (n.type) {
      case 'heading':
        return `${'#'.repeat(Math.min(6, Number(n.attrs?.level ?? 2)))} ${inline(n.content)}`
      case 'blockquote':
        return (n.content ?? []).map((c) => `> ${block(c)}`).join('\n>\n')
      case 'bulletList':
        return (n.content ?? [])
          .map(
            (c) => `${prefix}- ${(c.content ?? []).map((x) => block(x, prefix + '  ')).join('\n')}`,
          )
          .join('\n')
      case 'orderedList':
        return (n.content ?? [])
          .map(
            (c, i) =>
              `${prefix}${i + 1}. ${(c.content ?? []).map((x) => block(x, prefix + '   ')).join('\n')}`,
          )
          .join('\n')
      case 'horizontalRule':
        return '---'
      case 'pageBreak':
        return ''
      default:
        return n.content ? inline(n.content) : ''
    }
  }
  const body = (content?.content ?? [])
    .map((n) => block(n))
    .filter((s, i, a) => s || a[i - 1])
    .join('\n\n')
    .trim()
  const notes = footnotesOf(content)
  return notes.length
    ? `${body}\n\n${notes.map((t, i) => `[^${i + 1}]: ${t.replace(/\n+/g, ' ')}`).join('\n')}`
    : body
}
