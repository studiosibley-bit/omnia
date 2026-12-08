import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { DEFAULT_BOOK_EXPORT, numberWord, roughWords, surname } from './bookExport'
import { toEpub } from './epub'
import { manuscriptDocument } from './manuscript'
import type { BookExport, RichContent } from './model/types'
import { toPlainText } from './richText'

const p = (text: string): RichContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
})

// Two parts, three chapters, four scenes: "Wren" is 1,250 words long.
const outline = {
  nodes: [
    {
      id: 'a1',
      kind: 'act',
      text: 'Part One',
      children: [
        {
          id: 'c1',
          kind: 'chapter',
          text: 'The Harbour',
          children: [
            { id: 's1', kind: 'scene', text: 'Arrival', children: [] },
            { id: 's2', kind: 'scene', text: 'Night', children: [] },
          ],
        },
        {
          id: 'c2',
          kind: 'chapter',
          text: 'The Bell',
          children: [{ id: 's3', kind: 'scene', text: 'Toll', children: [] }],
        },
      ],
    },
    {
      id: 'a2',
      kind: 'act',
      text: 'Part Two',
      children: [
        {
          id: 'c3',
          kind: 'chapter',
          text: 'The Fog',
          children: [{ id: 's4', kind: 'scene', text: 'Grey', children: [] }],
        },
      ],
    },
  ],
}
const docs = new Map(
  ['s1', 's2', 's3', 's4'].map((id, i) => [
    id,
    { words: [500, 250, 300, 200][i], content: { type: 'doc', content: [p(`Words of ${id}.`)] } },
  ]),
) as never

const book = (o: Partial<BookExport> = {}) =>
  manuscriptDocument(
    { outline } as never,
    'Wren',
    'novel',
    { book: { ...DEFAULT_BOOK_EXPORT, ...o } },
    docs,
  )

const blocks = (d: ReturnType<typeof book>) => d.content!.content!
const texts = (d: ReturnType<typeof book>, type: string) =>
  blocks(d)
    .filter((n) => n.type === type)
    .map((n) => toPlainText({ type: 'doc', content: [n] }))

describe('exporting a book (D115)', () => {
  it('standard manuscript format: Times 12, double-spaced, a running head, # between scenes', () => {
    const d = book({ author: 'Jane Q. Smith', contact: 'jane@example.com\n12 Harbour Row' })
    expect(d.settings).toMatchObject({
      font: 'times',
      size: 12,
      lineHeight: 2,
      indent: true,
      page: 'letter',
      margins: { top: 1, right: 1, bottom: 1, left: 1 },
      header: 'Smith / WREN',
      headerRight: true,
      pageNumbers: true,
    })
    const paras = texts(d, 'paragraph')
    // Title page: the length top right, name and contact, then the title and byline.
    expect(paras.slice(0, 4)).toEqual([
      'about 1,300 words',
      'Jane Q. Smith',
      'jane@example.com',
      '12 Harbour Row',
    ])
    expect(texts(d, 'heading')[0]).toBe('WREN')
    expect(paras).toContain('by Jane Q. Smith')
    // A scene break inside a chapter is a centred #, and the end is marked.
    expect(paras).toContain('#')
    expect(paras.at(-1)).toBe('# # #')
    expect(blocks(d).some((n) => n.type === 'horizontalRule')).toBe(false)
  })

  it('a reading copy, a dedication, and no title page if not wanted', () => {
    const d = book({ look: 'reading', titlePage: false, dedication: 'For Juno' })
    expect(d.settings).toMatchObject({ page: 'a5', font: 'serif', pageNumbers: true })
    expect(d.settings!.header).toBeUndefined()
    const first = blocks(d).find((n) => (n.content ?? []).length > 0)!
    expect(toPlainText({ type: 'doc', content: [first] })).toBe('For Juno')
    expect(first.content![0]!.marks).toEqual([{ type: 'italic' }])
    expect(texts(d, 'heading')).not.toContain('Wren')
    expect(blocks(d).some((n) => n.type === 'horizontalRule')).toBe(true)
  })

  it('heads chapters as written, numbered, or both — parts keep their names', () => {
    expect(texts(book({ look: 'reading' }), 'heading')).toEqual([
      'Wren',
      'Part One',
      'The Harbour',
      'The Bell',
      'Part Two',
      'The Fog',
    ])
    expect(texts(book({ look: 'reading', chapterStyle: 'number' }), 'heading')).toEqual([
      'Wren',
      'Part One',
      'Chapter One',
      'Chapter Two',
      'Part Two',
      'Chapter Three',
    ])
    expect(texts(book({ look: 'reading', chapterStyle: 'both' }), 'heading').slice(2, 4)).toEqual([
      'Chapter One',
      'The Harbour',
    ])
  })

  it('my page setup keeps the story’s own paper and font', () => {
    const d = manuscriptDocument(
      { outline } as never,
      'Wren',
      'novel',
      {
        setup: { page: 'a4', font: 'garamond', titlePage: { title: 'x' } },
        book: { ...DEFAULT_BOOK_EXPORT, look: 'own' },
      },
      docs,
    )
    expect(d.settings).toEqual({ page: 'a4', font: 'garamond' })
  })

  it('puts no scene break under a heading or around a scene not written yet', () => {
    const empty = new Map([
      ['s1', { words: 0, content: { type: 'doc', content: [{ type: 'paragraph' }] } }],
      ['s2', { words: 3, content: { type: 'doc', content: [p('Words of s2.')] } }],
      ['s3', { words: 3, content: { type: 'doc', content: [p('Words of s3.')] } }],
    ]) as never
    const d = manuscriptDocument(
      { outline } as never,
      'Wren',
      'novel',
      { book: { ...DEFAULT_BOOK_EXPORT, titlePage: false } },
      empty,
    )
    const flow = blocks(d).map((n) =>
      n.type === 'heading' ? 'H' : toPlainText({ type: 'doc', content: [n] }),
    )
    // Chapter one: s1 is empty, so s2 starts right under the heading.
    expect(flow.slice(0, 5)).toEqual(['H', 'H', 'Words of s2.', '', 'H'])
    // Chapter three has nothing written: no lone # under its heading.
    expect(flow.at(-2)).toBe('H')
    expect(flow.at(-1)).toBe('# # #')
  })

  it('small helpers: surnames, numbers in words, rough lengths', () => {
    expect(surname(' Jane Q. Smith ')).toBe('Smith')
    expect(surname(undefined)).toBe('')
    expect([1, 12, 20, 42, 99, 100].map(numberWord)).toEqual([
      'One',
      'Twelve',
      'Twenty',
      'Forty-Two',
      'Ninety-Nine',
      '100',
    ])
    expect(roughWords(84_620)).toBe('about 85,000 words')
    expect(roughWords(3_449)).toBe('about 3,400 words')
    expect(roughWords(20)).toBe('about 100 words')
  })

  it('makes an ePub: a page for each new page of the book, with contents', () => {
    const d = book({ look: 'reading', author: 'Jane Smith', chapterStyle: 'both' })
    const files = unzipSync(
      toEpub({ title: 'Wren', author: 'Jane Smith', content: d.content, id: 'b1', now: 0 }),
    )
    const names = Object.keys(files)
    expect(names[0]).toBe('mimetype')
    expect(strFromU8(files.mimetype!)).toBe('application/epub+zip')
    const opf = strFromU8(files['OEBPS/content.opf']!)
    expect(opf).toContain('<dc:title>Wren</dc:title>')
    expect(opf).toContain('<dc:creator>Jane Smith</dc:creator>')
    const nav = strFromU8(files['OEBPS/nav.xhtml']!)
    expect(nav).toContain('>Wren</a>')
    expect(nav).toContain('>Part One</a>')
    expect(nav).toContain('>Chapter One: The Harbour</a>')
    expect(nav).toContain('>Chapter Three: The Fog</a>')
    expect(nav).not.toContain('>The Fog</a>')
    const pages = names.filter((n) => /page-\d+\.xhtml$/.test(n))
    // Title page, then each part (with its first chapter) and each later chapter.
    expect(pages.length).toBe(4)
    const all = pages.map((n) => strFromU8(files[n]!)).join('')
    expect(all).toContain('Words of s4.')
    expect(all).not.toMatch(/<br>|<hr>/)
  })
})
