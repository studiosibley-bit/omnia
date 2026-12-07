/** D104: mentions that read like prose, and other names. */
import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { shownFor } from './mentions'
import type { RichContent } from './model/types'
import { createEntity, normaliseAliases, updateEntity } from './ops'
import { namesIn, toHtml, toMarkdown, toPlainText, withCurrentNames } from './richText'
import { testSpace, typeByKey } from './testing'

describe('what a new mention says', () => {
  it('keeps whole words typed, or the other name it was found by', () => {
    expect(shownFor('Wren Calloway', undefined, 'Wren')).toBe('Wren')
    expect(shownFor('Wren Calloway', undefined, 'calloway')).toBe('Calloway')
    expect(shownFor('Wren Calloway', undefined, 'Wr')).toBeNull()
    expect(shownFor('Wren Calloway', undefined, 'wren calloway')).toBeNull()
    expect(shownFor('Wren Calloway', undefined, '')).toBeNull()
    expect(shownFor('Wren Calloway', 'Gran', 'gr')).toBe('Gran')
  })
})

describe('mentions with their own wording', () => {
  const body: RichContent = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'mention', attrs: { id: 'w', label: 'Wren Calloway', shown: 'Gran' } },
          { type: 'text', text: ' smiled at ' },
          { type: 'mention', attrs: { id: 'w', label: 'Wren Calloway' } },
          { type: 'text', text: '.' },
        ],
      },
    ],
  }

  it('prints its wording, and the current name where it has none', () => {
    const named = withCurrentNames(body, namesIn({ entities: { w: { title: 'Wren Ashby' } } }))
    expect(toPlainText(named)).toBe('Gran smiled at Wren Ashby.')
    expect(toMarkdown(named)).toBe('Gran smiled at Wren Ashby.')
    expect(toHtml(named)).toContain('Gran smiled at Wren Ashby.')
  })
})

describe('other names', () => {
  it('are tidied: trimmed, one of each', () => {
    expect(normaliseAliases(['  Gran ', 'gran', 'the  old  woman', ''])).toEqual([
      'Gran',
      'the old woman',
    ])
  })

  it('are kept on the entry', () => {
    const { doc, ctx } = testSpace()
    const r = createEntity(doc, { typeId: typeByKey(doc, 'character').id, title: 'Wren' }, ctx)
    const d = applyPatches(doc, r.patches)
    const after = applyPatches(d, updateEntity(d, r.entity.id, { aliases: ['Gran', 'Gran'] }, ctx))
    expect(after.entities[r.entity.id]!.aliases).toEqual(['Gran'])
  })
})
