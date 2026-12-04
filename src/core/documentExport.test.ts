import { describe, expect, it } from 'vitest'
import type { RichContent } from './model/types'
import {
  exportMarkdown,
  exportText,
  fileName,
  fromFountain,
  printHtml,
  scriptPages,
  toFountain,
} from './documentExport'
import { manuscriptDocument } from './manuscript'
import { scriptLines } from './screenplay'

const t = (text: string, marks?: string[]): RichContent => ({
  type: 'text',
  text,
  ...(marks ? { marks: marks.map((type) => ({ type })) } : {}),
})
const n = (type: string, ...content: RichContent[]): RichContent => ({ type, content })

const script: RichContent = {
  type: 'doc',
  content: [
    n('sceneHeading', t('INT. LIGHTHOUSE - NIGHT')),
    n('action', t('Rain hammers the glass.')),
    n('character', t('MAREN')),
    n('parenthetical', t('(quietly)')),
    n('dialogue', t('Is anyone '), t('there', ['italic']), t('?')),
    n('action', t('No answer.')),
    n('character', t('MAREN')),
    n('dialogue', t('Fine.')),
    n('transition', t('CUT TO:')),
    n('sceneHeading', t('the beach')),
  ],
}

describe('Fountain (D73)', () => {
  it('writes a screenplay as Fountain, with its title page', () => {
    const f = toFountain(script, { authors: 'A. Writer', credit: 'Written by' }, 'The Light')
    expect(f).toContain('Title: The Light\nCredit: Written by\nAuthor: A. Writer\n')
    expect(f).toContain(
      'INT. LIGHTHOUSE - NIGHT\n\nRain hammers the glass.\n\nMAREN\n(quietly)\nIs anyone *there*?',
    )
    expect(f).toContain('\n\nCUT TO:\n\n.THE BEACH\n')
  })

  it('reads Fountain back into the same script', () => {
    const back = fromFountain(toFountain(script, { authors: 'A. Writer' }, 'The Light'))
    expect(back.title).toBe('The Light')
    expect(back.titlePage).toMatchObject({ title: 'The Light', authors: 'A. Writer' })
    expect(scriptLines(back.content)).toEqual(
      scriptLines(script).map((l) =>
        l.type === 'sceneHeading' ? { ...l, text: l.text.toUpperCase() } : l,
      ),
    )
    // Emphasis survives.
    expect(back.content.content![4]!.content).toContainEqual(t('there', ['italic']))
  })

  it('reads the usual Fountain forms', () => {
    const f = fromFountain(`EXT. FIELD - DAY #12#

A crow lands.
It looks at us.

@McCLANE
Yippee.

> FADE OUT.

/* cut this */
[[a note]]
===
.MONTAGE`)
    expect(scriptLines(f.content)).toEqual([
      { type: 'sceneHeading', text: 'EXT. FIELD - DAY' },
      { type: 'action', text: 'A crow lands. It looks at us.' },
      { type: 'character', text: 'McCLANE' },
      { type: 'dialogue', text: 'Yippee.' },
      { type: 'transition', text: 'FADE OUT.' },
      { type: 'action', text: '' }, // the page break
      { type: 'sceneHeading', text: 'MONTAGE' },
    ])
    expect(f.content.content![5]!.type).toBe('pageBreak')
  })
})

describe('document exports (D73)', () => {
  const prose: RichContent = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [t('One')] },
      n('paragraph', t('Hello '), t('world', ['bold']), {
        type: 'footnote',
        attrs: { note: 'A note.' },
      }),
    ],
  }

  it('makes text, Markdown and safe file names', () => {
    const d = { kind: 'novel' as const, content: prose, settings: {}, title: 'Book' }
    expect(exportText(d)).toBe('One\nHello world\n')
    expect(exportMarkdown(d)).toBe('# One\n\nHello **world**[^1]\n\n[^1]: A note.\n')
    expect(exportText({ ...d, kind: 'screenplay', content: script })).toContain('MAREN\n(quietly)')
    expect(fileName('A/B: "C"?', 'docx')).toBe('A B C.docx')
    expect(fileName('', 'md')).toBe('Untitled.md')
  })

  it('prints with the page set up: paper, margins, header, footer, numbers', () => {
    const html = printHtml({
      kind: 'essay',
      content: prose,
      title: 'Essay',
      settings: {
        page: 'a4',
        orientation: 'landscape',
        header: 'Smith "1"',
        footer: 'Draft',
        margins: { top: 1, right: 1, bottom: 1, left: 1.5 },
      },
    })
    expect(html).toContain('size: 11.69in 8.27in;')
    expect(html).toContain('margin: 1in 1in 1in 1.5in;')
    expect(html).toContain('@top-center { content: "Smith \\"1\\""')
    expect(html).toContain('content: "Draft" "  ·  " counter(page)')
    expect(html).toContain('font-family: "Times New Roman"')
    expect(html).toContain('<li id="fn1">A note.</li>')
  })

  it('prints scripts as screenplay pages, with (CONT’D) and a title page', () => {
    const pages = scriptPages(script)
    expect(pages).toHaveLength(1)
    expect(pages[0]![6]!.contd).toBe(true) // Maren again after action
    const long: RichContent = {
      type: 'doc',
      content: Array.from({ length: 40 }, (_, i) => n('action', t(`Line ${i}.`))),
    }
    expect(scriptPages(long).length).toBe(2)
    const html = printHtml({ kind: 'screenplay', content: long, title: 'Long', settings: {} })
    expect(html).toContain('<p class="tp-title">LONG</p>')
    expect(html).toContain('<span class="num">2.</span>')
    expect(html).not.toContain('<span class="num">1.</span>')
  })

  it('puts a whole story together as one document', () => {
    const outline = {
      nodes: [
        {
          id: 'ch1',
          kind: 'chapter',
          text: 'Chapter One',
          children: [
            { id: 's1', kind: 'scene', text: 'Arrival', children: [] },
            { id: 's2', kind: 'scene', text: 'Night', children: [] },
          ],
        },
      ],
    }
    const docs = new Map([
      ['s1', { content: { type: 'doc', content: [n('paragraph', t('First.'))] } }],
      ['s2', { content: { type: 'doc', content: [n('paragraph', t('Second.'))] } }],
    ]) as never
    const whole = manuscriptDocument({ outline } as never, 'Wren', 'novel', {}, docs)
    expect(whole.content!.content!.map((x) => x.type)).toContain('horizontalRule')
    expect(exportText(whole)).toContain('Wren')
    expect(exportText(whole)).toContain('First.')
    expect(exportText(whole)).toContain('Second.')
  })

  it('uses the page setup most of the scenes use (audit B1)', () => {
    const outline = {
      nodes: ['a', 'b', 'c'].map((id) => ({ id, kind: 'scene', text: id, children: [] })),
    }
    const a4 = { page: 'a4', font: 'garamond', size: 11, header: 'WREN', titlePage: { title: 'x' } }
    const p = { type: 'doc', content: [n('paragraph', t('Words.'))] }
    const docs = new Map([
      ['a', { content: p, settings: { page: 'letter' } }],
      ['b', { content: p, settings: a4 }],
      ['c', { content: p, settings: a4 }],
    ]) as never
    const whole = manuscriptDocument({ outline } as never, 'Wren', 'novel', {}, docs)
    expect(whole.settings).toEqual({ page: 'a4', font: 'garamond', size: 11, header: 'WREN' })
    const none = manuscriptDocument({ outline } as never, 'Wren', 'novel', {}, new Map())
    expect(none.settings).toEqual({})
  })
})
