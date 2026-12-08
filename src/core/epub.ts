/**
 * A book as an ePub (D115): to read a draft on a phone, tablet or e-reader —
 * reading it somewhere new is a classic way to see it fresh. An ePub is a zip of
 * XHTML pages; each page of the book (split where a new page starts) becomes
 * one, with a table of contents from their headings. Pictures are left out.
 */
import { strToU8, zipSync, type Zippable } from 'fflate'
import { readText } from './mentions'
import type { RichContent } from './model/types'
import { toHtml } from './richText'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** HTML from the editor, made into XHTML: closed empty tags, no pictures. */
function xhtml(html: string): string {
  return html
    .replace(/<p class="picture"[^>]*>.*?<\/p>/g, '')
    .replace(/<img\b[^>]*>/g, '')
    .replace(/<br>/g, '<br/>')
    .replace(/<hr>/g, '<hr/>')
    .replace(/&nbsp;/g, '&#160;')
}

const page = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>
${body}
</body>
</html>
`

const STYLE = `body { font-family: serif; line-height: 1.5; margin: 0 5%; }
h1, h2, h3, h4 { text-align: center; font-weight: normal; margin: 2em 0 1em; }
h1 { font-size: 1.6em; } h2 { font-size: 1.35em; } h3 { font-size: 1.15em; }
p { margin: 0; text-indent: 1.5em; }
h1 + p, h2 + p, h3 + p, h4 + p, hr + p, p[style*="center"] + p { text-indent: 0; }
p[style*="center"], p[style*="right"] { text-indent: 0; }
hr { border: 0; text-align: center; margin: 1.2em 0; }
hr::after { content: "*   *   *"; white-space: pre; }
blockquote { margin: 1em 2em; }
ol.footnotes { font-size: 0.9em; }
`

/** Split the book where each new page starts; empty pieces are dropped. */
function pages(content: RichContent[]): RichContent[][] {
  const out: RichContent[][] = [[]]
  for (const n of content) {
    if (n.type === 'pageBreak') out.push([])
    else out.at(-1)!.push(n)
  }
  const hasWords = (nodes: RichContent[]) =>
    nodes.some((n) => n.type !== 'paragraph' || (n.content ?? []).length > 0)
  return out.filter(hasWords)
}

/**
 * The book's title, parts and chapters on a page (headings 1 to 3), in order,
 * with the number of each one's heading on the page. A chapter title right
 * under its "Chapter One" joins it: "Chapter One: The Harbour".
 */
function headingsOf(nodes: RichContent[]): Array<{ label: string; at: number }> {
  const out: Array<{ label: string; at: number; level: number }> = []
  let at = 0
  let prev: RichContent | undefined
  // Headings 1 to 3 get ids on the page, counted the same way.
  for (const n of nodes) {
    const level = Number(n.attrs?.level ?? 1)
    if (n.type === 'heading' && (level <= 3 || n.attrs?.chapterTitle)) {
      if (level <= 3) at++
      const label =
        (n.content ?? [])
          .map((c) => (c.type === 'text' ? (c.text ?? '') : readText(String(c.attrs?.label ?? ''))))
          .join('')
          .trim() || 'Untitled'
      const last = out.at(-1)
      if (n.attrs?.chapterTitle && last && prev?.type === 'heading') last.label += `: ${label}`
      else out.push({ label, at, level })
    }
    prev = n
  }
  return out
}

export function toEpub(book: {
  title: string
  author?: string
  content: RichContent | null | undefined
  /** A stable id for the book (the story's id), so readers know a new copy replaces the old. */
  id: string
  now: number
}): Uint8Array {
  const title = book.title || 'Untitled'
  const parts = pages(book.content?.content ?? [])
  const files: Zippable = {
    // Must come first, and not be compressed.
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(`<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`),
    'OEBPS/style.css': strToU8(STYLE),
  }
  const toc: Array<{ file: string; label: string }> = []
  parts.forEach((nodes, i) => {
    const file = `page-${String(i + 1).padStart(3, '0')}.xhtml`
    const labels = headingsOf(nodes)
    for (const h of labels) toc.push({ file: `${file}#h${h.at}`, label: h.label })
    // Give those headings ids, so the contents can point at each one.
    let n = 0
    const html = xhtml(toHtml({ type: 'doc', content: nodes })).replace(
      /<h([123])(?=[\s>])/g,
      (m) => `${m} id="h${++n}"`,
    )
    files[`OEBPS/${file}`] = strToU8(page(labels[0]?.label ?? title, html))
  })
  if (toc.length === 0 && parts.length) toc.push({ file: 'page-001.xhtml', label: title })
  files['OEBPS/nav.xhtml'] = strToU8(
    page(
      'Contents',
      `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
${toc.map((t) => `<li><a href="${t.file}">${esc(t.label)}</a></li>`).join('\n')}
</ol></nav>`,
    ),
  )
  const modified = new Date(book.now).toISOString().replace(/\.\d+Z$/, 'Z')
  const items = parts.map(
    (_, i) =>
      `<item id="p${i + 1}" href="page-${String(i + 1).padStart(3, '0')}.xhtml" media-type="application/xhtml+xml"/>`,
  )
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:omnia:${esc(book.id)}</dc:identifier>
    <dc:title>${esc(title)}</dc:title>
    ${book.author?.trim() ? `<dc:creator>${esc(book.author.trim())}</dc:creator>` : ''}
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
    ${items.join('\n    ')}
  </manifest>
  <spine>
    ${parts.map((_, i) => `<itemref idref="p${i + 1}"/>`).join('\n    ')}
  </spine>
</package>
`)
  return zipSync(files)
}
