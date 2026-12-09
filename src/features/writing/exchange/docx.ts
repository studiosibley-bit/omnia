/**
 * Word (.docx) export (D73), made with the `docx` library from the document
 * and its page setup: paper, orientation, margins, font, size, line and
 * paragraph spacing, book indents, header, footer, page numbers, headings,
 * emphasis, links, lists, quotes, tables, pictures, page breaks and real Word
 * footnotes. Screenplays are written in screenplay format (Courier 12,
 * industry indents, title page, page numbers top right from page 2).
 */
import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  Footer,
  FootnoteReferenceRun,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from 'docx'
import type { RichContent, TitlePage, WritingDoc } from '../../../core/model/types'
import { DOC_FONTS, marginsOf, PAPERS, pageSize } from '../../../core/pageSetup'
import { isScriptElement, type ScriptElement } from '../../../core/screenplay'
import { scriptPages } from '../../../core/documentExport'
import { revisionLabel } from '../../../core/production'
import { mentionText } from '../../../core/richText'
import { isScript, settingsOf } from '../../../core/writing'

const TWIP = 1440 // per inch
const tw = (inches: number) => Math.round(inches * TWIP)

/** A picture ready for Word: PNG/JPEG/GIF bytes and its size in pixels. */
export interface DocxImage {
  data: Uint8Array
  type: 'png' | 'jpg' | 'gif'
  width: number
  height: number
}

export type ImageLoader = (imageId: string) => Promise<DocxImage | null>

/** The font name Word should use (the first family in our stack). */
function wordFont(key: string | undefined): string {
  const stack = (DOC_FONTS.find((f) => f.key === key) ?? DOC_FONTS[0]!).stack
  const first = stack.split(',')[0]!.replace(/["']/g, '').trim()
  // Inter isn't on most computers that open the file; Word substitutes badly. Use Arial.
  return /Inter/.test(first) ? 'Arial' : /Courier Prime/.test(first) ? 'Courier New' : first
}

const ALIGN = {
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
} as const

interface Ctx {
  footnotes: Record<number, { children: Paragraph[] }>
  nextNote: number
  lists: number
  images: Map<string, DocxImage | null>
  /** Text width in pixels at 96 dpi (pictures are fitted to it). */
  textWidthPx: number
  indent: boolean
}

function runs(
  nodes: RichContent[] = [],
  ctx: Ctx,
  base: { italics?: boolean } = {},
): ParagraphChild[] {
  const out: ParagraphChild[] = []
  for (const n of nodes) {
    if (n.type === 'hardBreak') {
      out.push(new TextRun({ text: '', break: 1 }))
      continue
    }
    if (n.type === 'footnote') {
      const id = ctx.nextNote++
      ctx.footnotes[id] = { children: [new Paragraph({ text: String(n.attrs?.note ?? '') })] }
      out.push(new FootnoteReferenceRun(id))
      continue
    }
    if (n.type === 'mention') {
      out.push(new TextRun({ text: mentionText(n), ...base }))
      continue
    }
    if (n.type !== 'text') {
      out.push(...runs(n.content, ctx, base))
      continue
    }
    const has = (t: string) => n.marks?.some((m) => m.type === t)
    const link = n.marks?.find((m) => m.type === 'link')?.attrs?.href
    const run = new TextRun({
      text: n.text ?? '',
      bold: has('bold') || undefined,
      italics: has('italic') || base.italics || undefined,
      underline: has('underline') ? {} : undefined,
      strike: has('strike') || undefined,
      ...(link ? { style: 'Hyperlink' } : {}),
    })
    if (typeof link === 'string' && /^(https?:|mailto:)/i.test(link))
      out.push(new ExternalHyperlink({ link, children: [run] }))
    else out.push(run)
  }
  return out
}

function paraOpts(n: RichContent): Partial<IParagraphOptions> {
  const a = String(n.attrs?.textAlign ?? '') as keyof typeof ALIGN
  const indent = Number(n.attrs?.indent ?? 0)
  return {
    ...(ALIGN[a] ? { alignment: ALIGN[a] } : {}),
    ...(indent > 0 ? { indent: { left: tw(0.5 * Math.min(8, indent)) } } : {}),
  }
}

function blocks(
  nodes: RichContent[] = [],
  ctx: Ctx,
  level = 0,
  inQuote = false,
): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = []
  let first = true
  for (const n of nodes) {
    switch (n.type) {
      case 'heading': {
        const l = Math.min(4, Math.max(1, Number(n.attrs?.level ?? 2)))
        const heading = [
          HeadingLevel.HEADING_1,
          HeadingLevel.HEADING_2,
          HeadingLevel.HEADING_3,
          HeadingLevel.HEADING_4,
        ][l - 1]
        out.push(new Paragraph({ heading, children: runs(n.content, ctx), ...paraOpts(n) }))
        first = true
        continue
      }
      case 'paragraph':
        out.push(
          new Paragraph({
            children: runs(n.content, ctx, { italics: inQuote }),
            ...paraOpts(n),
            ...(inQuote ? { indent: { left: tw(0.5), right: tw(0.5) } } : {}),
            // Book style: the first paragraph after a heading isn't indented.
            ...(ctx.indent && !first && !inQuote && !n.attrs?.textAlign
              ? { indent: { firstLine: tw(0.5) } }
              : {}),
          }),
        )
        first = false
        continue
      case 'blockquote':
        out.push(...blocks(n.content, ctx, level, true))
        continue
      case 'bulletList':
      case 'orderedList': {
        const reference = n.type === 'bulletList' ? 'bullets' : 'numbers'
        const instance = ctx.lists++
        for (const item of n.content ?? []) {
          for (const c of item.content ?? []) {
            if (c.type === 'bulletList' || c.type === 'orderedList')
              out.push(...blocks([c], ctx, level + 1))
            else
              out.push(
                new Paragraph({
                  children: runs(c.content, ctx),
                  numbering: { reference, level: Math.min(level, 3), instance },
                }),
              )
          }
        }
        continue
      }
      case 'horizontalRule':
        out.push(
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun('*   *   *')] }),
        )
        first = true
        continue
      case 'pageBreak':
        out.push(new Paragraph({ children: [new PageBreak()] }))
        first = true
        continue
      case 'image': {
        const img = n.attrs?.imageId ? ctx.images.get(String(n.attrs.imageId)) : null
        if (!img) continue
        const share = Math.min(100, Math.max(10, Number(n.attrs?.width ?? 100))) / 100
        const w = Math.min(img.width, ctx.textWidthPx * share)
        const h = (img.height / img.width) * w
        const align =
          n.attrs?.align === 'left'
            ? AlignmentType.LEFT
            : n.attrs?.align === 'right'
              ? AlignmentType.RIGHT
              : AlignmentType.CENTER
        out.push(
          new Paragraph({
            alignment: align,
            children: [
              new ImageRun({
                type: img.type,
                data: img.data,
                transformation: { width: Math.round(w), height: Math.round(h) },
                altText: {
                  name: 'Picture',
                  title: String(n.attrs?.alt ?? ''),
                  description: String(n.attrs?.alt ?? ''),
                },
              }),
            ],
          }),
        )
        continue
      }
      case 'table': {
        const rows = (n.content ?? []).map(
          (r) =>
            new TableRow({
              children: (r.content ?? []).map(
                (cell) =>
                  new TableCell({
                    children: (() => {
                      const inner = blocks(cell.content, { ...ctx, indent: false }).filter(
                        (b): b is Paragraph => b instanceof Paragraph,
                      )
                      return inner.length ? inner : [new Paragraph('')]
                    })(),
                    columnSpan: Number(cell.attrs?.colspan ?? 1) || 1,
                    rowSpan: Number(cell.attrs?.rowspan ?? 1) || 1,
                  }),
              ),
            }),
        )
        if (rows.length)
          out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }))
        continue
      }
      default:
        if (n.content) out.push(new Paragraph({ children: runs(n.content, ctx) }))
    }
  }
  return out
}

/** Every picture the document shows, loaded and converted once. */
async function loadImages(content: RichContent | null, load: ImageLoader) {
  const ids = new Set<string>()
  const walk = (n: RichContent) => {
    if (n.type === 'image' && n.attrs?.imageId) ids.add(String(n.attrs.imageId))
    n.content?.forEach(walk)
  }
  if (content) walk(content)
  const map = new Map<string, DocxImage | null>()
  for (const id of ids) map.set(id, await load(id).catch(() => null))
  return map
}

const numbering = {
  config: [
    {
      reference: 'bullets',
      levels: [0, 1, 2, 3].map((level) => ({
        level,
        format: LevelFormat.BULLET,
        text: ['•', '◦', '▪', '•'][level]!,
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: tw(0.35 + level * 0.35), hanging: tw(0.25) } } },
      })),
    },
    {
      reference: 'numbers',
      levels: [0, 1, 2, 3].map((level) => ({
        level,
        format: [
          LevelFormat.DECIMAL,
          LevelFormat.LOWER_LETTER,
          LevelFormat.LOWER_ROMAN,
          LevelFormat.DECIMAL,
        ][level]!,
        text: `%${level + 1}.`,
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: tw(0.35 + level * 0.35), hanging: tw(0.25) } } },
      })),
    },
  ],
}

/** A Word file for a document (prose or script). */
export async function toDocx(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
  load: ImageLoader,
): Promise<Blob> {
  return isScript(d.kind) ? scriptDocx(d) : proseDocx(d, load)
}

async function proseDocx(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
  load: ImageLoader,
): Promise<Blob> {
  const s = settingsOf(d)
  const size = pageSize(s)
  const m = marginsOf(s)
  const landscape = s.orientation === 'landscape'
  const font = wordFont(s.font)
  const pt = s.size ?? 12
  const lead = s.lineHeight ?? 1.6
  const after = s.indent ? 0 : (s.paragraphSpacing ?? 0.6) * lead * pt
  const ctx: Ctx = {
    footnotes: {},
    nextNote: 1,
    lists: 0,
    images: await loadImages(d.content, load),
    textWidthPx: (size.width - m.left - m.right) * 96,
    indent: !!s.indent,
  }
  const children = blocks(d.content?.content, ctx)
  const small = { font, size: Math.max(16, Math.round(pt * 1.5)), color: '555555' }
  const footParts: ParagraphChild[] = []
  if (s.footer?.trim()) footParts.push(new TextRun({ text: s.footer.trim(), ...small }))
  // A manuscript's running head (D115) carries the page number instead.
  const right = !!s.headerRight
  const pageInFooter = s.pageNumbers && !right
  if (s.footer?.trim() && pageInFooter) footParts.push(new TextRun({ text: '  ·  ', ...small }))
  if (pageInFooter) footParts.push(new TextRun({ children: [PageNumber.CURRENT], ...small }))
  const headParts: ParagraphChild[] = []
  if (s.header?.trim())
    headParts.push(new TextRun({ text: s.header.trim(), ...(right ? { font } : small) }))
  if (right && s.pageNumbers)
    headParts.push(
      new TextRun({ text: headParts.length ? ' / ' : '', font }),
      new TextRun({ children: [PageNumber.CURRENT], font }),
    )
  const heading = (size: number) => ({
    run: { font, size: Math.round(pt * size * 2), bold: true, color: '000000' },
    paragraph: {
      spacing: { before: Math.round(pt * 20 * 1.4), after: Math.round(pt * 20 * 0.5) },
      keepNext: true,
    },
  })
  const doc = new Document({
    title: d.title || 'Untitled',
    creator: 'Omnia',
    numbering,
    footnotes: ctx.footnotes,
    styles: {
      default: {
        document: {
          run: { font, size: Math.round(pt * 2) },
          paragraph: {
            spacing: {
              line: Math.round(240 * lead),
              lineRule: LineRuleType.AUTO,
              after: Math.round(after * 20),
            },
          },
        },
        heading1: heading(2),
        heading2: heading(1.5),
        heading3: heading(1.2),
        heading4: heading(1),
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              // docx turns the page itself for landscape: give it the portrait size.
              width: tw(landscape ? size.height : size.width),
              height: tw(landscape ? size.width : size.height),
              orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: tw(m.top),
              right: tw(m.right),
              bottom: tw(m.bottom),
              left: tw(m.left),
              header: tw(Math.max(0.3, m.top / 2)),
              footer: tw(Math.max(0.3, m.bottom / 2)),
            },
          },
          ...(right ? { titlePage: true } : {}),
        },
        headers: headParts.length
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: right ? AlignmentType.RIGHT : AlignmentType.CENTER,
                    children: headParts,
                  }),
                ],
              }),
              // The title page of a manuscript has no running head.
              ...(right ? { first: new Header({ children: [new Paragraph('')] }) } : {}),
            }
          : undefined,
        footers: footParts.length
          ? {
              default: new Footer({
                children: [new Paragraph({ alignment: AlignmentType.CENTER, children: footParts })],
              }),
            }
          : undefined,
        children: children.length ? children : [new Paragraph('')],
      },
    ],
  })
  return Packer.toBlob(doc)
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

function scriptRuns(n: RichContent, caps: boolean): TextRun[] {
  const out: TextRun[] = []
  const walk = (c: RichContent) => {
    if (c.type === 'text') {
      const has = (t: string) => c.marks?.some((m) => m.type === t)
      out.push(
        new TextRun({
          text: caps ? (c.text ?? '').toUpperCase() : (c.text ?? ''),
          bold: has('bold') || undefined,
          italics: has('italic') || undefined,
          underline: has('underline') ? {} : undefined,
        }),
      )
    } else c.content?.forEach(walk)
  }
  walk(n)
  return out
}

async function scriptDocx(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
): Promise<Blob> {
  const s = settingsOf(d)
  const paper = PAPERS.find((p) => p.key === (s.page === 'a4' ? 'a4' : 'letter'))!
  const t: TitlePage = { title: d.title, credit: 'Written by', ...s.titlePage }
  const font = 'Courier New'
  const page = {
    size: { width: tw(paper.width), height: tw(paper.height) },
    margin: {
      top: tw(1),
      right: tw(1),
      bottom: tw(1),
      left: tw(1.5),
      header: tw(0.5),
      footer: tw(0.5),
    },
  }
  const line = (text: string, opts: Partial<IParagraphOptions> = {}) =>
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun(text)], ...opts })
  const title: Paragraph[] = [
    ...Array.from({ length: 16 }, () => new Paragraph('')),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: (t.title || 'Untitled').toUpperCase(), underline: {} })],
    }),
    new Paragraph(''),
    line(t.credit || 'Written by'),
    new Paragraph(''),
    line(t.authors || ''),
    ...(t.source ? [new Paragraph(''), new Paragraph(''), line(t.source)] : []),
    ...Array.from({ length: 14 }, () => new Paragraph('')),
    ...(t.contact ?? '').split('\n').map((c) => new Paragraph({ children: [new TextRun(c)] })),
    ...(t.draft
      ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun(t.draft)] })]
      : []),
  ]
  const children: Paragraph[] = []
  const width = paper.width - 2.5
  const rev = s.revision?.level ? revisionLabel(s.revision) : ''
  scriptPages(d.content, s).forEach((lines, p) => {
    lines.forEach(({ node, contd, number }, k) => {
      const type = isScriptElement(node.type) ? node.type : 'action'
      const [left, right] = SCRIPT_INDENT[type]
      const r = scriptRuns(node, CAPS.has(type))
      if (contd) r.push(new TextRun(' (CONT’D)'))
      // A scene number in each margin (D125): the line starts out in the left margin and a
      // tab carries the second number past the right edge of the text.
      const numbered = !!number && type === 'sceneHeading'
      if (numbered) {
        r.unshift(new TextRun(`${number}\t`))
        r.push(new TextRun(`\t${number}`))
      }
      children.push(
        new Paragraph({
          children: r,
          pageBreakBefore: p > 0 && k === 0,
          indent: numbered
            ? { left: tw(left), hanging: tw(0.65), right: tw(-0.75) }
            : { left: tw(left), right: tw(right) },
          ...(numbered
            ? {
                tabStops: [
                  { type: TabStopType.LEFT, position: tw(left) },
                  { type: TabStopType.LEFT, position: tw(width + 0.15) },
                ],
              }
            : {}),
          spacing: { before: k === 0 ? 0 : BEFORE[type] * 240, line: 240, after: 0 },
          alignment:
            type === 'transition'
              ? AlignmentType.RIGHT
              : type === 'actHeading'
                ? AlignmentType.CENTER
                : AlignmentType.LEFT,
          keepNext: type === 'sceneHeading' || type === 'character' || type === 'parenthetical',
        }),
      )
    })
  })
  const doc = new Document({
    title: d.title || 'Untitled',
    creator: 'Omnia',
    styles: {
      default: {
        document: { run: { font, size: 24 }, paragraph: { spacing: { line: 240, after: 0 } } },
      },
    },
    sections: [
      { properties: { page }, children: title },
      {
        properties: { page: { ...page, pageNumbers: { start: 1 } }, titlePage: true },
        headers: {
          // Page numbers top right, from the script's second page ("2."); a revision's
          // colour and date top left (D125).
          first: new Header({ children: [new Paragraph(rev)] }),
          default: new Header({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: tw(width) }],
                children: [new TextRun({ children: [rev, '\t', PageNumber.CURRENT, '.'] })],
              }),
            ],
          }),
        },
        children: children.length ? children : [new Paragraph('')],
      },
    ],
  })
  return Packer.toBlob(doc)
}

/** Word ships no WebP/AVIF: pictures are redrawn as PNG for it (browser only). */
export function browserImageLoader(
  load: (id: string) => Promise<{ data: ArrayBuffer; mime: string } | undefined>,
): ImageLoader {
  return async (id) => {
    const img = await load(id)
    if (!img) return null
    const bitmap = await createImageBitmap(new Blob([img.data], { type: img.mime }))
    const { width, height } = bitmap
    if (img.mime === 'image/png' || img.mime === 'image/jpeg' || img.mime === 'image/gif') {
      bitmap.close()
      return {
        data: new Uint8Array(img.data),
        type: img.mime === 'image/png' ? 'png' : img.mime === 'image/gif' ? 'gif' : 'jpg',
        width,
        height,
      }
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    bitmap.close()
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (!blob) return null
    return { data: new Uint8Array(await blob.arrayBuffer()), type: 'png', width, height }
  }
}
