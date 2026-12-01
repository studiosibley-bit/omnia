import { describe, expect, it } from 'vitest'
import { sequentialIds } from './ids'
import type { Outline } from './model/types'
import * as o from './outline'

/** Compact picture of an outline: "a(b,c),d" with "+" for collapsed, "✓" for done. */
function shape(outline: Outline): string {
  const walk = (list: Outline['nodes']): string =>
    list
      .map(
        (n) =>
          `${n.text}${n.done ? '✓' : ''}${n.collapsed ? '+' : ''}${n.children.length ? `(${walk(n.children)})` : ''}`,
      )
      .join(',')
  return walk(outline.nodes)
}

const parse = (text: string) => ({ nodes: o.fromText(text, sequentialIds('n')) })
const idOf = (outline: Outline, text: string): string => {
  const find = (list: Outline['nodes']): string | undefined => {
    for (const n of list) {
      if (n.text === text) return n.id
      const sub = find(n.children)
      if (sub) return sub
    }
  }
  return find(outline.nodes)!
}

describe('parsing and printing', () => {
  it('turns indented text into nested bullets and back', () => {
    const text = 'Plot\n  Act one\n    The bell\n  Act two\nThemes'
    const outline = parse(text)
    expect(shape(outline)).toBe('Plot(Act one(The bell),Act two),Themes')
    expect(o.toText(outline)).toBe(text)
  })

  it('drops bullet markers, understands tabs and checkboxes, skips blank lines', () => {
    expect(shape(parse('- one\n\t* two\n\n1. three\n[x] four'))).toBe('one(two),three,four✓')
  })

  it('makes previews and counts', () => {
    const outline = parse('a\n  b\nc')
    expect(o.preview(outline)).toBe('a · b · c')
    expect(o.countNodes(outline)).toBe(3)
  })
})

describe('editing like Workflowy', () => {
  it('Enter splits a bullet at the caret', () => {
    const outline = parse('Hello world')
    const id = idOf(outline, 'Hello world')
    const r = o.split(outline, id, 5, 'new')
    expect(shape(r.outline)).toBe('Hello, world')
    expect(r).toMatchObject({ focusId: 'new', focusAt: 0 })
  })

  it('Enter at the start makes an empty bullet above and keeps the caret', () => {
    const outline = parse('Hello')
    const id = idOf(outline, 'Hello')
    const r = o.split(outline, id, 0, 'new')
    expect(o.toText(r.outline)).toBe('\nHello')
    expect(r.focusId).toBe(id)
  })

  it('Enter at the end of a bullet with children adds a first child', () => {
    const outline = parse('Plot\n  Act one')
    const r = o.split(outline, idOf(outline, 'Plot'), 4, 'new')
    expect(shape(r.outline)).toBe('Plot(,Act one)')
  })

  it('Tab nests under the bullet above; Shift-Tab moves back out', () => {
    let outline = parse('a\nb\nc')
    outline = o.indent(outline, idOf(outline, 'b'))
    expect(shape(outline)).toBe('a(b),c')
    outline = o.indent(outline, idOf(outline, 'c'))
    expect(shape(outline)).toBe('a(b,c)')
    outline = o.outdent(outline, idOf(outline, 'b'))
    expect(shape(outline)).toBe('a(c),b')
  })

  it('Tab does nothing on a first bullet; Shift-Tab does nothing at the top level', () => {
    const outline = parse('a\nb')
    expect(o.indent(outline, idOf(outline, 'a'))).toEqual(outline)
    expect(o.outdent(outline, idOf(outline, 'b'))).toEqual(outline)
  })

  it('Shift-Tab stops at the zoomed-in bullet', () => {
    const outline = parse('root\n  child')
    const root = idOf(outline, 'root')
    expect(o.outdent(outline, idOf(outline, 'child'), root)).toEqual(outline)
  })

  it('indenting un-collapses the new parent so the bullet stays visible', () => {
    let outline = parse('a\n  x\nb')
    outline = o.toggleCollapsed(outline, idOf(outline, 'a'))
    outline = o.indent(outline, idOf(outline, 'b'))
    expect(shape(outline)).toBe('a(x,b)')
  })

  it('Backspace at the start merges into the bullet above', () => {
    const outline = parse('Hello\nworld')
    const r = o.mergeUp(outline, idOf(outline, 'world'), idOf(outline, 'Hello'))!
    expect(shape(r.outline)).toBe('Helloworld')
    expect(r.focusAt).toBe(5)
  })

  it('refuses to merge a bullet that has children', () => {
    const outline = parse('a\nb\n  c')
    expect(o.mergeUp(outline, idOf(outline, 'b'), idOf(outline, 'a'))).toBeNull()
  })

  it('moves bullets among siblings, carrying their children', () => {
    let outline = parse('a\nb\n  c')
    outline = o.moveWithinSiblings(outline, idOf(outline, 'b'), -1)
    expect(shape(outline)).toBe('b(c),a')
    expect(o.moveWithinSiblings(outline, idOf(outline, 'b'), -1)).toEqual(outline)
  })

  it('collapses, completes and removes', () => {
    let outline = parse('a\n  b\nc')
    outline = o.toggleCollapsed(outline, idOf(outline, 'a'))
    outline = o.toggleDone(outline, idOf(outline, 'c'))
    expect(shape(outline)).toBe('a+(b),c✓')
    expect(o.visibleRows(outline).map((r) => r.node.text)).toEqual(['a', 'c'])
    expect(shape(o.remove(outline, idOf(outline, 'a')))).toBe('c✓')
    // A bullet without children can't be collapsed.
    expect(o.toggleCollapsed(outline, idOf(outline, 'c'))).toEqual(outline)
  })

  it('zooming shows only that bullet’s children, and its ancestors for the breadcrumb', () => {
    const outline = parse('Plot\n  Act one\n    The bell\n  Act two')
    const act = idOf(outline, 'Act one')
    expect(o.visibleRows(outline, act).map((r) => r.node.text)).toEqual(['The bell'])
    expect(o.ancestorsOf(outline, idOf(outline, 'The bell')).map((n) => n.text)).toEqual([
      'Plot',
      'Act one',
    ])
  })

  it('pastes multiple lines as bullets after the current one', () => {
    const outline = parse('first')
    const pasted = o.fromText('x\n  y\nz', sequentialIds('p'))
    const next = o.insertManyAfter(outline, idOf(outline, 'first'), pasted)
    expect(shape(next)).toBe('first,x(y),z')
  })

  it('never mutates its input', () => {
    const outline = parse('a\nb\n  c')
    const frozen = JSON.stringify(outline)
    o.indent(outline, idOf(outline, 'b'))
    o.split(outline, idOf(outline, 'a'), 1, 'q')
    o.remove(outline, idOf(outline, 'c'))
    expect(JSON.stringify(outline)).toBe(frozen)
  })
})

describe('dragging a bullet', () => {
  type N = { id: string; text: string; children: N[] }
  const n = (id: string, children: N[] = []): N => ({ id, text: id, children })
  const tree = () => ({ nodes: [n('a', [n('a1'), n('a2')]), n('b'), n('c')] })
  const ids = (nodes: Array<{ id: string; children: unknown[] }>): unknown =>
    nodes.map((x) => (x.children.length ? [x.id, ids(x.children as never)] : x.id))

  it('moves before, after, or inside another bullet — with its children', () => {
    expect(ids(o.moveTo(tree(), 'c', 'a', 'before').nodes)).toEqual(['c', ['a', ['a1', 'a2']], 'b'])
    expect(ids(o.moveTo(tree(), 'a1', 'b', 'after').nodes)).toEqual([['a', ['a2']], 'b', 'a1', 'c'])
    expect(ids(o.moveTo(tree(), 'a', 'c', 'inside').nodes)).toEqual([
      'b',
      ['c', [['a', ['a1', 'a2']]]],
    ])
  })

  it('never into itself', () => {
    const t = tree()
    expect(o.moveTo(t, 'a', 'a1', 'inside')).toBe(t)
    expect(o.moveTo(t, 'a', 'a', 'after')).toBe(t)
  })
})
