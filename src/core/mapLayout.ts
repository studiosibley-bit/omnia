/**
 * Where every card sits on a map.
 *
 * Whiteboard: wherever it was put. Branches: cards placed by hand (centres and
 * floating ideas) stay put; everything growing from them is laid out as a tidy
 * tree, first-level branches on the right or left, deeper ones following their
 * branch's side. Collapsed branches hide what grows from them.
 */
import type { ID, MapNode, MapStyle } from './model/types'

export interface Size {
  w: number
  h: number
}

export interface Placed {
  id: ID
  /** Centre of the card. */
  x: number
  y: number
  w: number
  h: number
  side: 'left' | 'right' | 'centre'
  depth: number
  /** How many cards are hidden inside this collapsed branch. */
  hidden: number
}

export const H_GAP = 56
export const V_GAP = 12

export function layoutMap(
  nodes: readonly MapNode[],
  style: MapStyle,
  sizeOf: (id: ID) => Size,
): Map<ID, Placed> {
  const placed = new Map<ID, Placed>()
  const ids = new Set(nodes.map((n) => n.id))
  const isTop = (n: MapNode) => style === 'whiteboard' || !n.parentId || !ids.has(n.parentId)

  const kids = new Map<ID, MapNode[]>()
  for (const n of nodes) {
    if (isTop(n)) continue
    const list = kids.get(n.parentId!) ?? []
    list.push(n)
    kids.set(n.parentId!, list)
  }
  for (const list of kids.values()) list.sort((a, b) => a.order - b.order)
  const childrenOf = (id: ID) => kids.get(id) ?? []

  const countAll = (id: ID): number =>
    childrenOf(id).reduce((sum, c) => sum + 1 + countAll(c.id), 0)

  const heights = new Map<ID, number>()
  const blockHeight = (n: MapNode): number => {
    const cached = heights.get(n.id)
    if (cached !== undefined) return cached
    const own = sizeOf(n.id).h
    const children = n.collapsed ? [] : childrenOf(n.id)
    const stacked =
      children.reduce((sum, c) => sum + blockHeight(c), 0) +
      V_GAP * Math.max(0, children.length - 1)
    const h = Math.max(own, stacked)
    heights.set(n.id, h)
    return h
  }

  const placeChildren = (
    parent: Placed,
    children: readonly MapNode[],
    side: 'left' | 'right',
    depth: number,
  ) => {
    const total =
      children.reduce((sum, c) => sum + blockHeight(c), 0) +
      V_GAP * Math.max(0, children.length - 1)
    let top = parent.y - total / 2
    for (const c of children) {
      const size = sizeOf(c.id)
      const block = blockHeight(c)
      const x =
        side === 'right'
          ? parent.x + parent.w / 2 + H_GAP + size.w / 2
          : parent.x - parent.w / 2 - H_GAP - size.w / 2
      const p: Placed = {
        id: c.id,
        x,
        y: top + block / 2,
        w: size.w,
        h: size.h,
        side,
        depth,
        hidden: c.collapsed ? countAll(c.id) : 0,
      }
      placed.set(c.id, p)
      if (!c.collapsed) placeChildren(p, childrenOf(c.id), side, depth + 1)
      top += block + V_GAP
    }
  }

  for (const n of nodes) {
    if (!isTop(n)) continue
    const size = sizeOf(n.id)
    const p: Placed = {
      id: n.id,
      x: n.x,
      y: n.y,
      w: size.w,
      h: size.h,
      side: 'centre',
      depth: 0,
      hidden: n.collapsed ? countAll(n.id) : 0,
    }
    placed.set(n.id, p)
    if (style === 'whiteboard' || n.collapsed) continue
    const children = childrenOf(n.id)
    placeChildren(
      p,
      children.filter((c) => c.side !== 'left'),
      'right',
      1,
    )
    placeChildren(
      p,
      children.filter((c) => c.side === 'left'),
      'left',
      1,
    )
  }
  return placed
}
