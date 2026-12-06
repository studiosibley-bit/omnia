/** A topic's hub gathers from its sub-topics (D97). */
import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { addLink, createEntity } from './ops'
import { testSpace, typeByKey } from './testing'
import { subtopicsDeep, topicHub } from './topics'

describe('a topic hub', () => {
  it('rolls up what its sub-topics gather, and leaves out its own family', () => {
    let { doc, ctx } = testSpace('research')
    const make = (key: string, title: string) => {
      const r = createEntity(doc, { typeId: typeByKey(doc, key).id, title }, ctx)
      doc = applyPatches(doc, r.patches)
      return r.entity
    }
    const link = (fromId: string, toId: string, kind: string) => {
      doc = applyPatches(doc, addLink(doc, { fromId, toId, kind }, ctx).patches)
    }
    const glass = make('topic', 'Glass')
    const colour = make('topic', 'Colour in glass')
    const ruby = make('topic', 'Ruby glass')
    const book = make('source', 'Gold Ruby')
    const handbook = make('source', 'Handbook')
    link(colour.id, glass.id, 'part of')
    link(ruby.id, colour.id, 'part of')
    link(book.id, ruby.id, 'about')
    link(handbook.id, glass.id, 'about')

    expect(subtopicsDeep(doc, glass.id).map((t) => t.title)).toEqual([
      'Colour in glass',
      'Ruby glass',
    ])

    const hub = topicHub(doc, glass.id)
    expect(hub.entries.map((h) => [h.item.title, h.via?.title])).toEqual([
      ['Handbook', undefined],
      ['Gold Ruby', 'Ruby glass'],
    ])

    // On a sub-topic, its parent isn't "on this topic".
    expect(topicHub(doc, colour.id).entries.map((h) => h.item.title)).toEqual(['Gold Ruby'])
  })
})
