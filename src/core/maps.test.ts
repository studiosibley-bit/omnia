import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { connectionsOf } from './graph'
import { layoutMap } from './mapLayout'
import * as maps from './maps'
import type { MapNode } from './model/types'
import { createEntity, OpError } from './ops'
import type { Patch } from './patch'
import { testSpace, typeByKey } from './testing'

function setup(style: 'branches' | 'whiteboard' = 'branches') {
  const t = testSpace('story')
  let doc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  const made = apply(maps.createMap(doc, { title: 'Book one', style }, t.ctx))
  const entry = (title: string, key = 'character') =>
    apply(createEntity(doc, { typeId: typeByKey(doc, key).id, title }, t.ctx)).entity
  const card = (input: Partial<Parameters<typeof maps.addNode>[1]> = {}) =>
    apply(maps.addNode(doc, { mapId: made.map.id, ...input }, t.ctx)).node
  return {
    ...t,
    doc: () => doc as SpaceDoc,
    apply,
    map: made.map,
    centre: made.centre,
    entry,
    card,
  }
}

describe('maps', () => {
  it('a branches map starts with its centre; a whiteboard starts empty', () => {
    const b = setup('branches')
    expect(b.centre?.text).toBe('Book one')
    expect(maps.nodesOf(b.doc(), b.map.id)).toHaveLength(1)
    const w = setup('whiteboard')
    expect(w.centre).toBeNull()
    expect(maps.nodesOf(w.doc(), w.map.id)).toHaveLength(0)
  })

  it('first-level branches balance left and right; deeper ones keep order', () => {
    const { centre, card, doc } = setup()
    const a = card({ parentId: centre!.id, text: 'A' })
    const b = card({ parentId: centre!.id, text: 'B' })
    const c = card({ parentId: centre!.id, text: 'C' })
    expect([a.side, b.side, c.side]).toEqual(['right', 'left', 'right'])
    const a1 = card({ parentId: a.id, text: 'a1' })
    const a3 = card({ parentId: a.id, text: 'a3' })
    card({ parentId: a.id, after: a1.id, text: 'a2' })
    expect(
      maps.childrenOf(maps.nodesOf(doc(), a.id ? a.mapId : ''), a.id).map((n) => n.text),
    ).toEqual(['a1', 'a2', 'a3'])
    expect(a3.side).toBeUndefined()
  })

  it('whiteboard cards never hang from each other', () => {
    const { card } = setup('whiteboard')
    const a = card({ text: 'A', x: 10, y: 20 })
    const b = card({ text: 'B', parentId: a.id })
    expect(b.parentId).toBeNull()
  })

  it('removing a card removes its branches and lines, never relationships', () => {
    const s = setup()
    const maren = s.entry('Maren')
    const ilse = s.entry('Ilse')
    const a = s.card({ parentId: s.centre!.id, entityId: maren.id })
    const b = s.card({ parentId: a.id, entityId: ilse.id })
    const note = s.card({ parentId: s.centre!.id, text: 'idea' })
    s.apply(maps.connectNodes(s.doc(), a.id, b.id, s.ctx))
    s.apply(maps.connectNodes(s.doc(), note.id, b.id, s.ctx))
    s.apply(maps.removeNodes(s.doc(), [a.id], s.ctx))
    expect(maps.nodesOf(s.doc(), s.map.id).map((n) => n.id)).toEqual([s.centre!.id, note.id])
    expect(maps.edgesOf(s.doc(), s.map.id)).toHaveLength(0)
    expect(connectionsOf(s.doc(), maren.id)).toHaveLength(1)
  })

  it('a line between two entries is a relationship, shown on both pages', () => {
    const s = setup('whiteboard')
    const maren = s.entry('Maren')
    const vell = s.entry('Vell')
    const a = s.card({ entityId: maren.id })
    const b = s.card({ entityId: vell.id })
    const c = s.apply(maps.connectNodes(s.doc(), a.id, b.id, s.ctx))
    expect(c.kind).toBe('link')
    expect(connectionsOf(s.doc(), vell.id).map((x) => x.other.title)).toEqual(['Maren'])
    expect(maps.relationshipsOnMap(s.doc(), maps.nodesOf(s.doc(), s.map.id))).toHaveLength(1)
    // Drawing it again doesn't duplicate it.
    expect(maps.connectNodes(s.doc(), b.id, a.id, s.ctx).patches).toHaveLength(0)
  })

  it('a line touching a plain card stays on the map', () => {
    const s = setup('whiteboard')
    const a = s.card({ text: 'idea' })
    const b = s.card({ entityId: s.entry('Maren').id })
    const c = s.apply(maps.connectNodes(s.doc(), a.id, b.id, s.ctx, 'inspires'))
    expect(c.kind).toBe('edge')
    expect(maps.edgesOf(s.doc(), s.map.id)[0]!.label).toBe('inspires')
    expect(Object.keys(s.doc().links)).toHaveLength(0)
  })

  it('turning a card into an entry makes its lines to entries real relationships', () => {
    const s = setup('whiteboard')
    const maren = s.entry('Maren')
    const idea = s.card({ text: 'The lighthouse' })
    const m = s.card({ entityId: maren.id })
    s.apply(maps.connectNodes(s.doc(), m.id, idea.id, s.ctx, 'lives at'))
    const r = s.apply(maps.nodeToEntry(s.doc(), idea.id, typeByKey(s.doc(), 'location').id, s.ctx))
    expect(r.entity.title).toBe('The lighthouse')
    expect(s.doc().mapNodes[idea.id]!.entityId).toBe(r.entity.id)
    expect(maps.edgesOf(s.doc(), s.map.id)).toHaveLength(0)
    const links = connectionsOf(s.doc(), maren.id)
    expect(links.map((l) => [l.link.kind, l.other.title])).toEqual([['lives at', 'The lighthouse']])
  })

  it('an entry appears at most once per map', () => {
    const s = setup('whiteboard')
    const maren = s.entry('Maren')
    s.card({ entityId: maren.id })
    expect(() => s.card({ entityId: maren.id })).toThrow(OpError)
    expect(maps.mapsWithEntity(s.doc(), maren.id).map((m) => m.title)).toEqual(['Book one'])
  })

  it('moves a card under another, but never inside its own branches', () => {
    const s = setup()
    const a = s.card({ parentId: s.centre!.id, text: 'A' })
    const b = s.card({ parentId: a.id, text: 'B' })
    const c = s.card({ parentId: s.centre!.id, text: 'C' })
    expect(() => maps.moveNode(s.doc(), a.id, { parentId: b.id }, s.ctx)).toThrow(OpError)
    s.apply(maps.moveNode(s.doc(), b.id, { parentId: c.id }, s.ctx))
    expect(s.doc().mapNodes[b.id]!.parentId).toBe(c.id)
    s.apply(maps.moveNode(s.doc(), c.id, { parentId: null, x: 400, y: 300 }, s.ctx))
    const moved = s.doc().mapNodes[c.id]!
    expect([moved.parentId, moved.x, moved.y, moved.side]).toEqual([null, 400, 300, undefined])
  })

  it('reorders siblings without switching sides', () => {
    const s = setup()
    const a = s.card({ parentId: s.centre!.id, text: 'A' })
    s.card({ parentId: s.centre!.id, text: 'B' })
    const c = s.card({ parentId: s.centre!.id, text: 'C' })
    s.apply(maps.moveNode(s.doc(), c.id, { parentId: s.centre!.id, after: null }, s.ctx))
    const order = maps.childrenOf(maps.nodesOf(s.doc(), s.map.id), s.centre!.id)
    expect(order.map((n) => n.text)).toEqual(['C', 'A', 'B'])
    expect(s.doc().mapNodes[c.id]!.side).toBe('right')
    void a
  })

  it('duplicates a map with its cards, branches and lines', () => {
    const s = setup()
    const a = s.card({ parentId: s.centre!.id, text: 'A' })
    const b = s.card({ parentId: a.id, text: 'B' })
    s.apply(maps.connectNodes(s.doc(), b.id, s.centre!.id, s.ctx))
    const copy = s.apply(maps.duplicateMap(s.doc(), s.map.id, s.ctx)).map
    const nodes = maps.nodesOf(s.doc(), copy.id)
    expect(copy.title).toBe('Book one (copy)')
    expect(nodes).toHaveLength(3)
    const copyB = nodes.find((n) => n.text === 'B')!
    expect(nodes.find((n) => n.id === copyB.parentId)!.text).toBe('A')
    expect(maps.edgesOf(s.doc(), copy.id)).toHaveLength(1)
    expect(nodes.every((n) => !maps.nodesOf(s.doc(), s.map.id).some((o) => o.id === n.id))).toBe(
      true,
    )
  })

  it('trashes and restores a map; purging removes its cards', () => {
    const s = setup()
    s.apply(maps.trashMap(s.doc(), s.map.id, s.ctx))
    expect(maps.liveMaps(s.doc())).toHaveLength(0)
    s.apply(maps.restoreMap(s.doc(), s.map.id, s.ctx))
    expect(maps.liveMaps(s.doc())).toHaveLength(1)
    s.apply(maps.purgeMap(s.doc(), s.map.id))
    expect(Object.keys(s.doc().mapNodes)).toHaveLength(0)
  })
})

describe('map layout', () => {
  const size = () => ({ w: 100, h: 40 })
  const node = (id: string, parentId: string | null, order: number, extra: Partial<MapNode> = {}) =>
    ({
      id,
      parentId,
      order,
      x: 0,
      y: 0,
      text: id,
      mapId: 'm',
      spaceId: 's',
      createdAt: 0,
      updatedAt: 0,
      ...extra,
    }) as MapNode

  it('grows branches out to each side, stacked and centred on their parent', () => {
    const nodes = [
      node('c', null, 0),
      node('r1', 'c', 0, { side: 'right' }),
      node('r2', 'c', 1, { side: 'right' }),
      node('l1', 'c', 2, { side: 'left' }),
    ]
    const p = layoutMap(nodes, 'branches', size)
    expect(p.get('r1')!.x).toBeGreaterThan(100)
    expect(p.get('l1')!.x).toBeLessThan(-100)
    expect(p.get('r1')!.y).toBeLessThan(p.get('r2')!.y)
    expect(p.get('r1')!.y + p.get('r2')!.y).toBeCloseTo(0) // centred on the centre
    expect(p.get('l1')!.y).toBe(0)
  })

  it('a branch with many children takes the room it needs', () => {
    const nodes = [
      node('c', null, 0),
      node('a', 'c', 0, { side: 'right' }),
      node('b', 'c', 1, { side: 'right' }),
      ...[0, 1, 2, 3].map((i) => node(`a${i}`, 'a', i)),
    ]
    const p = layoutMap(nodes, 'branches', size)
    const kids = [0, 1, 2, 3].map((i) => p.get(`a${i}`)!)
    expect(kids.every((k) => k.side === 'right' && k.depth === 2)).toBe(true)
    // b sits below all of a's children, never overlapping.
    expect(p.get('b')!.y - 20).toBeGreaterThan(kids[3]!.y + 20)
  })

  it('collapsed branches hide what grows from them and count it', () => {
    const nodes = [
      node('c', null, 0),
      node('a', 'c', 0, { side: 'right', collapsed: true }),
      node('a1', 'a', 0),
      node('a2', 'a1', 0),
    ]
    const p = layoutMap(nodes, 'branches', size)
    expect(p.has('a1')).toBe(false)
    expect(p.get('a')!.hidden).toBe(2)
  })

  it('whiteboard cards stay exactly where they were put', () => {
    const p = layoutMap([node('a', null, 0, { x: 300, y: -40 })], 'whiteboard', size)
    expect([p.get('a')!.x, p.get('a')!.y]).toEqual([300, -40])
  })
})

describe('entries mentioned on a map', () => {
  it('count as being on that map, like a card of their own', () => {
    const s = setup()
    const dana = s.entry('Dana')
    s.card({ parentId: s.centre!.id, text: `my friend @[Dana](${dana.id}) is helping` })
    expect(maps.mapsWithEntity(s.doc(), dana.id).map((m) => m.id)).toEqual([s.map.id])
  })
})
