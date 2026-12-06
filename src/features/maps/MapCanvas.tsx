/**
 * The map canvas (Stage 2, D33).
 *
 * Branches: Tab grows a branch, Enter adds the next idea, typing replaces a
 * card's words, arrows move around, and everything lays itself out.
 * Whiteboard: double-click to drop a card anywhere, Tab adds a connected card.
 * Both: drag a card's dot onto another card to draw a line. A line between two
 * entries is a real relationship, shown on both entries' pages.
 *
 * New cards are "ghosts" until you type something, so an abandoned card never
 * reaches the data or the undo history.
 */
import '@xyflow/react/dist/base.css'
import {
  Background,
  BackgroundVariant,
  MarkerType,
  Panel,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type NodeChange,
  type XYPosition,
} from '@xyflow/react'
import {
  ArrowUpRight,
  Clapperboard,
  ListPlus,
  Maximize,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { useNavigate } from 'react-router'
import { applyPatches, entityTypesInOrder } from '../../core/doc'
import { newId } from '../../core/ids'
import { layoutMap, type Size } from '../../core/mapLayout'
import {
  addNode,
  cardLabel,
  childrenOf,
  connectNodes,
  isMutualKind,
  isPlotBoard,
  linkNodeToEntry,
  moveNode,
  nodesOf,
  edgesOf,
  nodeToEntry,
  orderFor,
  relationshipsOnMap,
  removeMapEdge,
  removeNodes,
  sideFor,
  subtreeIds,
  updateMapEdge,
  updateNode,
} from '../../core/maps'
import { plainText } from '../../core/mentions'
import {
  CAT_COLORS,
  type CatColor,
  type ID,
  type MapNode,
  type MindMap,
} from '../../core/model/types'
import { removeLink, updateEntity, updateLink } from '../../core/ops'
import { currentPlan, isLeafKind, scenesInOrder, unitLabel, unplacedOf } from '../../core/plans'
import {
  addPlanCard,
  cardToScene,
  cardToUnplaced,
  planCardInfo,
  planPartsOffBoard,
  PLOT_LINE_WORDS,
  renamePlanCard,
} from '../../core/storyMap'
import { useActions, useWorkspace, useWorkspaceStore } from '../../state/react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { EntityPicker } from '../entries/EntityPicker'
import { MentionProvider } from '../mentions/MentionContext'
import { CardNode, type CardNodeType } from './CardNode'
import { MapActionsContext, type FinishHow, type MapActions } from './mapActions'
import { BranchEdge, LineEdge, type BranchEdgeType, type LineEdgeType } from './MapEdges'
import styles from './MapCanvas.module.css'

const nodeTypes = { card: CardNode }
const edgeTypes = { branch: BranchEdge, line: LineEdge }
const BRANCH_COLORS: CatColor[] = ['blue', 'teal', 'green', 'amber', 'orange', 'rose', 'violet']
const ESTIMATE: Size = { w: 120, h: 36 }
const MENTION = /^\s*@\[[^\]\n]*\]\(([A-Za-z0-9_-]+)\)\s*$/

interface Ghost {
  id: ID
  parentId: ID | null
  after?: ID
  side?: 'left' | 'right'
  /** Centre, for cards placed by hand. */
  x: number
  y: number
  /** Whiteboard: draw a line from this card once the new one exists. */
  connectFrom?: ID
}

type Dir = 'left' | 'right' | 'up' | 'down'

/** The smallest zoom a map opens at, so its cards can be read (R5). */
const READABLE = 0.75

export function MapCanvas({ map }: { map: MindMap }) {
  const doc = useWorkspace((s) => s.doc)!
  const store = useWorkspaceStore()
  const { perform, undo } = useActions()
  const navigate = useNavigate()
  const flow = useReactFlow<CardNodeType, BranchEdgeType | LineEdgeType>()
  const wrapper = useRef<HTMLDivElement>(null)
  const branches = map.style === 'branches'
  /** A story's plot board (D54): the story it maps, and that story's plan. */
  const story = map.storyId && isPlotBoard(map) ? doc.projects[map.storyId] : undefined
  const storyPlan = story ? currentPlan(doc, story.id) : undefined

  const [sizes, setSizes] = useState<ReadonlyMap<ID, Size>>(new Map())
  const [selected, setSelected] = useState<ReadonlySet<ID>>(new Set())
  const [selectedLine, setSelectedLine] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: ID; seed: string | null } | null>(null)
  const [editingLine, setEditingLine] = useState<string | null>(null)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const [drag, setDrag] = useState<ReadonlyMap<ID, XYPosition>>(new Map())
  const [dropTarget, setDropTarget] = useState<ID | null>(null)
  const [connecting, setConnecting] = useState(false)

  /* ---------- What's on the map ---------- */

  const live = useMemo(() => nodesOf(doc, map.id), [doc, map.id])
  const lines = useMemo(() => edgesOf(doc, map.id), [doc, map.id])

  const all = useMemo(() => {
    const list = [...live]
    if (ghost) {
      const siblings = childrenOf(live, ghost.parentId)
      const parent = ghost.parentId ? live.find((n) => n.id === ghost.parentId) : undefined
      list.push({
        id: ghost.id,
        spaceId: doc.space.id,
        mapId: map.id,
        text: '',
        parentId: ghost.parentId,
        order: ghost.parentId ? orderFor(siblings, ghost.after) : 0,
        x: ghost.x,
        y: ghost.y,
        ...(parent && parent.parentId === null
          ? { side: ghost.side ?? sideFor(live, parent) }
          : {}),
        createdAt: 0,
        updatedAt: 0,
      })
    }
    return list
  }, [live, ghost, doc.space.id, map.id])

  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all])
  const isTop = useCallback(
    (n: MapNode) => !branches || !n.parentId || !byId.has(n.parentId),
    [branches, byId],
  )

  const placed = useMemo(() => {
    // Cards placed by hand follow the pointer while dragged (and their branches with them).
    const withDrag = all.map((n) => {
      const p = drag.get(n.id)
      if (!p || !isTop(n)) return n
      const s = sizes.get(n.id) ?? ESTIMATE
      return { ...n, x: p.x + s.w / 2, y: p.y + s.h / 2 }
    })
    return layoutMap(withDrag, map.style, (id) => sizes.get(id) ?? ESTIMATE)
  }, [all, drag, sizes, map.style, isTop])

  /** A branches map always keeps its main centre (rename it instead). */
  const mainCentre = useMemo(
    () =>
      branches
        ? live.filter((n) => !n.parentId).sort((a, b) => a.createdAt - b.createdAt)[0]?.id
        : undefined,
    [branches, live],
  )

  const parents = useMemo(() => new Set(all.map((n) => n.parentId).filter(Boolean)), [all])

  /** Each first-level branch gets its own colour; what grows from it shares it. */
  const branchColor = useMemo(() => {
    const out = new Map<ID, CatColor | null>()
    const get = (n: MapNode): CatColor | null => {
      if (out.has(n.id)) return out.get(n.id)!
      let c: CatColor | null = n.color ?? null
      if (!c && !isTop(n)) {
        const parent = byId.get(n.parentId!)!
        if (isTop(parent)) {
          const i = childrenOf(all, parent.id).findIndex((x) => x.id === n.id)
          c = BRANCH_COLORS[i % BRANCH_COLORS.length]!
        } else c = get(parent)
      }
      out.set(n.id, c)
      return c
    }
    for (const n of all) get(n)
    return out
  }, [all, byId, isTop])

  // Fit once more when the cards have their real sizes: the first fit uses
  // guessed sizes, so wide cards could open cut off at the edge.
  const fittedFor = useRef<ID | null>(null)
  // Open readable (audit R5): fit the whole map, but never smaller than
  // READABLE — a bigger map opens at its top-left corner instead, and "Fit to
  // screen" still shows all of it.
  const openView = useCallback(async () => {
    await flow.fitView({ padding: 0.3, maxZoom: 1 })
    if (flow.getZoom() >= READABLE) return
    const b = flow.getNodesBounds(flow.getNodes())
    await flow.setViewport({ x: 32 - b.x * READABLE, y: 72 - b.y * READABLE, zoom: READABLE })
  }, [flow])
  useEffect(() => {
    if (fittedFor.current === map.id || placed.size === 0) return
    for (const id of placed.keys()) if (!sizes.has(id)) return
    // Wait for the layout to settle (sizes move cards); a newer change resets the wait.
    const t = setTimeout(() => {
      fittedFor.current = map.id
      void openView()
      // A new Branches map (just its centre idea) opens ready for the keys it shows: the
      // centre is selected, so typing renames it and Tab grows a branch (audit M1).
      if (branches && placed.size === 1) {
        setSelected(new Set(placed.keys()))
        setSelectedLine(null)
        wrapper.current?.focus({ preventScroll: true })
      }
    }, 120)
    return () => clearTimeout(t)
  }, [placed, sizes, map.id, openView, branches])

  /* ---------- Cards and lines for the canvas ---------- */

  const rfNodes: CardNodeType[] = useMemo(
    () =>
      [...placed.values()].map((p) => {
        const n = byId.get(p.id)!
        const size = sizes.get(p.id)
        const e = n.entityId ? doc.entities[n.entityId] : undefined
        const t = e ? doc.entityTypes[e.typeId] : undefined
        return {
          id: p.id,
          type: 'card' as const,
          position: drag.get(p.id) ?? { x: p.x - p.w / 2, y: p.y - p.h / 2 },
          // Known sizes, or a guess so a new card shows (and can take focus) at once.
          ...(size
            ? { measured: { width: size.w, height: size.h } }
            : { initialWidth: ESTIMATE.w, initialHeight: ESTIMATE.h }),
          selected: selected.has(p.id),
          draggable: editing?.id !== p.id,
          data: {
            label: cardLabel(doc, n),
            stored: n.text,
            entity: n.entityId
              ? {
                  id: n.entityId,
                  icon: t?.icon ?? 'file-text',
                  color: t?.color ?? 'violet',
                  typeName: t?.name ?? 'Entry',
                  imageId: e?.imageIds[0] ?? null,
                  missing: !e || e.deletedAt !== undefined,
                }
              : null,
            plan: n.planNodeId
              ? (() => {
                  const info = planCardInfo(doc, n)
                  return info
                    ? { id: n.planNodeId, label: info.label, missing: false }
                    : { id: n.planNodeId, label: 'Not in this version', missing: true }
                })()
              : null,
            tint: n.color ?? (branches && p.depth > 0 ? (branchColor.get(n.id) ?? null) : null),
            depth: p.depth,
            side: p.side,
            style: map.style,
            hidden: p.hidden,
            hasChildren: parents.has(n.id),
            collapsed: !!n.collapsed,
            editing: editing?.id === p.id,
            seed: editing?.id === p.id ? editing.seed : null,
            dropTarget: dropTarget === p.id,
          },
        }
      }),
    [
      placed,
      byId,
      sizes,
      doc,
      drag,
      selected,
      editing,
      branches,
      branchColor,
      map.style,
      parents,
      dropTarget,
    ],
  )

  const rfEdges = useMemo(() => {
    const out: Array<BranchEdgeType | LineEdgeType> = []
    const centre = mainCentre ? placed.get(mainCentre) : undefined
    const away = centre ? { x: centre.x, y: centre.y } : null
    if (branches) {
      for (const p of placed.values()) {
        const n = byId.get(p.id)!
        if (isTop(n) || !placed.has(n.parentId!)) continue
        out.push({
          id: `b:${n.id}`,
          type: 'branch',
          source: n.parentId!,
          target: n.id,
          selectable: false,
          focusable: false,
          data: {
            side: p.side === 'left' ? 'left' : 'right',
            color: branchColor.get(n.id) ?? null,
            depth: p.depth,
          },
        })
      }
    }
    for (const { link, from, to } of relationshipsOnMap(doc, live)) {
      if (!placed.has(from.id) || !placed.has(to.id)) continue
      const id = `l:${link.id}`
      out.push({
        id,
        type: 'line',
        source: from.id,
        target: to.id,
        selected: selectedLine === id,
        ...(link.directed
          ? { markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 } }
          : {}),
        data: { label: link.kind, kind: 'link', editing: editingLine === id, away },
      })
    }
    for (const e of lines) {
      if (!placed.has(e.fromId) || !placed.has(e.toId)) continue
      const id = `e:${e.id}`
      out.push({
        id,
        type: 'line',
        source: e.fromId,
        target: e.toId,
        selected: selectedLine === id,
        // A plot board's lines read one way: this leads to / causes that.
        ...(story ? { markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 } } : {}),
        data: {
          label: e.label,
          kind: 'edge',
          editing: editingLine === id,
          away,
          ...(story ? { suggest: PLOT_LINE_WORDS } : {}),
        },
      })
    }
    return out
  }, [
    branches,
    placed,
    byId,
    isTop,
    branchColor,
    doc,
    live,
    lines,
    selectedLine,
    editingLine,
    mainCentre,
    story,
  ])

  /* ---------- Changes coming from the canvas ---------- */

  const onNodesChange = useCallback((changes: NodeChange<CardNodeType>[]) => {
    const measured: Array<[ID, Size]> = []
    const moved: Array<[ID, XYPosition]> = []
    const picks: Array<[ID, boolean]> = []
    for (const c of changes) {
      if (c.type === 'dimensions' && c.dimensions) {
        measured.push([c.id, { w: c.dimensions.width, h: c.dimensions.height }])
      } else if (c.type === 'position' && c.position && c.dragging) {
        moved.push([c.id, c.position])
      } else if (c.type === 'select') {
        picks.push([c.id, c.selected])
      }
    }
    if (measured.length) {
      setSizes((prev) => {
        let next: Map<ID, Size> | null = null
        for (const [id, s] of measured) {
          const old = prev.get(id)
          if (old && Math.abs(old.w - s.w) < 0.5 && Math.abs(old.h - s.h) < 0.5) continue
          next ??= new Map(prev)
          next.set(id, s)
        }
        return next ?? prev
      })
    }
    if (moved.length) {
      setDrag((prev) => {
        const next = new Map(prev)
        for (const [id, p] of moved) next.set(id, p)
        return next
      })
    }
    if (picks.length) {
      setSelected((prev) => {
        const next = new Set(prev)
        for (const [id, on] of picks) {
          if (on) next.add(id)
          else next.delete(id)
        }
        return next
      })
      if (picks.some(([, on]) => on)) setSelectedLine(null)
    }
  }, [])

  const onEdgesChange = useCallback((changes: EdgeChange<BranchEdgeType | LineEdgeType>[]) => {
    for (const c of changes) {
      if (c.type !== 'select') continue
      if (c.selected) {
        setSelectedLine(c.id)
        setSelected(new Set())
      } else setSelectedLine((cur) => (cur === c.id ? null : cur))
    }
  }, [])

  /* ---------- Making cards ---------- */

  const fresh = () => store.getState().doc!

  function startGhost(g: Ghost) {
    setGhost(g)
    setSelected(new Set([g.id]))
    setSelectedLine(null)
    setEditing({ id: g.id, seed: null })
  }

  function newChild(parent: MapNode) {
    if (!branches) return newConnected(parent)
    if (parent.collapsed) {
      perform('Unfold branch', (ctx, d) => updateNode(d!, parent.id, { collapsed: false }, ctx))
    }
    startGhost({ id: newId(), parentId: parent.id, x: 0, y: 0 })
  }

  function newSibling(n: MapNode) {
    const d = fresh()
    if (!n.parentId || !d.mapNodes[n.parentId] || d.mapNodes[n.parentId]!.deletedAt)
      return newChild(n)
    startGhost({
      id: newId(),
      parentId: n.parentId,
      after: n.id,
      ...(n.side ? { side: n.side } : {}),
      x: 0,
      y: 0,
    })
  }

  /** Whiteboard: a new card to the right, joined to this one by a line. */
  function newConnected(from: MapNode) {
    const p = placed.get(from.id)
    if (!p) return
    const x = p.x + p.w / 2 + 72 + ESTIMATE.w / 2
    let y = p.y
    const clash = (yy: number) =>
      [...placed.values()].some(
        (o) =>
          Math.abs(o.x - x) < (o.w + ESTIMATE.w) / 2 + 16 &&
          Math.abs(o.y - yy) < (o.h + ESTIMATE.h) / 2 + 12,
      )
    for (let i = 0; i < 20 && clash(y); i++) y += ESTIMATE.h + 16
    startGhost({ id: newId(), parentId: null, x, y, connectFrom: from.id })
  }

  function newAt(point: XYPosition, connectFrom?: ID) {
    startGhost({
      id: newId(),
      parentId: null,
      x: point.x,
      y: point.y,
      ...(connectFrom ? { connectFrom } : {}),
    })
  }

  function viewCentre(): XYPosition {
    const r = wrapper.current?.getBoundingClientRect()
    if (!r) return { x: 0, y: 0 }
    return flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }

  function select(id: ID | null | undefined) {
    setSelected(id ? new Set([id]) : new Set())
    setSelectedLine(null)
  }

  function alreadyOnMap(entityId: ID) {
    const existing = nodesOf(fresh(), map.id).find((n) => n.entityId === entityId)
    if (existing) {
      toast('That entry is already on this map')
      select(existing.id)
      return true
    }
    return false
  }

  /* ---------- Editing ---------- */

  function finishEdit(id: ID, value: string, how: FinishHow) {
    setEditing(null)
    const d = fresh()
    const mention = MENTION.exec(value)?.[1] ?? null
    const empty = !plainText(value).trim()
    let node: MapNode | null = null

    if (ghost?.id === id) {
      const g = ghost
      setGhost(null)
      if (empty) {
        // Tab on a new, empty card indents it: it becomes the first branch of
        // the card above it (like an outline), instead of being thrown away.
        const above = g.after ? d.mapNodes[g.after] : undefined
        if (how === 'tab' && branches && above && above.deletedAt === undefined) {
          select(above.id)
          return newChild(above)
        }
        return select(g.parentId ?? g.connectFrom)
      }
      if (mention && alreadyOnMap(mention)) return
      const r = perform('Add card', (ctx, doc0) => {
        const a = addNode(
          doc0!,
          {
            id: g.id,
            mapId: map.id,
            parentId: g.parentId,
            ...(g.after ? { after: g.after } : {}),
            ...(g.side ? { side: g.side } : {}),
            x: g.x,
            y: g.y,
            ...(mention ? { entityId: mention } : { text: value }),
          },
          ctx,
        )
        let patches = a.patches
        if (g.connectFrom && doc0!.mapNodes[g.connectFrom]) {
          patches = [
            ...patches,
            ...connectNodes(applyPatches(doc0!, patches), g.connectFrom, g.id, ctx).patches,
          ]
        }
        return { node: a.node, patches }
      })
      node = r?.node ?? null
    } else {
      node = d.mapNodes[id] ?? null
      if (!node) return
      if (node.planNodeId && planCardInfo(d, node)) {
        const title = value.replace(/\s+/g, ' ').trim()
        if (title && title !== planCardInfo(d, node)!.title) {
          perform('Rename scene', (ctx, doc0) => renamePlanCard(doc0!, node!.id, title, ctx))
        }
      } else if (node.entityId) {
        const e = d.entities[node.entityId]
        const title = value.replace(/\s+/g, ' ').trim()
        if (e && title && title !== e.title) {
          perform('Rename entry', (ctx, doc0) => updateEntity(doc0!, e.id, { title }, ctx))
        }
      } else if (mention) {
        if (alreadyOnMap(mention)) return
        perform('Make card an entry', (ctx, doc0) => linkNodeToEntry(doc0!, id, mention, ctx))
      } else if (value !== node.text) {
        if (empty && !parents.has(id)) {
          perform('Remove card', (ctx, doc0) => removeNodes(doc0!, [id], ctx))
          return select(node.parentId)
        }
        perform('Edit card', (ctx, doc0) => updateNode(doc0!, id, { text: value }, ctx))
      }
    }
    if (!node) return
    select(node.id)
    if (how === 'enter' && branches) newSibling(node)
    else if (how === 'tab') newChild(node)
    // Clicking elsewhere already moved focus; otherwise keep the keyboard on the map.
    else if (how !== 'blur') wrapper.current?.focus({ preventScroll: true })
  }

  function finishLineEdit(edgeId: string, value: string | null) {
    setEditingLine(null)
    wrapper.current?.focus({ preventScroll: true })
    if (value === null) return
    const d = fresh()
    const id = edgeId.slice(2)
    if (edgeId.startsWith('l:')) {
      const link = d.links[id]
      const kind = value.trim() || 'related to'
      if (!link || kind === link.kind) return
      perform('Rename relationship', (ctx, doc0) =>
        updateLink(
          doc0!,
          id,
          { kind, ...(link.fieldId ? {} : { directed: !isMutualKind(kind) }) },
          ctx,
        ),
      )
    } else {
      const e = d.mapEdges[id]
      if (!e || e.label === value.trim()) return
      perform('Label line', (ctx, doc0) => updateMapEdge(doc0!, id, { label: value }, ctx))
    }
  }

  function toggleCollapse(id: ID) {
    const n = fresh().mapNodes[id]
    if (!n) return
    perform(n.collapsed ? 'Unfold branch' : 'Fold branch', (ctx, d) =>
      updateNode(d!, id, { collapsed: !n.collapsed }, ctx),
    )
    if (!n.collapsed) {
      const inside = subtreeIds(live, id)
      if ([...selected].some((s) => s !== id && inside.has(s))) select(id)
    }
  }

  function removeCards(requested: ID[]) {
    const ids = requested.filter((id) => id !== mainCentre)
    if (ids.length === 0) {
      toast('The centre stays — type to rename it')
      return
    }
    const d = fresh()
    const first = d.mapNodes[ids[0]!]
    const gone = new Set<ID>()
    for (const id of ids) for (const x of subtreeIds(live, id)) gone.add(x)
    perform(gone.size > 1 ? 'Remove cards' : 'Remove card', (ctx, doc0) =>
      removeNodes(doc0!, ids, ctx),
    )
    select(first?.parentId && !gone.has(first.parentId) ? first.parentId : null)
    toast(gone.size > 1 ? `Removed ${gone.size} cards` : 'Removed card', {
      action: { label: 'Undo', run: () => undo() },
    })
  }

  function removeLine(edgeId: string) {
    const id = edgeId.slice(2)
    if (edgeId.startsWith('l:')) {
      perform('Remove relationship', (_ctx, d) => removeLink(d!, id))
      toast('Relationship removed from both entries', {
        action: { label: 'Undo', run: () => undo() },
      })
    } else if (edgeId.startsWith('e:')) {
      perform('Remove line', (ctx, d) => removeMapEdge(d!, id, ctx))
    }
    setSelectedLine(null)
  }

  const actions: MapActions = {
    startEdit: (id) => {
      select(id)
      setEditing({ id, seed: null })
    },
    finishEdit,
    toggleCollapse,
    openEntry: (entityId) => navigate(`/space/${doc.space.id}/entry/${entityId}`),
    openPlanPart: (planNodeId) =>
      story &&
      navigate(
        // Not placed yet (D66): it waits on the list beside the outline.
        storyPlan && unplacedOf(storyPlan).some((n) => n.id === planNodeId)
          ? `/space/${doc.space.id}/story/${story.id}?view=outline`
          : `/space/${doc.space.id}/story/${story.id}?el=${planNodeId}`,
      ),
    startLineEdit: (id) => {
      setSelectedLine(id)
      setEditingLine(id)
    },
    finishLineEdit,
  }

  /* ---------- Dragging ---------- */

  function onNodeDrag(_e: unknown, node: CardNodeType) {
    const n = byId.get(node.id)
    if (!branches || !n || isTop(n) || selected.size > 1) return
    const inside = subtreeIds(live, n.id)
    const hit = flow.getIntersectingNodes(node).find((o) => !inside.has(o.id) && o.id !== ghost?.id)
    setDropTarget(hit?.id ?? null)
  }

  function onNodeDragStop(_e: unknown, node: CardNodeType, dragged: CardNodeType[]) {
    const target = dropTarget
    setDrag(new Map())
    setDropTarget(null)
    const moving = dragged.length ? dragged : [node]
    const centreOf = (m: CardNodeType) => {
      const s = sizes.get(m.id) ?? ESTIMATE
      return { x: m.position.x + s.w / 2, y: m.position.y + s.h / 2 }
    }
    const n = byId.get(node.id)
    if (branches && moving.length === 1 && n && !isTop(n)) {
      const c = centreOf(node)
      if (target) {
        const t = placed.get(target)
        const firstLevel = t && t.depth === 0
        perform('Move card', (ctx, d) =>
          moveNode(
            d!,
            n.id,
            {
              parentId: target,
              ...(firstLevel ? { side: c.x < t.x ? ('left' as const) : ('right' as const) } : {}),
            },
            ctx,
          ),
        )
      } else {
        const p = placed.get(n.id)
        if (p && Math.hypot(c.x - p.x, c.y - p.y) > 48) {
          perform('Move card', (ctx, d) =>
            moveNode(d!, n.id, { parentId: null, x: c.x, y: c.y }, ctx),
          )
        }
      }
      return
    }
    perform('Move cards', (ctx, d) =>
      moving.flatMap((m) => {
        const card = d!.mapNodes[m.id]
        if (!card || (branches && card.parentId && d!.mapNodes[card.parentId])) return []
        const c = centreOf(m)
        return updateNode(d!, m.id, { x: Math.round(c.x), y: Math.round(c.y) }, ctx)
      }),
    )
  }

  /* ---------- Lines ---------- */

  function onConnect(c: Connection) {
    if (!c.source || !c.target || c.source === c.target) return
    const d = fresh()
    if (!d.mapNodes[c.source] || !d.mapNodes[c.target]) return
    const r = perform('Connect', (ctx, doc0) => connectNodes(doc0!, c.source, c.target, ctx))
    if (!r) return
    if (!r.created) {
      toast('They’re already connected')
      return
    }
    if (r.kind === 'link') {
      // A new relationship: name it straight away (typing replaces "related to").
      setSelected(new Set())
      setSelectedLine(`l:${r.link.id}`)
      setEditingLine(`l:${r.link.id}`)
    }
  }

  function onConnectEnd(event: MouseEvent | TouchEvent, state: FinalConnectionState) {
    setConnecting(false)
    if (state.isValid || !state.fromNode || state.toNode) return
    const point = 'changedTouches' in event ? event.changedTouches[0]! : event
    const at = flow.screenToFlowPosition({ x: point.clientX, y: point.clientY })
    if (!fresh().mapNodes[state.fromNode.id]) return
    newAt(at, state.fromNode.id)
  }

  /* ---------- Keyboard ---------- */

  function neighbour(from: ID, dir: Dir): ID | null {
    const p = placed.get(from)
    const n = byId.get(from)
    if (!p || !n) return null
    if (branches) {
      const outward =
        (dir === 'right' && p.side !== 'left') || (dir === 'left' && p.side !== 'right')
      const inward =
        (dir === 'left' && p.side === 'right') || (dir === 'right' && p.side === 'left')
      if (inward && n.parentId && placed.has(n.parentId)) return n.parentId
      if (outward && !n.collapsed) {
        const kids = childrenOf(all, n.id)
          .map((k) => placed.get(k.id))
          .filter((k): k is NonNullable<typeof k> => !!k && (p.side !== 'centre' || k.side === dir))
          .sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))
        if (kids[0]) return kids[0].id
      }
      if ((dir === 'up' || dir === 'down') && !isTop(n)) {
        const sibs = childrenOf(all, n.parentId)
          .map((k) => placed.get(k.id))
          .filter((k): k is NonNullable<typeof k> => !!k && k.side === p.side)
        const i = sibs.findIndex((s) => s.id === from)
        const next = sibs[dir === 'up' ? i - 1 : i + 1]
        if (next) return next.id
      }
    }
    // Otherwise: the nearest card in that direction.
    let best: { id: ID; score: number } | null = null
    for (const o of placed.values()) {
      if (o.id === from) continue
      const dx = o.x - p.x
      const dy = o.y - p.y
      const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy
      const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
      if (along <= 8) continue
      const score = along + across * 2
      if (!best || score < best.score) best = { id: o.id, score }
    }
    return best?.id ?? null
  }

  function reorder(n: MapNode, dir: 'up' | 'down') {
    const p = placed.get(n.id)
    const sibs = childrenOf(live, n.parentId).filter(
      (s) => !p || p.side === 'centre' || (placed.get(s.id)?.side ?? p.side) === p.side,
    )
    const i = sibs.findIndex((s) => s.id === n.id)
    const all0 = childrenOf(live, n.parentId)
    if (dir === 'up' && i > 0) {
      const before = sibs[i - 1]!
      const j = all0.findIndex((s) => s.id === before.id)
      const after = j > 0 ? all0[j - 1]!.id : null
      perform('Move card', (ctx, d) => moveNode(d!, n.id, { parentId: n.parentId, after }, ctx))
    } else if (dir === 'down' && i >= 0 && i < sibs.length - 1) {
      perform('Move card', (ctx, d) =>
        moveNode(d!, n.id, { parentId: n.parentId, after: sibs[i + 1]!.id }, ctx),
      )
    }
  }

  function handleKey(e: KeyboardEvent) {
    if (e.defaultPrevented || editing || editingLine) return
    const t = e.target as HTMLElement | null
    // Only when the map has focus (not, say, a link in the sidebar).
    if (t && t !== document.body && !wrapper.current?.contains(t)) return
    if (t?.closest('input, textarea, select, [contenteditable="true"], [role="menu"]')) return
    if (document.querySelector('[role="dialog"], [role="menu"]')) return
    const d = fresh()
    const ids = [...selected].filter(
      (id) => d.mapNodes[id] && d.mapNodes[id]!.deletedAt === undefined,
    )
    const one = ids.length === 1 ? d.mapNodes[ids[0]!]! : null
    const mod = e.metaKey || e.ctrlKey
    const handled = () => {
      e.preventDefault()
      e.stopPropagation()
    }

    if (e.key === 'Escape' && (ids.length || selectedLine)) {
      handled()
      return select(null)
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !mod) {
      if (selectedLine) {
        handled()
        return removeLine(selectedLine)
      }
      if (ids.length) {
        handled()
        return removeCards(ids)
      }
      return
    }
    if (!one) {
      if (
        ['Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) &&
        !mod
      ) {
        const first = live.find((n) => !n.parentId) ?? live[0]
        if (first) {
          handled()
          select(first.id)
        } else if (!branches && e.key === 'Enter') {
          handled()
          newAt(viewCentre())
        }
      }
      return
    }
    if (e.key === 'Tab' && !mod) {
      handled()
      return newChild(one)
    }
    if (e.key === 'Enter' && mod) {
      if (one.entityId) {
        handled()
        actions.openEntry(one.entityId)
      }
      return
    }
    if (e.key === 'Enter') {
      handled()
      return branches ? newSibling(one) : actions.startEdit(one.id)
    }
    if (e.key === 'F2' || e.key === ' ') {
      handled()
      return actions.startEdit(one.id)
    }
    const arrow = e.key.startsWith('Arrow') ? (e.key.slice(5).toLowerCase() as Dir) : null
    if (arrow && mod && branches && (arrow === 'up' || arrow === 'down')) {
      handled()
      if (parents.has(one.id) && !!one.collapsed !== (arrow === 'up')) toggleCollapse(one.id)
      return
    }
    if (arrow && e.altKey && e.shiftKey && branches && (arrow === 'up' || arrow === 'down')) {
      handled()
      return reorder(one, arrow)
    }
    if (arrow && !mod && !e.altKey) {
      handled()
      const next = neighbour(one.id, arrow)
      if (next) select(next)
      return
    }
    // Type to replace a card's words (entries are renamed with F2 or a double-click).
    if (e.key.length === 1 && !mod && !e.altKey && !one.entityId) {
      handled()
      select(one.id)
      setEditing({ id: one.id, seed: e.key })
    }
  }

  const keyRef = useRef(handleKey)
  useLayoutEffect(() => {
    keyRef.current = handleKey
  })
  useEffect(() => {
    // Capture phase: the map's keys win over the app-wide ones (e.g. "?" types into a card).
    const onKey = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', onKey, true)
    wrapper.current?.focus({ preventScroll: true })
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  /* ---------- Adding entries ---------- */

  const onMap = useMemo(
    () => new Set(live.map((n) => n.entityId).filter((x): x is ID => !!x)),
    [live],
  )

  function addEntry(entityId: ID) {
    if (alreadyOnMap(entityId)) return
    const d = fresh()
    const sel = [...selected].map((id) => d.mapNodes[id]).find((n) => n && !n.deletedAt)
    const parent = branches ? (sel ?? live.find((n) => !n.parentId)) : undefined
    const at = viewCentre()
    const r = perform('Add entry to map', (ctx, doc0) =>
      addNode(
        doc0!,
        {
          mapId: map.id,
          entityId,
          parentId: parent?.id ?? null,
          x: Math.round(at.x),
          y: Math.round(at.y),
        },
        ctx,
      ),
    )
    if (r) select(r.node.id)
  }

  /* ---------- A story's plot board (D54) ---------- */

  /** Every unit of the plan (acts, chapters, beats…), for "Make it a scene → Into …". */
  const storyParts = useMemo(() => {
    if (!storyPlan) return []
    const out: Array<{ id: ID; label: string }> = []
    const walk = (nodes: typeof storyPlan.outline.nodes) =>
      nodes.forEach((n) => {
        if (isLeafKind(n.kind)) return
        out.push({
          id: n.id,
          label: `${unitLabel(storyPlan, n.kind ?? 'act')}: ${plainText(n.text) || 'Untitled'}`,
        })
        walk(n.children)
      })
    walk(storyPlan.outline.nodes)
    return out
  }, [storyPlan])

  const offBoard = useMemo(() => (story ? planPartsOffBoard(doc, map) : []), [doc, map, story])

  function makeScene(cardId: ID, parentId: ID | null) {
    const r = perform('Make it a scene', (ctx, d) => cardToScene(d!, cardId, parentId, ctx))
    if (!r) return
    const plan = story ? currentPlan(fresh(), story.id) : undefined
    const n = plan
      ? scenesInOrder(plan.outline).find((x) => x.scene.id === r.sceneId)?.number
      : null
    toast(n ? `Added to the outline as scene ${n}` : 'Added to the outline')
  }

  function keepForLater(cardId: ID) {
    const r = perform('Keep for later', (ctx, d) => cardToUnplaced(d!, cardId, ctx))
    if (r) toast('Kept on the story’s Not placed yet list')
  }

  function addFromPlan(planNodeId: ID) {
    const c = viewCentre()
    const r = perform('Add to the board', (ctx, d) =>
      addPlanCard(d!, map.id, planNodeId, { x: c.x, y: c.y }, ctx),
    )
    if (r) select(r.node.id)
  }

  /* ---------- The selected card's toolbar ---------- */

  const solo =
    selected.size === 1 && !editing && drag.size === 0
      ? fresh().mapNodes[[...selected][0]!]
      : undefined
  const types = entityTypesInOrder(doc)

  const empty = live.length === 0 && !ghost

  return (
    <MapActionsContext.Provider value={actions}>
      <MentionProvider doc={doc}>
        <div
          ref={wrapper}
          className={styles.canvas}
          data-connecting={connecting || undefined}
          tabIndex={-1}
          onMouseDown={(e) => {
            const target = e.target as HTMLElement
            if (!target.closest('input, textarea, button, [role="menu"]')) {
              wrapper.current?.focus({ preventScroll: true })
            }
          }}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement
            if (!target.classList.contains('react-flow__pane')) return
            newAt(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
          }}
        >
          <ReactFlow<CardNodeType, BranchEdgeType | LineEdgeType>
            nodes={rfNodes}
            edges={rfEdges as Edge[] as Array<BranchEdgeType | LineEdgeType>}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onConnect={onConnect}
            onConnectStart={() => setConnecting(true)}
            onConnectEnd={onConnectEnd}
            onPaneClick={() => select(null)}
            connectionRadius={36}
            fitView
            fitViewOptions={{ padding: 0.3, maxZoom: 1, minZoom: READABLE }}
            minZoom={0.2}
            maxZoom={2}
            panOnScroll
            zoomOnScroll={false}
            zoomOnPinch
            zoomOnDoubleClick={false}
            deleteKeyCode={null}
            panActivationKeyCode={null}
            disableKeyboardA11y
            nodeDragThreshold={4}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.25}
              className={styles.dots}
            />

            {/* One strip across the top: the map's tools on the right, the selected
                card's toolbar beside them — wrapping under, never on top (§8). */}
            <Panel position="top-left" className={styles.topStrip}>
              <div className={styles.panel}>
                {storyPlan && (
                  <Menu
                    align="end"
                    trigger={
                      <Button size="sm" variant="secondary" disabled={offBoard.length === 0}>
                        <ListPlus size={14} /> From the plan
                      </Button>
                    }
                    items={offBoard.map((p) => ({
                      label: `${'– '.repeat(p.depth)}${p.label}`,
                      onSelect: () => addFromPlan(p.id),
                    }))}
                  />
                )}
                <EntityPicker
                  doc={doc}
                  exclude={onMap}
                  onPick={addEntry}
                  label="Add an entry to this map"
                  trigger={
                    <Button size="sm" variant="secondary">
                      <UserPlus size={14} /> Add entry
                    </Button>
                  }
                />
                {!branches && (
                  <Button size="sm" variant="secondary" onClick={() => newAt(viewCentre())}>
                    <Plus size={14} /> Card
                  </Button>
                )}
                <span className={styles.zoom}>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label="Zoom out"
                    onClick={() => flow.zoomOut()}
                  >
                    <Minus size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label="Zoom in"
                    onClick={() => flow.zoomIn()}
                  >
                    <Plus size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label="Fit to screen"
                    title="Fit to screen"
                    onClick={() => flow.fitView({ padding: 0.3, maxZoom: 1, duration: 200 })}
                  >
                    <Maximize size={14} />
                  </Button>
                </span>
              </div>
              {solo && (
                <div className={`${styles.toolbar} nodrag nopan`} role="toolbar" aria-label="Card">
                  <span className={styles.toolbarName} title={cardLabel(doc, solo)}>
                    {cardLabel(doc, solo) || 'Untitled'}
                  </span>
                  <span className={styles.toolbarRule} aria-hidden="true" />
                  <div className={styles.swatches}>
                    {CAT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={styles.swatch}
                        style={{ '--swatch': `var(--color-cat-${c})` } as CSSProperties}
                        data-on={solo.color === c || undefined}
                        aria-label={`Colour: ${c}`}
                        aria-pressed={solo.color === c}
                        onClick={() =>
                          perform('Colour card', (ctx, d) =>
                            updateNode(d!, solo.id, { color: solo.color === c ? null : c }, ctx),
                          )
                        }
                      />
                    ))}
                  </div>
                  <span className={styles.toolbarRule} aria-hidden="true" />
                  {solo.entityId ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => actions.openEntry(solo.entityId!)}
                    >
                      <ArrowUpRight size={14} /> Open
                    </Button>
                  ) : solo.planNodeId ? (
                    planCardInfo(doc, solo) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => actions.openPlanPart(solo.planNodeId!)}
                      >
                        <ArrowUpRight size={14} /> Open
                      </Button>
                    )
                  ) : (
                    <Menu
                      trigger={
                        <Button size="sm" variant="ghost" disabled={!plainText(solo.text).trim()}>
                          <Sparkles size={14} /> Make it an entry
                        </Button>
                      }
                      items={types.map((t) => ({
                        label: t.name,
                        onSelect: () => {
                          perform(`New ${t.name.toLowerCase()}`, (ctx, d) =>
                            nodeToEntry(d!, solo.id, t.id, ctx),
                          )
                          toast(`Added “${plainText(solo.text).split('\n')[0]}” to ${t.pluralName}`)
                        },
                      }))}
                    />
                  )}
                  {storyPlan && !solo.entityId && !solo.planNodeId && (
                    <Menu
                      trigger={
                        <Button size="sm" variant="ghost" disabled={!plainText(solo.text).trim()}>
                          <Clapperboard size={14} /> Make it a scene
                        </Button>
                      }
                      items={[
                        ...storyParts.map((p) => ({
                          label: `Into ${p.label}`,
                          onSelect: () => makeScene(solo.id, p.id),
                        })),
                        {
                          label: 'At the end of the story',
                          onSelect: () => makeScene(solo.id, null),
                        },
                        {
                          // Not sure where yet (D66): it waits on the story's list.
                          label: 'Not sure where yet — keep it for later',
                          onSelect: () => keepForLater(solo.id),
                        },
                      ]}
                    />
                  )}
                  {solo.id !== mainCentre && (
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      aria-label="Remove card"
                      title="Remove card"
                      onClick={() => removeCards([solo.id])}
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                </div>
              )}
            </Panel>

            <Panel position="bottom-left" className={styles.hints}>
              {branches ? (
                <>
                  <kbd>Tab</kbd> branch <kbd>Enter</kbd> next idea <kbd>type</kbd> to rename{' '}
                  <kbd>@</kbd> entry <kbd>arrows</kbd> move · drag a card’s dot to connect
                </>
              ) : (
                <>
                  double-click to add <kbd>Tab</kbd> connected card <kbd>@</kbd> entry · drag a
                  card’s dot onto another to connect
                </>
              )}
            </Panel>

            {empty && (
              <Panel position="top-center" className={styles.empty}>
                <p>
                  {branches
                    ? 'Nothing here yet. Double-click anywhere to add an idea.'
                    : 'An empty whiteboard. Double-click anywhere to add a card.'}
                </p>
                <Button size="sm" variant="primary" onClick={() => newAt(viewCentre())}>
                  <Plus size={14} /> Add a card
                </Button>
              </Panel>
            )}
          </ReactFlow>
        </div>
      </MentionProvider>
    </MapActionsContext.Provider>
  )
}
