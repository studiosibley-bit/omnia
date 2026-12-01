/**
 * Outline (Workflowy-style bullets) — pure tree operations.
 *
 * Every function takes an Outline and returns a new one; nothing is mutated,
 * so each edit becomes an ordinary undoable patch on its entry. Ids are passed
 * in (never generated here) to keep these functions deterministic and testable.
 */
import { plainText } from './mentions'
import type { ID, Outline, OutlineNode } from './model/types'

export const emptyOutline = (): Outline => ({ nodes: [] })

export function isOutline(v: unknown): v is Outline {
  return !!v && typeof v === 'object' && Array.isArray((v as Outline).nodes)
}

export const node = (id: ID, text = '', children: OutlineNode[] = []): OutlineNode => ({
  id,
  text,
  children,
})

/* ------------------------------------------------------------------ */
/* Finding things                                                      */
/* ------------------------------------------------------------------ */

/** Index path from the top level to a node, e.g. [2, 0] = first child of third bullet. */
export function pathOf(nodes: readonly OutlineNode[], id: ID): number[] | null {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!
    if (n.id === id) return [i]
    const sub = pathOf(n.children, id)
    if (sub) return [i, ...sub]
  }
  return null
}

export function findNode(outline: Outline, id: ID): OutlineNode | undefined {
  const path = pathOf(outline.nodes, id)
  if (!path) return undefined
  let list = outline.nodes
  let found: OutlineNode | undefined
  for (const i of path) {
    found = list[i]
    list = found?.children ?? []
  }
  return found
}

/** The chain of ancestors of a node, outermost first (not including the node). */
export function ancestorsOf(outline: Outline, id: ID): OutlineNode[] {
  const path = pathOf(outline.nodes, id)
  if (!path) return []
  const chain: OutlineNode[] = []
  let list = outline.nodes
  for (const i of path.slice(0, -1)) {
    const n = list[i]!
    chain.push(n)
    list = n.children
  }
  return chain
}

export interface VisibleRow {
  node: OutlineNode
  depth: number
  parentId: ID | null
}

/**
 * The bullets you can see, top to bottom — skipping children of collapsed
 * bullets. With `rootId`, only that bullet's descendants (zoomed in).
 */
export function visibleRows(outline: Outline, rootId: ID | null = null): VisibleRow[] {
  const rows: VisibleRow[] = []
  const walk = (list: readonly OutlineNode[], depth: number, parentId: ID | null) => {
    for (const n of list) {
      rows.push({ node: n, depth, parentId })
      if (!n.collapsed && n.children.length) walk(n.children, depth + 1, n.id)
    }
  }
  if (rootId) {
    const root = findNode(outline, rootId)
    if (root) walk(root.children, 0, root.id)
  } else {
    walk(outline.nodes, 0, null)
  }
  return rows
}

/* ------------------------------------------------------------------ */
/* Low-level rebuild                                                   */
/* ------------------------------------------------------------------ */

/** Replace the sibling list that contains the node at `path` (rebuilding ancestors). */
function withSiblings(
  nodes: readonly OutlineNode[],
  path: readonly number[],
  fn: (siblings: OutlineNode[], index: number) => OutlineNode[],
): OutlineNode[] {
  const [head, ...rest] = path
  if (head === undefined) return [...nodes]
  if (rest.length === 0) return fn([...nodes], head)
  return nodes.map((n, i) =>
    i === head ? { ...n, children: withSiblings(n.children, rest, fn) } : n,
  )
}

function updateNode(outline: Outline, id: ID, fn: (n: OutlineNode) => OutlineNode): Outline {
  const path = pathOf(outline.nodes, id)
  if (!path) return outline
  return {
    nodes: withSiblings(outline.nodes, path, (sib, i) => {
      sib[i] = fn(sib[i]!)
      return sib
    }),
  }
}

function removeAt(outline: Outline, id: ID): { outline: Outline; removed?: OutlineNode } {
  const path = pathOf(outline.nodes, id)
  if (!path) return { outline }
  let removed: OutlineNode | undefined
  const nodes = withSiblings(outline.nodes, path, (sib, i) => {
    removed = sib.splice(i, 1)[0]
    return sib
  })
  return { outline: { nodes }, removed }
}

/* ------------------------------------------------------------------ */
/* Editing                                                             */
/* ------------------------------------------------------------------ */

/**
 * Drag and drop: move a bullet (with everything under it) before or after
 * another, or inside it as its first child. Never into itself.
 */
export function moveTo(
  outline: Outline,
  id: ID,
  targetId: ID,
  where: 'before' | 'after' | 'inside',
): Outline {
  if (id === targetId) return outline
  const moving = findNode(outline, id)
  if (!moving || findNode({ nodes: moving.children }, targetId)) return outline
  const { outline: without, removed } = removeAt(outline, id)
  if (!removed) return outline
  if (where === 'inside') return insertFirstChild(without, targetId, removed)
  const path = pathOf(without.nodes, targetId)
  if (!path) return outline
  return {
    nodes: withSiblings(without.nodes, path, (sib, i) => {
      sib.splice(where === 'before' ? i : i + 1, 0, removed)
      return sib
    }),
  }
}

export function setText(outline: Outline, id: ID, text: string): Outline {
  return updateNode(outline, id, (n) => ({ ...n, text }))
}

export function toggleCollapsed(outline: Outline, id: ID, collapsed?: boolean): Outline {
  return updateNode(outline, id, (n) =>
    n.children.length === 0 ? n : { ...n, collapsed: collapsed ?? !n.collapsed },
  )
}

export function toggleDone(outline: Outline, id: ID): Outline {
  return updateNode(outline, id, (n) => ({ ...n, done: !n.done }))
}

/** Add a bullet as a sibling right after `afterId`, or at the start of `parentId`'s children. */
export function insertAfter(outline: Outline, afterId: ID, newNode: OutlineNode): Outline {
  const path = pathOf(outline.nodes, afterId)
  if (!path) return { nodes: [...outline.nodes, newNode] }
  return {
    nodes: withSiblings(outline.nodes, path, (sib, i) => {
      sib.splice(i + 1, 0, newNode)
      return sib
    }),
  }
}

export function insertFirstChild(
  outline: Outline,
  parentId: ID | null,
  newNode: OutlineNode,
): Outline {
  if (parentId === null) return { nodes: [newNode, ...outline.nodes] }
  return updateNode(outline, parentId, (n) => ({
    ...n,
    collapsed: false,
    children: [newNode, ...n.children],
  }))
}

/**
 * Enter. Splits the bullet at the caret:
 *  - caret at the very start of a non-empty bullet → new empty bullet above;
 *  - otherwise the text after the caret moves to a new bullet below — as the
 *    first child if this bullet has visible children (like Workflowy).
 * Returns the id that should receive focus.
 */
export function split(
  outline: Outline,
  id: ID,
  caret: number,
  newId: ID,
): { outline: Outline; focusId: ID; focusAt: number } {
  const current = findNode(outline, id)
  if (!current) return { outline, focusId: id, focusAt: caret }

  if (caret === 0 && current.text.length > 0) {
    const path = pathOf(outline.nodes, id)!
    const nodes = withSiblings(outline.nodes, path, (sib, i) => {
      sib.splice(i, 0, node(newId))
      return sib
    })
    return { outline: { nodes }, focusId: id, focusAt: 0 }
  }

  const before = current.text.slice(0, caret)
  const after = current.text.slice(caret)
  let next = setText(outline, id, before)
  const fresh = node(newId, after)
  next =
    current.children.length > 0 && !current.collapsed
      ? insertFirstChild(next, id, fresh)
      : insertAfter(next, id, fresh)
  return { outline: next, focusId: newId, focusAt: 0 }
}

/** Tab: become the last child of the bullet above. */
export function indent(outline: Outline, id: ID): Outline {
  const path = pathOf(outline.nodes, id)
  if (!path || path[path.length - 1] === 0) return outline // nothing above to nest under
  let moving: OutlineNode | undefined
  const nodes = withSiblings(outline.nodes, path, (sib, i) => {
    moving = sib[i]
    const prev = sib[i - 1]!
    sib[i - 1] = { ...prev, collapsed: false, children: [...prev.children, moving!] }
    sib.splice(i, 1)
    return sib
  })
  return { nodes }
}

/** Shift-Tab: move out one level, to just after the parent. `floorId` stops at a zoomed root. */
export function outdent(outline: Outline, id: ID, floorId: ID | null = null): Outline {
  const path = pathOf(outline.nodes, id)
  if (!path || path.length < 2) return outline // already at the top level
  const parentPath = path.slice(0, -1)
  const parent = findAtPath(outline.nodes, parentPath)
  if (parent && parent.id === floorId) return outline
  const { outline: without, removed } = removeAt(outline, id)
  if (!removed || !parent) return outline
  return insertAfter(without, parent.id, removed)
}

function findAtPath(
  nodes: readonly OutlineNode[],
  path: readonly number[],
): OutlineNode | undefined {
  let list = nodes
  let n: OutlineNode | undefined
  for (const i of path) {
    n = list[i]
    list = n?.children ?? []
  }
  return n
}

/** Delete a bullet (and anything nested in it). */
export function remove(outline: Outline, id: ID): Outline {
  return removeAt(outline, id).outline
}

/**
 * Backspace at the start of a bullet: join its text onto the bullet above.
 * Only for bullets without children (Workflowy refuses otherwise, to avoid
 * surprising re-parenting). Returns where the caret should land.
 */
export function mergeUp(
  outline: Outline,
  id: ID,
  previousId: ID,
): { outline: Outline; focusId: ID; focusAt: number } | null {
  const current = findNode(outline, id)
  const previous = findNode(outline, previousId)
  if (!current || !previous || current.children.length > 0) return null
  const joinAt = previous.text.length
  const next = setText(remove(outline, id), previousId, previous.text + current.text)
  return { outline: next, focusId: previousId, focusAt: joinAt }
}

/** Move a bullet up or down among its siblings. */
export function moveWithinSiblings(outline: Outline, id: ID, delta: -1 | 1): Outline {
  const path = pathOf(outline.nodes, id)
  if (!path) return outline
  return {
    nodes: withSiblings(outline.nodes, path, (sib, i) => {
      const j = i + delta
      if (j < 0 || j >= sib.length) return sib
      ;[sib[i], sib[j]] = [sib[j]!, sib[i]!]
      return sib
    }),
  }
}

/* ------------------------------------------------------------------ */
/* Text conversion                                                     */
/* ------------------------------------------------------------------ */

const BULLET_PREFIX = /^(?:[-*•‣◦]\s+|\d+[.)]\s+|\[[ xX]\]\s+)/

/**
 * Turn pasted or old plain text into bullets. Indentation (tabs or every two
 * spaces) becomes nesting; leading "- ", "* ", "1. " markers are dropped.
 */
export function fromText(text: string, newId: () => ID): OutlineNode[] {
  const roots: OutlineNode[] = []
  const stack: Array<{ depth: number; node: OutlineNode }> = []
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) continue
    const indent = raw.match(/^[\t ]*/)![0].replace(/\t/g, '  ').length
    const depth = Math.floor(indent / 2)
    const done = /^\s*\[[xX]\]\s+/.test(raw)
    const n: OutlineNode = {
      ...node(newId(), raw.trim().replace(BULLET_PREFIX, '')),
      ...(done ? { done } : {}),
    }
    while (stack.length && stack[stack.length - 1]!.depth >= depth) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) parent.node.children.push(n)
    else roots.push(n)
    stack.push({ depth, node: n })
  }
  return roots
}

/** Insert several parsed bullets after `afterId`, keeping their nesting. */
export function insertManyAfter(
  outline: Outline,
  afterId: ID | null,
  nodes: OutlineNode[],
): Outline {
  let next = outline
  let anchor = afterId
  for (const n of nodes) {
    next = anchor ? insertAfter(next, anchor, n) : { nodes: [...next.nodes, n] }
    anchor = n.id
  }
  return next
}

/** Indented plain text, one bullet per line (for snippets, search and export). */
export function toText(outline: Outline | readonly OutlineNode[], indent = '  '): string {
  const lines: string[] = []
  const walk = (list: readonly OutlineNode[], depth: number) => {
    for (const n of list) {
      lines.push(indent.repeat(depth) + n.text)
      walk(n.children, depth + 1)
    }
  }
  walk('nodes' in outline ? outline.nodes : outline, 0)
  return lines.join('\n')
}

/** Readable text with bullet marks ("• one\n  • two") for long-text fields. */
export function toBulletText(outline: Outline): string {
  if (outline.nodes.length === 0) return ''
  return toText(outline)
    .split('\n')
    .map((line) => line.replace(/^(\s*)/, '$1• '))
    .join('\n')
}

/** The first few bullet texts, flattened — for list previews. */
export function preview(outline: Outline, maxChars = 160): string {
  const parts: string[] = []
  let length = 0
  const walk = (list: readonly OutlineNode[]) => {
    for (const n of list) {
      if (length > maxChars) return
      const t = plainText(n.text).trim()
      if (t) {
        parts.push(t)
        length += t.length + 3
      }
      walk(n.children)
    }
  }
  walk(outline.nodes)
  return parts.join(' · ')
}

export function countNodes(outline: Outline): number {
  let n = 0
  const walk = (list: readonly OutlineNode[]) => {
    for (const x of list) {
      n++
      walk(x.children)
    }
  }
  walk(outline.nodes)
  return n
}
