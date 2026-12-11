/**
 * Getting writing in and out (D73, D86): export a document as PDF, Word,
 * Markdown, plain text, Fountain or Final Draft, or print it; import Word, Markdown, HTML,
 * plain text, Fountain and Final Draft files as new documents.
 */
import { isTauri } from '@tauri-apps/api/core'
import { generateJSON, type AnyExtension } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import type {
  ID,
  RichContent,
  WritingDoc,
  WritingKind,
  WritingSettings,
} from '../../../core/model/types'
import {
  exportMarkdown,
  exportText,
  fileName,
  fromFountain,
  printHtml,
  toFountain,
} from '../../../core/documentExport'
import { fromFdx, toFdx } from '../../../core/fdx'
import { scriptFromDocx, tidyDocx } from '../../../core/docxScript'
import { countWords, fromPlainText } from '../../../core/richText'
import { isScript, settingsOf } from '../../../core/writing'
import { saveFile } from '../../../ui/download'
import { toast } from '../../../ui/toast'
import { prepareImage } from '../../../ui/images'
import { documentExtensions } from '../editor/extensions'

type Doc = Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>
type LoadImage = (id: string) => Promise<{ data: ArrayBuffer; mime: string } | undefined>

export type ExportFormat = 'docx' | 'pdf' | 'md' | 'txt' | 'fountain' | 'fdx' | 'print'

export function exportFormats(kind: WritingKind): Array<{ format: ExportFormat; label: string }> {
  return isScript(kind)
    ? [
        { format: 'pdf', label: 'PDF (.pdf)' },
        { format: 'docx', label: 'Word document (.docx)' },
        { format: 'fdx', label: 'Final Draft (.fdx)' },
        { format: 'fountain', label: 'Fountain (.fountain) — for other screenwriting apps' },
        { format: 'txt', label: 'Plain text (.txt)' },
        { format: 'print', label: 'Print…' },
      ]
    : [
        { format: 'pdf', label: 'PDF (.pdf)' },
        { format: 'docx', label: 'Word document (.docx)' },
        { format: 'md', label: 'Markdown (.md)' },
        { format: 'txt', label: 'Plain text (.txt)' },
        { format: 'print', label: 'Print…' },
      ]
}

const bytes = (text: string) => new TextEncoder().encode(text)

/** Export (or print) a document as it is set up. */
export async function exportDocument(d: Doc, format: ExportFormat, loadImage: LoadImage) {
  const title = d.title || 'Untitled'
  switch (format) {
    case 'docx': {
      // Word's library is large: loaded only when someone exports to Word.
      const { browserImageLoader, toDocx } = await import('./docx')
      const blob = await toDocx(d, browserImageLoader(loadImage))
      await saveFile(
        new Uint8Array(await blob.arrayBuffer()),
        fileName(title, 'docx'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
      return
    }
    case 'pdf': {
      // Also loaded only when needed: the PDF maker and its fonts.
      const { browserPdfImageLoader, toPdf } = await import('./pdf')
      // A whole book takes a few seconds to lay out (about 3 for 150,000 words,
      // D109), and the app can't respond meanwhile: say so first, and let it show.
      if (countWords(d.content) > 20_000) {
        toast('Making the PDF… this takes a few seconds for a long book.')
        await new Promise((r) => setTimeout(r, 60))
      }
      const blob = await toPdf(d, browserPdfImageLoader(loadImage))
      await saveFile(
        new Uint8Array(await blob.arrayBuffer()),
        fileName(title, 'pdf'),
        'application/pdf',
      )
      return
    }
    case 'print':
      return printDocument(printHtml(d, { imageSrc: await imageSources(d.content, loadImage) }))
    case 'md':
      return saveFile(bytes(exportMarkdown(d)), fileName(title, 'md'), 'text/markdown')
    case 'fdx':
      return saveFile(
        bytes(toFdx(d.content, settingsOf(d).titlePage, d.title, settingsOf(d))),
        fileName(title, 'fdx'),
        'application/xml',
      )
    case 'fountain':
      return saveFile(
        bytes(toFountain(d.content, settingsOf(d).titlePage, d.title, settingsOf(d))),
        fileName(title, 'fountain'),
        'text/plain',
      )
    case 'txt':
      return saveFile(bytes(exportText(d)), fileName(title, 'txt'), 'text/plain')
  }
}

/** Pictures as data: URLs, so the printed page carries them. */
async function imageSources(content: RichContent | null, load: LoadImage) {
  const ids = new Set<string>()
  const walk = (n: RichContent) => {
    if (n.type === 'image' && n.attrs?.imageId) ids.add(String(n.attrs.imageId))
    n.content?.forEach(walk)
  }
  if (content) walk(content)
  const urls = new Map<string, string>()
  for (const id of ids) {
    const img = await load(id).catch(() => undefined)
    if (!img) continue
    const url = await new Promise<string>((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => resolve('')
      r.readAsDataURL(new Blob([img.data], { type: img.mime }))
    })
    if (url) urls.set(id, url)
  }
  return (id: string) => urls.get(id)
}

/**
 * Open the print dialog for a page of HTML (choose "Save as PDF" there). It's
 * printed from a hidden frame, so the app itself never shows in the print.
 */
export async function printDocument(html: string): Promise<void> {
  if (isTauri()) return printInWindow(html)
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(frame)
  await new Promise<void>((resolve) => {
    frame.onload = () => resolve()
    frame.srcdoc = html
  })
  const win = frame.contentWindow
  const fdoc = frame.contentDocument
  if (!win || !fdoc) {
    frame.remove()
    return
  }
  // Fonts and pictures first, or the print can come out without them.
  await fdoc.fonts?.ready.catch(() => undefined)
  await Promise.all(
    Array.from(fdoc.images).map((img) => (img.complete ? null : img.decode().catch(() => null))),
  )
  const done = () => setTimeout(() => frame.remove(), 500)
  win.addEventListener('afterprint', done, { once: true })
  win.focus()
  win.print()
  // Some browsers don't send afterprint; tidy up eventually either way.
  setTimeout(() => frame.isConnected && frame.remove(), 120_000)
}

/**
 * The desktop app (D99): on a Mac the window's own print is the only one that
 * reaches the print system, and a hidden frame can't use it. So the page goes
 * into the window itself — never seen on screen, and the only thing printed.
 * It stays (hidden) until the next print, since the print window reads it late.
 */
async function printInWindow(html: string): Promise<void> {
  document.getElementById('omnia-print')?.remove()
  document.getElementById('omnia-print-style')?.remove()
  const page = new DOMParser().parseFromString(html, 'text/html')
  const css = Array.from(page.querySelectorAll('style'))
    .map((s) => s.textContent ?? '')
    .join('\n')
    .replace(/\bbody\s*>/g, '#omnia-print >')
  const style = document.createElement('style')
  style.id = 'omnia-print-style'
  style.textContent =
    `#omnia-print{display:none}` +
    `@media print{body>*:not(#omnia-print){display:none!important}` +
    `#omnia-print{display:block;height:100%}${css}}`
  const holder = document.createElement('div')
  holder.id = 'omnia-print'
  holder.setAttribute('aria-hidden', 'true')
  holder.innerHTML = page.body.innerHTML
  document.head.append(style)
  document.body.append(holder)
  await document.fonts?.ready.catch(() => undefined)
  await Promise.all(
    Array.from(holder.querySelectorAll('img')).map((img) =>
      img.complete ? null : img.decode().catch(() => null),
    ),
  )
  // The print's name (and a saved PDF's) comes from the window title.
  const title = document.title
  if (page.title) document.title = page.title
  window.print()
  setTimeout(() => {
    if (document.title === page.title) document.title = title
  }, 3000)
}

/* ------------------------------------------------------------------ */
/* Import                                                               */
/* ------------------------------------------------------------------ */

export interface Imported {
  title: string
  kind: WritingKind
  content: RichContent
  settings?: WritingSettings
  /** Things that didn't come across (shown to the person). */
  notes: string[]
}

export const IMPORT_ACCEPT =
  '.docx,.md,.markdown,.txt,.text,.fountain,.spmd,.fdx,.html,.htm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain,text/html'

type SaveImage = (image: {
  data: ArrayBuffer
  mime: string
  width: number
  height: number
}) => Promise<ID>

const extensions = (): AnyExtension[] => documentExtensions()
const baseName = (name: string) => name.replace(/\.[^.]+$/, '').trim() || 'Imported'

/** HTML → our document content (only what the editor knows survives). */
export function htmlToContent(html: string): RichContent {
  // A picture alone in a paragraph (how Word and Markdown wrap them) stands on its own.
  const dom = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  dom.querySelectorAll('p').forEach((p) => {
    const img = p.querySelector(':scope > img')
    if (img && p.children.length === 1 && !(p.textContent ?? '').trim()) p.replaceWith(img)
  })
  const json = generateJSON(dom.body.innerHTML, extensions()) as RichContent
  // Pictures keep only their stored id (never an outside address).
  const clean = (n: RichContent): RichContent => {
    if (n.type === 'image') return { ...n, attrs: { ...n.attrs, src: null } }
    return n.content ? { ...n, content: n.content.map(clean) } : n
  }
  const out = clean(json)
  const pictures = (n: RichContent): RichContent | null => {
    if (n.type === 'image' && !n.attrs?.imageId) return null
    if (!n.content) return n
    return { ...n, content: n.content.map(pictures).filter((c): c is RichContent => !!c) }
  }
  const final = pictures(out)!
  return final.content?.length ? final : { type: 'doc', content: [{ type: 'paragraph' }] }
}

/** Markdown footnotes ([^1] … [^1]: note) become our footnotes. */
function markdownFootnotes(md: string): string {
  const notes = new Map<string, string>()
  const body = md.replace(/^\[\^([^\]]+)\]:\s*(.+)$/gm, (_m, id: string, text: string) => {
    notes.set(id, text.trim())
    return ''
  })
  const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  return body.replace(/\[\^([^\]]+)\]/g, (m, id: string) =>
    notes.has(id) ? `<sup data-footnote="" data-note="${attr(notes.get(id)!)}"></sup>` : m,
  )
}

export function markdownToContent(md: string): RichContent {
  const marked = new MarkdownManager({ extensions: [] }).instance
  const html = marked.parse(markdownFootnotes(md), { async: false }) as string
  return htmlToContent(html)
}

/** Word's footnotes (as mammoth writes them) become our footnotes; the list at the end goes. */
function wordFootnotes(html: string): string {
  const dom = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const notes = new Map<string, string>()
  dom.querySelectorAll('li[id^="footnote-"], li[id^="endnote-"]').forEach((li) => {
    li.querySelectorAll('a[href^="#footnote-ref"], a[href^="#endnote-ref"]').forEach((a) =>
      a.remove(),
    )
    notes.set(li.id, (li.textContent ?? '').trim())
  })
  dom.querySelectorAll('sup').forEach((sup) => {
    const a = sup.querySelector('a[href^="#footnote-"], a[href^="#endnote-"]')
    const id = a?.getAttribute('href')?.slice(1)
    if (!id || !notes.has(id)) return
    const marker = dom.createElement('sup')
    marker.setAttribute('data-footnote', '')
    marker.setAttribute('data-note', notes.get(id)!)
    sup.replaceWith(marker)
  })
  dom.querySelectorAll('li[id^="footnote-"], li[id^="endnote-"]').forEach((li) => {
    const list = li.parentElement
    li.remove()
    if (list && !list.children.length) list.remove()
  })
  // Pictures saved during conversion carry their id.
  dom.querySelectorAll('img[src^="studio-image:"]').forEach((img) => {
    img.setAttribute('data-image-id', img.getAttribute('src')!.slice('studio-image:'.length))
  })
  return dom.body.innerHTML
}

async function docxToContent(data: ArrayBuffer, saveImage: SaveImage, notes: string[]) {
  const mammoth = (await import('mammoth')).default
  let skipped = 0
  const result = await mammoth
    .convertToHtml(
      // The app gives mammoth an ArrayBuffer; its Node build (tests) wants a Buffer.
      typeof globalThis.Buffer === 'function'
        ? { buffer: globalThis.Buffer.from(data) }
        : { arrayBuffer: data },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          try {
            const buf = await image.readAsArrayBuffer()
            const file = new File([buf], 'picture', { type: image.contentType })
            const id = await saveImage(await prepareImage(file, 2000))
            return { src: `studio-image:${id}` }
          } catch {
            skipped++
            return { src: '' }
          }
        }),
      },
    )
    .catch(() => {
      throw new Error(
        'This Word file couldn’t be read. Try opening it in Word or Pages and saving it again as a .docx.',
      )
    })
  if (skipped) notes.push(`${skipped} picture${skipped === 1 ? '' : 's'} couldn’t be brought in.`)
  return htmlToContent(wordFootnotes(result.value))
}

/** Read a file as a new document. */
export async function importFile(file: File, saveImage: SaveImage): Promise<Imported> {
  const ext = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? ''
  const title = baseName(file.name)
  const notes: string[] = []
  if (ext === 'docx') {
    // Files from other apps are mended first (D122); a screenplay comes in as one.
    const bytes = tidyDocx(new Uint8Array(await file.arrayBuffer()))
    const script = scriptFromDocx(bytes)
    if (script)
      return {
        title: script.titlePage.title || title,
        kind: 'screenplay',
        content: script.content,
        settings: Object.keys(script.titlePage).length
          ? { titlePage: script.titlePage }
          : undefined,
        notes,
      }
    const data = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    const content = await docxToContent(data, saveImage, notes)
    return { title, kind: 'custom', content, notes }
  }
  if (ext === 'doc')
    throw new Error('Old Word files (.doc) can’t be read — save it as .docx in Word first.')
  const text = await file.text()
  if (ext === 'fdx') {
    // A Final Draft script, with its title page and scene numbers (D126).
    const f = fromFdx(text)
    return {
      title: f.title || title,
      kind: 'screenplay',
      content: f.content,
      settings: Object.keys(f.settings).length ? f.settings : undefined,
      notes,
    }
  }
  if (ext === 'fountain' || ext === 'spmd') {
    const f = fromFountain(text)
    return {
      title: f.title || title,
      kind: 'screenplay',
      content: f.content,
      settings: Object.keys(f.titlePage).length ? { titlePage: f.titlePage } : undefined,
      notes,
    }
  }
  if (ext === 'md' || ext === 'markdown')
    return { title, kind: 'custom', content: markdownToContent(text), notes }
  if (ext === 'html' || ext === 'htm')
    return { title, kind: 'custom', content: htmlToContent(text), notes }
  if (ext === 'txt' || ext === 'text' || !ext)
    return { title, kind: 'custom', content: fromPlainText(text.replace(/\r\n?/g, '\n')), notes }
  throw new Error(`“${file.name}” isn’t a kind of file Omnia can read.`)
}
