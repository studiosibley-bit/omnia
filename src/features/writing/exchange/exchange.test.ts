import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { RichContent } from '../../../core/model/types'
import { footnotesOf, toPlainText } from '../../../core/richText'
import { toDocx } from './docx'
import { htmlToContent, importFile, markdownToContent } from './index'

const t = (text: string, marks?: string[]): RichContent => ({
  type: 'text',
  text,
  ...(marks ? { marks: marks.map((type) => ({ type })) } : {}),
})

const prose: RichContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [t('Chapter One')] },
    {
      type: 'paragraph',
      content: [
        t('It was '),
        t('dark', ['bold']),
        t('.'),
        { type: 'footnote', attrs: { note: 'Very dark.' } },
      ],
    },
    {
      type: 'bulletList',
      content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [t('One')] }] }],
    },
    { type: 'pageBreak' },
    { type: 'paragraph', content: [t('Next page.')] },
  ],
}

const noImages = async () => null

async function xml(blob: Blob) {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  return (name: string) => (files[name] ? strFromU8(files[name]) : '')
}

describe('Word export (D73)', () => {
  it('follows the page setup: paper, orientation, margins, font, header, footer, numbers', async () => {
    const read = await xml(
      await toDocx(
        {
          kind: 'essay',
          title: 'Essay',
          content: prose,
          settings: {
            page: 'a4',
            orientation: 'landscape',
            margins: { top: 1, right: 1, bottom: 1, left: 1.5 },
            header: 'Smith 1',
            footer: 'Draft',
            pageNumbers: true,
          },
        },
        noImages,
      ),
    )
    const doc = read('word/document.xml')
    // A4 turned: 11.69in × 8.27in in twentieths of a point.
    expect(doc).toMatch(/w:pgSz[^>]*w:w="16834"[^>]*w:h="11909"[^>]*w:orient="landscape"/)
    expect(doc).toMatch(/w:pgMar[^>]*w:left="2160"/)
    expect(doc).toContain('Chapter One')
    expect(doc).toContain('w:footnoteReference')
    expect(doc).toContain('<w:br w:type="page"/>')
    expect(read('word/footnotes.xml')).toContain('Very dark.')
    expect(read('word/styles.xml')).toContain('Times New Roman')
    const headers = Object.keys(
      unzipSync(
        new Uint8Array(
          await (
            await toDocx(
              { kind: 'essay', title: '', content: prose, settings: { header: 'Smith 1' } },
              noImages,
            )
          ).arrayBuffer(),
        ),
      ),
    )
    expect(headers.some((f) => /header\d*\.xml$/.test(f))).toBe(true)
  })

  it('writes screenplays in screenplay format', async () => {
    const read = await xml(
      await toDocx(
        {
          kind: 'screenplay',
          title: 'The Light',
          settings: {},
          content: {
            type: 'doc',
            content: [
              { type: 'sceneHeading', content: [t('int. lighthouse - night')] },
              { type: 'character', content: [t('MAREN')] },
              { type: 'dialogue', content: [t('Hello.')] },
            ],
          },
        },
        noImages,
      ),
    )
    const doc = read('word/document.xml')
    expect(doc).toContain('THE LIGHT') // the title page
    expect(doc).toContain('INT. LIGHTHOUSE - NIGHT')
    expect(doc).toMatch(/w:ind w:left="3168"/) // character cue at 2.2in in from the margin
    expect(read('word/styles.xml')).toContain('Courier New')
  })
})

describe('import (D73)', () => {
  it('reads Markdown, with footnotes', () => {
    const c = markdownToContent(
      '# Title\n\nSome **bold** text.[^a]\n\n- one\n- two\n\n[^a]: The note.',
    )
    expect(c.content!.map((n) => n.type)).toEqual(['heading', 'paragraph', 'bulletList'])
    expect(toPlainText(c)).toContain('Some bold text.')
    expect(footnotesOf(c)).toEqual(['The note.'])
  })

  it('reads HTML, keeping only what the editor knows (no outside pictures)', () => {
    const c = htmlToContent(
      '<h2>Hi</h2><p>A <em>b</em></p><script>x()</script><img src="https://example.com/x.png">',
    )
    expect(c.content!.map((n) => n.type)).toEqual(['heading', 'paragraph'])
  })

  it('reads a Word file back, footnotes included', async () => {
    const blob = await toDocx(
      { kind: 'novel', title: 'Book', content: prose, settings: {} },
      noImages,
    )
    const file = new File([await blob.arrayBuffer()], 'My Book.docx')
    const got = await importFile(file, async () => 'img')
    expect(got.title).toBe('My Book')
    expect(toPlainText(got.content)).toContain('It was dark.')
    expect(footnotesOf(got.content)).toEqual(['Very dark.'])
    expect(got.content.content![0]!.type).toBe('heading')
  })

  it('reads Fountain as a screenplay, and refuses what it can’t read', async () => {
    const got = await importFile(
      new File(['Title: Night Shift\n\nINT. DINER - NIGHT\n\nRain.\n'], 'x.fountain'),
      async () => 'img',
    )
    expect(got).toMatchObject({ title: 'Night Shift', kind: 'screenplay' })
    await expect(importFile(new File(['x'], 'old.doc'), async () => 'i')).rejects.toThrow(/\.docx/)
    await expect(importFile(new File(['x'], 'a.pages'), async () => 'i')).rejects.toThrow()
  })
})
