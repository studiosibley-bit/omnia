/** B1: mentions leave the app with their entry's current name. */
import { describe, expect, it } from 'vitest'
import { exportText } from './documentExport'
import type { RichContent } from './model/types'
import { namesIn, toHtml, toMarkdown, toPlainText, withCurrentNames } from './richText'

const body: RichContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'She saw ' },
        { type: 'mention', attrs: { id: 'bram', label: 'Bram Hollow' } },
        { type: 'text', text: ' by ' },
        { type: 'mention', attrs: { id: 'gone', label: 'The Old Pier' } },
        { type: 'text', text: '.' },
      ],
    },
  ],
}

describe('current names in exports', () => {
  const names = namesIn({ entities: { bram: { title: 'Bram Hale' } } })

  it('uses the renamed entry’s name, and the stored one for entries that are gone', () => {
    const named = withCurrentNames(body, names)
    expect(toPlainText(named)).toBe('She saw Bram Hale by The Old Pier.')
    expect(toMarkdown(named)).toContain('Bram Hale')
    expect(toHtml(named)).toContain('Bram Hale')
    expect(exportText({ content: named, kind: 'novel', title: 'x' } as never)).toContain(
      'Bram Hale',
    )
  })

  it('leaves the original untouched, and returns it as-is when nothing changed', () => {
    withCurrentNames(body, names)
    expect(toPlainText(body)).toContain('Bram Hollow')
    const same = namesIn({ entities: { bram: { title: 'Bram Hollow' } } })
    expect(withCurrentNames(body, same)).toBe(body)
    expect(withCurrentNames(null, names)).toBeNull()
  })
})
