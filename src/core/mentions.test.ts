import { describe, expect, it } from 'vitest'
import * as m from './mentions'

const stored = 'Met @[Maren](id1) at @[the Light](id2).'
const titles: Record<string, string> = { id1: 'Maren Ashvale', id2: 'The Gullet Light' }
const titleOf = (id: string) => titles[id]

describe('mentions', () => {
  it('shows current names, and keeps old labels if an entry is gone', () => {
    expect(m.plainText(stored, titleOf)).toBe('Met @Maren Ashvale at @The Gullet Light.')
    expect(m.plainText(stored)).toBe('Met @Maren at @the Light.')
    expect(m.mentionedIds(stored)).toEqual(['id1', 'id2'])
  })

  it('round-trips between stored and shown text', () => {
    const { text, spans } = m.toShown(stored, titleOf)
    expect(spans.map((s) => text.slice(s.start, s.end))).toEqual([
      '@Maren Ashvale',
      '@The Gullet Light',
    ])
    expect(m.fromShown(text, spans)).toBe('Met @[Maren Ashvale](id1) at @[The Gullet Light](id2).')
  })

  it('keeps mentions through typing elsewhere, and dissolves one you type into', () => {
    const { text, spans } = m.toShown(stored, titleOf)
    // Typing at the very start shifts both mentions.
    const typed = 'We ' + text
    const kept = m.reconcile(text, spans, typed)
    expect(m.fromShown(typed, kept)).toBe(
      'We Met @[Maren Ashvale](id1) at @[The Gullet Light](id2).',
    )
    // Deleting a letter inside "@Maren Ashvale" turns it back into plain text.
    const broken = text.replace('Ashvale', 'Ashval')
    const after = m.reconcile(text, spans, broken)
    expect(m.fromShown(broken, after)).toBe('Met @Maren Ashval at @[The Gullet Light](id2).')
  })

  it('translates caret positions both ways, never landing inside a mention', () => {
    const shownText = m.plainText(stored, titleOf)
    const afterMaren = shownText.indexOf(' at')
    const s = m.storedOffset(stored, afterMaren, titleOf)
    expect(stored.slice(0, s)).toBe('Met @[Maren](id1)')
    expect(m.shownOffset(stored, s, titleOf)).toBe(afterMaren)
    // A caret in the middle of a mention snaps to its end.
    expect(stored.slice(0, m.storedOffset(stored, 7, titleOf))).toBe('Met @[Maren](id1)')
  })

  it('spots a mention being typed', () => {
    expect(m.activeQuery('Talk to @mar', 12, [])).toEqual({ start: 8, query: 'mar' })
    expect(m.activeQuery('Talk to @Maren Ash', 18, [])).toEqual({ start: 8, query: 'Maren Ash' })
    expect(m.activeQuery('email@example.com', 17, [])).toBeNull() // not after a space
    expect(m.activeQuery('Talk to @ ', 10, [])).toBeNull()
  })

  it('inserts a chosen mention in place of what was typed', () => {
    const r = m.insertMention('Talk to @mar today', [], 8, 12, 'id1', 'Maren Ashvale')
    expect(r.text).toBe('Talk to @Maren Ashvale  today')
    expect(m.fromShown(r.text, r.spans)).toBe('Talk to @[Maren Ashvale](id1)  today')
    expect(r.caret).toBe(23)
  })

  it('cleans labels so brackets can’t break the format', () => {
    expect(m.mentionToken('x', 'A [weird] name')).toBe('@[A  weird  name](x)')
  })
})

describe('mentionedIn', () => {
  it('finds every entry whose text or bullets mention another', async () => {
    const { applyPatches } = await import('./doc')
    const ops = await import('./ops')
    const { mentionedIn } = await import('./graph')
    const { testSpace, typeByKey } = await import('./testing')
    let { doc, ctx } = testSpace()
    const make = (key: string, title: string) => {
      const r = ops.createEntity(doc, { typeId: typeByKey(doc, key).id, title }, ctx)
      doc = applyPatches(doc, r.patches)
      return r.entity
    }
    const maren = make('character', 'Maren')
    const note = make('note', 'Ideas')
    const event = make('event', 'The storm')
    const body = note.fields.find((f) => f.key === 'body')!
    doc = applyPatches(
      doc,
      ops.setFieldValue(
        doc,
        note.id,
        body.id,
        { nodes: [{ id: 'n', text: `ask ${m.mentionToken(maren.id, 'Maren')}`, children: [] }] },
        ctx,
      ),
    )
    doc = applyPatches(
      doc,
      ops.updateEntity(
        doc,
        event.id,
        { summary: `${m.mentionToken(maren.id, 'Maren')} nearly drowns` },
        ctx,
      ),
    )
    expect(
      mentionedIn(doc, maren.id)
        .map((e) => e.title)
        .sort(),
    ).toEqual(['Ideas', 'The storm'])

    doc = applyPatches(doc, ops.trashEntity(doc, event.id, ctx))
    expect(mentionedIn(doc, maren.id).map((e) => e.title)).toEqual(['Ideas'])

    // …and the other way: what a note mentions (N1, D93).
    const { mentionsFrom } = await import('./graph')
    expect(mentionsFrom(doc, note.id).map((e) => e.title)).toEqual(['Maren'])
    expect(mentionsFrom(doc, maren.id)).toEqual([])
  })
})

describe('a finished mention', () => {
  it('is not offered again while you keep typing after it', () => {
    // "my friend @Dana is" — "@Dana" is already a mention (shown with its "@").
    const spans = [{ start: 10, end: 15, id: 'dana', label: 'Dana' }]
    expect(m.activeQuery('my friend @Dana ', 16, spans)).toBeNull()
    expect(m.activeQuery('my friend @Dana is', 18, spans)).toBeNull()
    // A new "@" after it still works.
    expect(m.activeQuery('my friend @Dana and @Bo', 23, spans)).toEqual({ start: 20, query: 'Bo' })
  })
})

describe('readText (D58)', () => {
  it('shows names as plain words for reading', async () => {
    const m = await import('./mentions')
    expect(m.readText('Met @[Maren Ashvale](e1) at the light.')).toBe(
      'Met Maren Ashvale at the light.',
    )
    expect(m.readText('An email: a@b.com')).toBe('An email: a@b.com')
  })
})
