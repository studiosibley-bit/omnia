/**
 * PDF export (D86): a real .pdf file, made in the browser with pdfmake, laid
 * out like the printed page — paper, orientation, margins, font, size, line
 * and paragraph spacing, book indents, header, footer, page numbers,
 * headings, emphasis, links, lists, quotes, tables, pictures, page breaks and
 * footnotes (numbered at the end, as when printing). Screenplays come out in
 * screenplay format: Courier 12, industry indents, a title page, and page
 * numbers top right from page 2.
 *
 * It uses the three fonts every PDF reader has (Times, Helvetica, Courier),
 * so files stay small and look the same everywhere: serif choices print in
 * Times, sans choices in Helvetica.
 */
import type { PdfMake } from 'pdfmake/build/pdfmake'
import type { RichContent, TitlePage, WritingDoc } from '../../../core/model/types'
import { marginsOf, PAPERS, pageSize } from '../../../core/pageSetup'
import { scriptPages } from '../../../core/documentExport'
import { revisionLabel } from '../../../core/production'
import { mentionText } from '../../../core/richText'
import { isScriptElement, type ScriptElement } from '../../../core/screenplay'
import { isScript, settingsOf } from '../../../core/writing'

type Doc = Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>
type Node = Record<string, unknown>
type Inline = string | Node

const PT = 72 // points per inch

/** A picture ready for the PDF: a PNG or JPEG data: URL and its size in pixels. */
export interface PdfImage {
  url: string
  width: number
  height: number
}

type Font = 'Times' | 'Helvetica' | 'Courier'

/** Line box of each font as a share of its size (ascender − descender): CSS line-height → pdfmake's. */
const LINE_BOX: Record<Font, number> = { Times: 0.9, Helvetica: 0.925, Courier: 0.786 }

export function pdfFont(key: string | undefined): Font {
  if (key === 'sans' || key === 'helvetica') return 'Helvetica'
  if (key === 'courier') return 'Courier'
  return 'Times'
}

/* ---------- Characters ---------- */

// The standard PDF fonts carry Western European letters and punctuation (WinAnsi).
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ')
const SWAP: Record<string, string> = {
  '‐': '-',
  '‑': '-',
  '‒': '–',
  '―': '—',
  '′': '’',
  '″': '”',
  '−': '-',
  '→': '->',
  '←': '<-',
  '•': '•',
  '◦': '•',
  '▪': '•',
  '­': '',
  '​': '',
  '‍': '',
  '﻿': '',
  ' ': '\n',
  ' ': '\n',
  '\t': '    ',
}

function encodable(ch: string): boolean {
  const c = ch.codePointAt(0)!
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || c === 10 || WIN_ANSI_EXTRA.has(ch)
}

/** Text the standard fonts can draw: accents folded where needed, anything else as "?". */
export function pdfText(text: string): string {
  let out = ''
  for (const ch of text) {
    if (encodable(ch)) out += ch
    else if (ch in SWAP) out += SWAP[ch]
    else {
      // "ā" → "a", "ﬁ" → "fi"; what can't be written plainly shows as "?".
      const plain = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '')
      out += plain && [...plain].every(encodable) ? plain : /\p{M}/u.test(ch) ? '' : '?'
    }
  }
  return out
}

/* ---------- Prose ---------- */

interface Ctx {
  pt: number
  notes: string[]
  images: Map<string, PdfImage | null>
  /** Text width in points (pictures are fitted to it). */
  textWidth: number
  indent: boolean
  paraAfter: number
  breakNext: boolean
  /** The font's line box (see LINE_BOX). */
  lineBox: number
}

function runs(nodes: RichContent[] = [], ctx: Ctx, base: Node = {}): Inline[] {
  const out: Inline[] = []
  for (const n of nodes) {
    if (n.type === 'hardBreak') {
      out.push({ text: '\n', ...base })
      continue
    }
    if (n.type === 'footnote') {
      ctx.notes.push(String(n.attrs?.note ?? ''))
      out.push({ text: String(ctx.notes.length), sup: true, ...base })
      continue
    }
    if (n.type === 'mention') {
      out.push({ text: pdfText(mentionText(n)), ...base })
      continue
    }
    if (n.type !== 'text') {
      out.push(...runs(n.content, ctx, base))
      continue
    }
    const has = (t: string) => n.marks?.some((m) => m.type === t)
    const href = n.marks?.find((m) => m.type === 'link')?.attrs?.href
    const link = typeof href === 'string' && /^(https?:|mailto:)/i.test(href) ? href : undefined
    const run: Node = { ...base, text: pdfText(n.text ?? '') }
    if (has('bold')) run.bold = true
    if (has('italic')) run.italics = true
    if (has('underline') || link) run.decoration = 'underline'
    else if (has('strike')) run.decoration = 'lineThrough'
    if (has('superscript')) run.sup = true
    if (has('subscript')) run.sub = true
    if (link) run.link = link
    out.push(run)
  }
  return out
}

const ALIGN = new Set(['center', 'right', 'justify'])

function blocks(nodes: RichContent[] = [], ctx: Ctx, inQuote = false): Node[] {
  const out: Node[] = []
  let first = true
  const push = (b: Node) => {
    if (ctx.breakNext) {
      b.pageBreak = 'before'
      ctx.breakNext = false
    }
    out.push(b)
  }
  // Headings that end a page on purpose (a chapter not written yet) stay
  // where they are: only a heading the words run on from moves to the next page.
  const keepHeadings = () => {
    for (let k = out.length - 1; k >= 0 && out[k]!.headlineLevel; k--) delete out[k]!.headlineLevel
  }
  const pt = ctx.pt
  for (const n of nodes) {
    const align = String(n.attrs?.textAlign ?? '')
    const alignment = ALIGN.has(align) ? { alignment: align } : {}
    const level = Math.min(8, Math.max(0, Number(n.attrs?.indent ?? 0)))
    switch (n.type) {
      case 'heading': {
        const l = Math.min(4, Math.max(1, Number(n.attrs?.level ?? 2)))
        const size = pt * [2, 1.5, 1.2, 1][l - 1]!
        let text = runs(n.content, ctx)
        if (l === 4)
          text = text.map((r) =>
            typeof r === 'string'
              ? r.toUpperCase()
              : { ...r, text: String(r.text ?? '').toUpperCase(), characterSpacing: size * 0.06 },
          )
        push({
          text: text.length ? text : ' ',
          fontSize: size,
          bold: true,
          lineHeight: 1.25 / ctx.lineBox,
          margin: [level * 36, out.length ? size * 1.4 : 0, 0, size * 0.5],
          headlineLevel: l,
          ...alignment,
        })
        first = true
        continue
      }
      case 'paragraph': {
        const book = ctx.indent && !first && !inQuote && !align
        push({
          text: n.content?.length ? runs(n.content, ctx) : ' ',
          margin: [level * 36, 0, 0, ctx.paraAfter],
          ...(book ? { leadingIndent: 36 } : {}),
          ...alignment,
        })
        first = false
        continue
      }
      case 'blockquote':
        push({
          stack: blocks(n.content, ctx, true),
          italics: true,
          margin: [pt * 2, pt * 0.5, 0, pt * 0.5],
        })
        first = true
        continue
      case 'bulletList':
      case 'orderedList': {
        const items = (n.content ?? []).map((item) => {
          const parts = blocks(item.content, { ...ctx, indent: false, paraAfter: pt * 0.25 })
          return parts.length === 1 ? parts[0]! : { stack: parts }
        })
        push({
          [n.type === 'bulletList' ? 'ul' : 'ol']: items,
          margin: [level * 36 + 4, 0, 0, Math.max(ctx.paraAfter, pt * 0.4)],
        })
        first = false
        continue
      }
      case 'horizontalRule':
        push({ text: '*   *   *', alignment: 'center', margin: [0, pt * 1.5, 0, pt * 1.5] })
        first = true
        continue
      case 'pageBreak':
        ctx.breakNext = true
        first = true
        keepHeadings()
        continue
      case 'image': {
        const img = n.attrs?.imageId ? ctx.images.get(String(n.attrs.imageId)) : null
        if (!img) continue
        const share = Math.min(100, Math.max(10, Number(n.attrs?.width ?? 100))) / 100
        const width = Math.min(img.width * 0.75, ctx.textWidth * share)
        push({
          image: img.url,
          width,
          alignment:
            n.attrs?.align === 'left' || n.attrs?.align === 'right' ? n.attrs.align : 'center',
          margin: [0, 0, 0, ctx.paraAfter || pt * 0.6],
        })
        continue
      }
      case 'table': {
        const table = tableOf(n, ctx)
        if (table) push(table)
        first = true
        continue
      }
      default:
        if (n.content) {
          push({ text: runs(n.content, ctx), margin: [0, 0, 0, ctx.paraAfter] })
          first = false
        }
    }
  }
  // …and so do headings at the very end.
  if (!inQuote) keepHeadings()
  return out
}

/** A table, with spanned cells laid out the way pdfmake wants (placeholders under spans). */
function tableOf(n: RichContent, ctx: Ctx): Node | null {
  const rows = n.content ?? []
  if (!rows.length) return null
  const taken: boolean[][] = rows.map(() => [])
  const body: Node[][] = rows.map(() => [])
  rows.forEach((row, r) => {
    let c = 0
    for (const cell of row.content ?? []) {
      while (taken[r]![c]) body[r]![c++] = {}
      const colSpan = Math.max(1, Number(cell.attrs?.colspan ?? 1) || 1)
      const rowSpan = Math.min(rows.length - r, Math.max(1, Number(cell.attrs?.rowspan ?? 1) || 1))
      const inner = blocks(cell.content, { ...ctx, indent: false, paraAfter: 0, breakNext: false })
      body[r]![c] = {
        stack: inner.length ? inner : [{ text: ' ' }],
        ...(cell.type === 'tableHeader' ? { bold: true } : {}),
        ...(colSpan > 1 ? { colSpan } : {}),
        ...(rowSpan > 1 ? { rowSpan } : {}),
      }
      for (let y = r; y < r + rowSpan; y++)
        for (let x = c; x < c + colSpan; x++) if (y !== r || x !== c) taken[y]![x] = true
      for (let x = 1; x < colSpan; x++) body[r]![c + x] = {}
      c += colSpan
    }
  })
  const cols = Math.max(...body.map((r, i) => Math.max(r.length, taken[i]!.length)))
  for (const row of body) for (let x = 0; x < cols; x++) row[x] ??= {}
  const line = () => 0.75
  return {
    table: { widths: Array.from({ length: cols }, () => '*'), body },
    layout: {
      hLineWidth: line,
      vLineWidth: line,
      hLineColor: () => '#999999',
      vLineColor: () => '#999999',
      paddingLeft: () => 4.5,
      paddingRight: () => 4.5,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    lineHeight: 1.3 / ctx.lineBox,
    margin: [0, 0, 0, ctx.pt],
  }
}

/** Every picture the document shows, loaded once. */
async function loadImages(content: RichContent | null, load: PdfImageLoader) {
  const ids = new Set<string>()
  const walk = (n: RichContent) => {
    if (n.type === 'image' && n.attrs?.imageId) ids.add(String(n.attrs.imageId))
    n.content?.forEach(walk)
  }
  if (content) walk(content)
  const map = new Map<string, PdfImage | null>()
  for (const id of ids) map.set(id, await load(id).catch(() => null))
  return map
}

export type PdfImageLoader = (imageId: string) => Promise<PdfImage | null>

/** The pdfmake description of a document (prose or script). */
export async function pdfDefinition(d: Doc, load: PdfImageLoader): Promise<Node> {
  return isScript(d.kind)
    ? scriptDefinition(d)
    : proseDefinition(d, await loadImages(d.content, load))
}

function proseDefinition(d: Doc, images: Map<string, PdfImage | null>): Node {
  const s = settingsOf(d)
  const size = pageSize(s)
  const m = marginsOf(s)
  const font = pdfFont(s.font)
  const pt = s.size ?? 12
  const lead = s.lineHeight ?? 1.6
  const lineBox = LINE_BOX[font]
  const ctx: Ctx = {
    pt,
    notes: [],
    images,
    textWidth: (size.width - m.left - m.right) * PT,
    indent: !!s.indent,
    paraAfter: (s.indent ? 0 : (s.paragraphSpacing ?? 0.6)) * lead * pt,
    breakNext: false,
    lineBox,
  }
  const content = blocks(d.content?.content, ctx)
  if (ctx.notes.length)
    content.push(
      { text: '*   *   *', alignment: 'center', margin: [0, pt * 1.5, 0, pt * 1.5] },
      {
        ol: ctx.notes.map((t) => ({ text: pdfText(t), margin: [0, 0, 0, pt * 0.3] })),
        fontSize: pt * 0.85,
        lineHeight: 1.4 / lineBox,
      },
    )
  const small = { fontSize: 9, color: '#555555', alignment: 'center' }
  // Header and footer sit in the middle of the top and bottom margins.
  const band = (inches: number) => Math.max(0, (inches * PT - 9 * LINE_BOX[font]) / 2)
  const footer = s.footer?.trim()
  // A manuscript's running head (D115): top right, "Smith / TITLE / 3"; none on the title page.
  const right = !!s.headerRight
  const pageInFooter = s.pageNumbers && !right
  return {
    info: { title: d.title || 'Untitled', creator: 'Omnia', producer: 'Omnia' },
    pageSize: { width: size.width * PT, height: size.height * PT },
    pageMargins: [m.left * PT, m.top * PT, m.right * PT, m.bottom * PT],
    defaultStyle: { font, fontSize: pt, lineHeight: lead / lineBox },
    ...(s.header?.trim() || (right && s.pageNumbers)
      ? {
          header: (page: number) =>
            right && page === 1
              ? null
              : {
                  text: right
                    ? [pdfText(s.header?.trim() ?? ''), s.pageNumbers ? String(page) : '']
                        .filter(Boolean)
                        .join(' / ')
                    : pdfText(s.header!.trim()),
                  ...small,
                  ...(right ? { alignment: 'right', fontSize: 10, color: '#000000' } : {}),
                  margin: [m.left * PT, band(m.top), m.right * PT, 0],
                },
        }
      : {}),
    ...(footer || pageInFooter
      ? {
          footer: (page: number) => ({
            text: [footer ? pdfText(footer) : '', pageInFooter ? String(page) : '']
              .filter(Boolean)
              .join('  ·  '),
            ...small,
            margin: [m.left * PT, band(m.bottom), m.right * PT, 0],
          }),
        }
      : {}),
    // A heading never sits alone at the bottom of a page.
    pageBreakBefore: (
      node: { headlineLevel?: number },
      nodes: { getFollowingNodesOnPage(): unknown[] },
    ) => !!node.headlineLevel && nodes.getFollowingNodesOnPage().length === 0,
    content: content.length ? content : [{ text: ' ' }],
  }
}

/* ---------- Screenplays ---------- */

/** Indents from the left margin (1.5in), in inches: [left, right]. */
const SCRIPT_INDENT: Record<ScriptElement, [number, number]> = {
  sceneHeading: [0, 0],
  action: [0, 0],
  shot: [0, 0],
  character: [2.2, 0],
  parenthetical: [1.6, 2],
  dialogue: [1, 1.5],
  transition: [0, 0],
  actHeading: [0, 0],
}
/** Blank lines before each element. */
const BEFORE: Record<ScriptElement, number> = {
  sceneHeading: 2,
  action: 1,
  shot: 1,
  character: 1,
  parenthetical: 0,
  dialogue: 0,
  transition: 1,
  actHeading: 2,
}
const CAPS = new Set<ScriptElement>([
  'sceneHeading',
  'character',
  'transition',
  'shot',
  'actHeading',
])
const LINE = 12 // one line of Courier 12, in points
/** The gutters inside the page margins, for scene numbers and revision marks (inches). */
const GUTTER_L = 0.75
const GUTTER_R = 0.5

function scriptRuns(n: RichContent, caps: boolean): Node[] {
  const out: Node[] = []
  const walk = (c: RichContent) => {
    if (c.type === 'text') {
      const has = (t: string) => c.marks?.some((m) => m.type === t)
      const text = pdfText(c.text ?? '')
      out.push({
        text: caps ? text.toUpperCase() : text,
        ...(has('bold') ? { bold: true } : {}),
        ...(has('italic') ? { italics: true } : {}),
        ...(has('underline') ? { decoration: 'underline' } : {}),
      })
    } else if (c.type === 'hardBreak') out.push({ text: '\n' })
    else c.content?.forEach(walk)
  }
  walk(n)
  return out
}

function scriptDefinition(d: Doc): Node {
  const s = settingsOf(d)
  const paper = PAPERS.find((p) => p.key === (s.page === 'a4' ? 'a4' : 'letter'))!
  const t: TitlePage = { title: d.title, credit: 'Written by', ...s.titlePage }
  const lines = (n: number) => n * LINE
  const centred = (text: string, before = 0): Node => ({
    text: pdfText(text),
    alignment: 'center',
    margin: [0, lines(before), 0, 0],
  })
  const title: Node[] = [
    {
      text: pdfText((t.title || 'Untitled').toUpperCase()),
      decoration: 'underline',
      alignment: 'center',
      margin: [0, lines(16), 0, 0],
    },
    centred(t.credit || 'Written by', 1),
    centred(t.authors || ' ', 1),
    ...(t.source ? [centred(t.source, 2)] : []),
    ...(t.contact?.trim() || t.draft
      ? [
          {
            stack: [
              ...(t.contact ?? '')
                .split('\n')
                .filter((c, i, all) => c.trim() || i < all.length - 1)
                .map((c) => ({ text: pdfText(c) || ' ' })),
              ...(t.draft ? [{ text: pdfText(t.draft), alignment: 'right' }] : []),
            ],
            margin: [0, lines(14), 0, 0],
          },
        ]
      : []),
  ]
  const body: Node[] = []
  scriptPages(d.content, s).forEach((page) => {
    page.forEach(({ node, contd, number, changed }, k) => {
      const type = isScriptElement(node.type) ? node.type : 'action'
      const [left, right] = SCRIPT_INDENT[type]
      const text = scriptRuns(node, CAPS.has(type))
      if (contd) text.push({ text: ' (CONT’D)' })
      const line: Node = {
        text: text.length ? text : ' ',
        alignment: type === 'transition' ? 'right' : type === 'actHeading' ? 'center' : 'left',
        ...(type === 'actHeading' ? { decoration: 'underline' } : {}),
      }
      const before = k === 0 ? 0 : lines(BEFORE[type])
      // Each page of the script starts where the screenplay rule says.
      const brk = k === 0 ? { pageBreak: 'before' } : {}
      const mark = [number, changed ? '*' : ''].filter(Boolean).join(' ')
      body.push(
        number || changed
          ? {
              // A scene number in each margin, and a revision's asterisk on the right (D125).
              columns: [
                { width: GUTTER_L * PT, text: number ?? '', margin: [0.25 * PT, 0, 0, 0] },
                { width: '*', ...line, margin: [left * PT, 0, right * PT, 0] },
                { width: GUTTER_R * PT, text: mark, margin: [0.1 * PT, 0, 0, 0] },
              ],
              columnGap: 0,
              margin: [0, before, 0, 0],
              ...brk,
            }
          : {
              ...line,
              margin: [(GUTTER_L + left) * PT, before, (GUTTER_R + right) * PT, 0],
              ...brk,
            },
      )
    })
  })
  const rev = s.revision?.level ? revisionLabel(s.revision) : ''
  return {
    info: { title: d.title || 'Untitled', creator: 'Omnia', producer: 'Omnia' },
    pageSize: { width: paper.width * PT, height: paper.height * PT },
    // A full page is exactly 54 lines; 2pt of slack keeps rounding from pushing the last one over.
    // The text runs 1.5in from the left and 1in from the right; the gutters either side
    // hold scene numbers and revision marks (D125).
    pageMargins: [(1.5 - GUTTER_L) * PT, PT, (1 - GUTTER_R) * PT, PT - 2],
    defaultStyle: { font: 'Courier', fontSize: 12, lineHeight: 1 / LINE_BOX.Courier },
    // Page 1 is the title page; the script's own numbers start at "2." on its second page.
    // A revision's colour and date top left of every script page (D125).
    header: (page: number) => ({
      columns: [
        { text: page > 1 && rev ? pdfText(rev) : '', margin: [1.5 * PT, 0, 0, 0] },
        { text: page > 2 ? `${page - 1}.` : '', alignment: 'right', margin: [0, 0, PT, 0] },
      ],
      margin: [0, 0.5 * PT, 0, 0],
    }),
    content: [
      // The title page keeps to the text's own margins, inside the gutters.
      ...title.map((n) => {
        const [l = 0, t = 0, r = 0, b = 0] = (n.margin as number[] | undefined) ?? []
        return { ...n, margin: [l + GUTTER_L * PT, t, r + GUTTER_R * PT, b] }
      }),
      ...body,
    ],
  }
}

/* ---------- Making the file ---------- */

let library: Promise<PdfMake> | undefined

/** pdfmake and the three standard fonts, loaded the first time someone exports a PDF. */
export function pdfMake() {
  library ??= (async () => {
    const [lib, times, helvetica, courier] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/standard-fonts/Times.js'),
      import('pdfmake/build/standard-fonts/Helvetica.js'),
      import('pdfmake/build/standard-fonts/Courier.js'),
    ])
    const pdf = lib.default
    for (const fonts of [times, helvetica, courier]) pdf.addFontContainer(fonts.default)
    return pdf
  })()
  return library
}

/** A PDF file for a document (prose or script). */
export async function toPdf(d: Doc, load: PdfImageLoader): Promise<Blob> {
  const [pdf, definition] = await Promise.all([pdfMake(), pdfDefinition(d, load)])
  return pdf.createPdf(definition).getBlob()
}

/** PDFs take PNG and JPEG: other pictures are redrawn as PNG (browser only). */
export function browserPdfImageLoader(
  load: (id: string) => Promise<{ data: ArrayBuffer; mime: string } | undefined>,
): PdfImageLoader {
  return async (id) => {
    const img = await load(id)
    if (!img) return null
    const bitmap = await createImageBitmap(new Blob([img.data], { type: img.mime }))
    const { width, height } = bitmap
    let blob: Blob | null
    if (img.mime === 'image/png' || img.mime === 'image/jpeg') {
      blob = new Blob([img.data], { type: img.mime })
    } else {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
      blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    }
    bitmap.close()
    if (!blob) return null
    const url = await new Promise<string>((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => resolve('')
      r.readAsDataURL(blob)
    })
    return url ? { url, width, height } : null
  }
}
