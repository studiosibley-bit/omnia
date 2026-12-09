/** Export PDF makes a real .pdf file (D86). */
import { describe, expect, it } from 'vitest'
import type { RichContent } from '../../../core/model/types'
import { scriptPages } from '../../../core/documentExport'
import { pdfDefinition, pdfFont, pdfText, toPdf, type PdfImage } from './pdf'

const text = (t: string, marks?: RichContent['marks']): RichContent => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
})
const p = (...content: RichContent[]): RichContent => ({ type: 'paragraph', content })
const doc = (...content: RichContent[]): RichContent => ({ type: 'doc', content })
const noImages = async () => null

type Def = {
  content: Array<Record<string, unknown>>
  pageSize: { width: number; height: number }
  pageMargins: number[]
  defaultStyle: Record<string, unknown>
  header?: (page: number) => { text: string }
  footer?: (page: number) => { text: string }
}

async function definition(
  d: Parameters<typeof pdfDefinition>[0],
  images: Record<string, PdfImage> = {},
) {
  return (await pdfDefinition(d, async (id) => images[id] ?? null)) as unknown as Def
}

/** Text in the file once decompressed is hard to reach; check the shape instead. */
async function pdfBytes(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer())
}

describe('characters', () => {
  it('keeps Western letters and typographic punctuation', () => {
    expect(pdfText('“Café” — naïve… it’s 5 €')).toBe('“Café” — naïve… it’s 5 €')
  })
  it('folds what the standard fonts lack, and marks the rest', () => {
    expect(pdfText('Łódź ā ﬁne → 東')).toBe('?ódz a fine -> ?')
    expect(pdfText('a​b\tc')).toBe('ab    c')
  })
})

describe('fonts', () => {
  it('prints serif choices in Times, sans in Helvetica, typewriter in Courier', () => {
    expect(['serif', 'times', 'garamond', 'palatino', undefined].map(pdfFont)).toEqual(
      Array(5).fill('Times'),
    )
    expect(pdfFont('sans')).toBe('Helvetica')
    expect(pdfFont('helvetica')).toBe('Helvetica')
    expect(pdfFont('courier')).toBe('Courier')
  })
})

describe('prose', () => {
  it('follows the page setup', async () => {
    const def = await definition({
      kind: 'novel',
      title: 'Glass',
      content: doc(p(text('Hello'))),
      settings: {
        page: 'a5',
        orientation: 'landscape',
        margins: { top: 1, right: 0.75, bottom: 1.25, left: 0.5 },
        font: 'sans',
        size: 11,
        lineHeight: 2,
        header: 'Glass — draft',
        footer: 'Nell',
        pageNumbers: true,
      },
    })
    expect(def.pageSize.width).toBeGreaterThan(def.pageSize.height)
    expect(def.pageMargins).toEqual([36, 72, 54, 90])
    expect(def.defaultStyle).toMatchObject({ font: 'Helvetica', fontSize: 11 })
    expect(def.header!(3).text).toBe('Glass — draft')
    expect(def.footer!(3).text).toBe('Nell  ·  3')
  })

  it('carries emphasis, links, footnotes, book indents and page breaks', async () => {
    const def = await definition({
      kind: 'novel',
      title: 'Glass',
      content: doc(
        { type: 'heading', attrs: { level: 1 }, content: [text('One')] },
        p(
          text('Bold', [{ type: 'bold' }]),
          text(' link', [{ type: 'link', attrs: { href: 'https://example.com' } }]),
          { type: 'footnote', attrs: { note: 'A note.' } },
        ),
        p(text('Second')),
        { type: 'pageBreak' },
        p(text('Next page')),
      ),
      settings: { indent: true },
    })
    const [heading, first, second, next, rule, notes] = def.content
    expect(heading).toMatchObject({ bold: true, headlineLevel: 1, fontSize: 24 })
    expect(first!.leadingIndent).toBeUndefined()
    expect(first!.text).toEqual([
      { text: 'Bold', bold: true },
      { text: ' link', decoration: 'underline', link: 'https://example.com' },
      { text: '1', sup: true },
    ])
    expect(second!.leadingIndent).toBe(36)
    expect(next).toMatchObject({ pageBreak: 'before', text: [{ text: 'Next page' }] })
    expect(rule!.text).toBe('*   *   *')
    expect(notes!.ol).toEqual([expect.objectContaining({ text: 'A note.' })])
  })

  it('lays out lists, quotes, pictures and tables with spans', async () => {
    const cell = (t: string, attrs?: Record<string, unknown>): RichContent => ({
      type: 'tableCell',
      ...(attrs ? { attrs } : {}),
      content: [p(text(t))],
    })
    const def = await definition(
      {
        kind: 'custom',
        title: 'Notes',
        content: doc(
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [p(text('One'))] },
              {
                type: 'listItem',
                content: [
                  p(text('Two')),
                  {
                    type: 'orderedList',
                    content: [{ type: 'listItem', content: [p(text('Inner'))] }],
                  },
                ],
              },
            ],
          },
          { type: 'blockquote', content: [p(text('Quoted'))] },
          { type: 'image', attrs: { imageId: 'pic', width: 50, align: 'right' } },
          {
            type: 'table',
            content: [
              { type: 'tableRow', content: [cell('A', { colspan: 2 }), cell('B', { rowspan: 2 })] },
              { type: 'tableRow', content: [cell('C'), cell('D')] },
            ],
          },
        ),
        settings: { margins: { top: 1, right: 1, bottom: 1, left: 1 } },
      },
      { pic: { url: 'data:image/png;base64,AA', width: 2000, height: 1000 } },
    )
    const [list, quote, picture, table] = def.content
    const items = list!.ul as Array<Record<string, unknown>>
    expect(items).toHaveLength(2)
    expect((items[1]!.stack as Array<Record<string, unknown>>)[1]!.ol).toHaveLength(1)
    expect(quote).toMatchObject({ italics: true })
    expect(picture).toMatchObject({
      image: 'data:image/png;base64,AA',
      width: 234,
      alignment: 'right',
    })
    const body = (table!.table as { body: Array<Array<Record<string, unknown>>> }).body
    expect(body.map((r) => r.length)).toEqual([3, 3])
    expect(body[0]![0]).toMatchObject({ colSpan: 2 })
    expect(body[0]![2]).toMatchObject({ rowSpan: 2 })
    expect(body[1]![2]).toEqual({})
  })
})

describe('screenplays', () => {
  const script = {
    kind: 'screenplay' as const,
    title: 'Orchard',
    content: doc(
      { type: 'sceneHeading', content: [text('int. kitchen - night')] },
      { type: 'action', content: [text('Nell waits.')] },
      { type: 'character', content: [text('nell')] },
      { type: 'dialogue', content: [text('Well?')] },
      { type: 'transition', content: [text('cut to:')] },
    ),
    settings: { titlePage: { authors: 'Jo Bloggs', draft: 'First draft' } },
  }

  it('uses screenplay format with a title page', async () => {
    const def = await definition(script)
    // The text runs 1.5in from the left and 1in from the right: page margin plus gutter (D125).
    expect(def.pageMargins).toEqual([54, 72, 36, 70])
    const at = (m: unknown) => {
      const [l = 0, t = 0, r = 0, b = 0] = m as number[]
      return [l + 54, t, r + 36, b]
    }
    expect(def.defaultStyle).toMatchObject({ font: 'Courier', fontSize: 12 })
    const texts = def.content.map((c) =>
      typeof c.text === 'string'
        ? c.text
        : Array.isArray(c.text)
          ? (c.text as Array<{ text: string }>).map((r) => r.text).join('')
          : '',
    )
    expect(texts.slice(0, 3)).toEqual(['ORCHARD', 'Written by', 'Jo Bloggs'])
    const scene = def.content.find((c) => texts[def.content.indexOf(c)] === 'INT. KITCHEN - NIGHT')!
    expect(scene.pageBreak).toBe('before')
    const cue = def.content[texts.indexOf('NELL')]!
    expect(at(cue.margin)).toEqual([108 + 2.2 * 72, 12, 72, 0])
    expect(at(def.content[texts.indexOf('Well?')]!.margin)).toEqual([108 + 72, 0, 72 + 108, 0])
    expect(def.content[texts.indexOf('CUT TO:')]!.alignment).toBe('right')
    // No number on the title page or the first page; "2." on the second.
    const head = (n: number) =>
      (def.header!(n) as unknown as { columns: Array<{ text: string }> }).columns
        .map((c) => c.text)
        .join('|')
    expect(head(1)).toBe('|')
    expect(head(2)).toBe('|')
    expect(head(3)).toBe('|2.')
  })
})

describe('the file', () => {
  it('is a real PDF for prose and scripts', async () => {
    const prose = await pdfBytes(
      await toPdf(
        {
          kind: 'novel',
          title: 'Glass',
          content: doc(
            { type: 'heading', attrs: { level: 2 }, content: [text('Chapter “One”')] },
            p(text('It was a bright cold day — the clocks… ')),
          ),
          settings: { pageNumbers: true, footer: 'Glass' },
        },
        noImages,
      ),
    )
    const head = new TextDecoder().decode(prose.slice(0, 8))
    expect(head).toBe('%PDF-1.3')
    expect(new TextDecoder().decode(prose)).toContain('/Times-Roman')

    const script = await pdfBytes(
      await toPdf(
        {
          kind: 'screenplay',
          title: 'Orchard',
          content: doc({ type: 'action', content: [text('Nell waits.')] }),
          settings: {},
        },
        noImages,
      ),
    )
    const all = new TextDecoder().decode(script)
    expect(all).toContain('/Courier')
    // Title page and one page of script.
    expect(all.match(/\/Type \/Page\b/g)).toHaveLength(2)
  })

  it('keeps full script pages whole: one PDF page per script page', async () => {
    const scene = (i: number): RichContent[] => [
      { type: 'sceneHeading', content: [text(`int. kitchen - night ${i}`)] },
      {
        type: 'action',
        content: [
          text(
            'Nell waits by the window. The glass trees chime in the wind, a sound like a thousand small bells.',
          ),
        ],
      },
      { type: 'character', content: [text('nell')] },
      { type: 'parenthetical', content: [text('(quietly)')] },
      {
        type: 'dialogue',
        content: [
          text(
            'Well? Are you going to tell me, or do I have to guess what happened out there tonight?',
          ),
        ],
      },
      { type: 'transition', content: [text('cut to:')] },
    ]
    const content = doc(...Array.from({ length: 30 }, (_, i) => scene(i + 1)).flat())
    const file = new TextDecoder().decode(
      await pdfBytes(
        await toPdf({ kind: 'screenplay', title: 'Long', content, settings: {} }, noImages),
      ),
    )
    expect(file.match(/\/Type \/Page\b/g)).toHaveLength(scriptPages(content).length + 1)
  })
})
