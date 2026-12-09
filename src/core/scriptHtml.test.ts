import { describe, expect, it } from 'vitest'
import { fromFountain } from './documentExport'
import { toHtml } from './richText'
import { continuedCues, scriptLines } from './screenplay'

describe('a script as HTML (D124)', () => {
  const { content } = fromFountain(
    [
      'EXT. CINDER ROCK - NIGHT',
      '',
      'MARA',
      'Hold on.',
      '',
      'She rows.',
      '',
      'MARA',
      'Hold on.',
    ].join('\n'),
  )

  it('keeps each line’s element, and marks (CONT’D)', () => {
    const html = toHtml(content, { contd: continuedCues(scriptLines(content)) })
    expect(html).toContain('<p data-el="sceneHeading">EXT. CINDER ROCK - NIGHT</p>')
    expect(html).toContain('<p data-el="dialogue">Hold on.</p>')
    expect(html.match(/data-el="character"/g)).toHaveLength(2)
    expect(html.match(/data-contd/g)).toHaveLength(1)
  })

  it('leaves prose as it was', () => {
    expect(
      toHtml({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }],
      }),
    ).toBe('<p>Hi</p>')
  })
})
