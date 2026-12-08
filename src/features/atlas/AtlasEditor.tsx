/**
 * The drawn-map editor (D61): a large canvas with a library of icons on the
 * left and the selection's properties on the right.
 *
 * - Pan: drag with the hand tool, hold Space and drag, or scroll. Zoom: pinch,
 *   ⌘/Ctrl + scroll, or the − / + buttons. "Fit" shows everything.
 * - Add: drag an icon from the library onto the map, or click it to drop it in
 *   the middle of the view.
 * - Select: click; Shift-click to add; drag on empty ground to box-select.
 *   Move by dragging; resize and turn with the handles; arrows nudge.
 * - ⌘/Ctrl+D duplicates, Delete removes, ⌘/Ctrl+A selects all, Esc clears.
 *   Undo and redo are the app's own. Everything saves as you go.
 */
import {
  Map as MapIcon,
  Hand,
  Maximize,
  PanelLeft,
  PanelRight,
  Minus,
  MousePointer2,
  Pentagon,
  Plus,
  Search,
  Spline,
  Tag,
  Type,
} from 'lucide-react'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  addItems,
  boundsOf,
  drawOrder,
  duplicateItems,
  ensureZonesLayer,
  followEnds,
  freeSpot,
  itemBounds,
  itemName,
  readingOrder,
  itemsOf,
  linkedMapOf,
  layerNameForType,
  pathD,
  groupItems,
  removeItems,
  simplify,
  ungroupItems,
  textWidth,
  updateAtlas,
  updateItems,
  withBox,
  withGroups,
  ZONE_PRESETS,
} from '../../core/atlas'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import type { ID, MapItem, MindMap } from '../../core/model/types'
import { useNavigate } from 'react-router'
import { EntityIcon } from '../../ui/icons'
import { StoredImage } from '../../ui/ImageSlot'
import { Segmented } from '../../ui/Segmented'
import { EntryShape } from './EntryShape'
import { Layers } from './Layers'
import { NAME_MIN_PX, nameStyle, planLabels, type LabelSpot } from './labels'
import { useActions, useWorkspace } from '../../state/react'
import { ASSETS, AssetGlyph, AssetIcon, assetOf, CATEGORIES, type Asset } from './assets'
import { leadWith, libraryOrder, LOOKS, type LibrarySection } from './looks'
import { AtlasProperties } from './AtlasProperties'
import { kindNameOf } from './kinds'
import {
  AREA_PRESETS,
  AreaPatterns,
  dashFor,
  LINE_PRESETS,
  PresetIcon,
  presetOf,
  StrokeShape,
  type StrokePreset,
} from './strokes'
import { plural } from '../../ui/format'
import { useNarrow } from '../../ui/useNarrow'
import styles from './Atlas.module.css'

type Cam = { x: number; y: number; k: number }
type Tool = 'select' | 'pan' | 'draw'
type Pt = [number, number]
type Draft = { points: Pt[]; ends: [ID | null, ID | null] }

/** Where a new object of each kind goes, by default (layers are renamable). */
const LAYER_FOR: Record<string, string> = {
  buildings: 'Buildings',
  terrain: 'Geography',
  infrastructure: 'Roads & paths',
  markers: 'Places',
  interior: 'Buildings',
  text: 'Notes',
}

const MIN_K = 0.1
const MAX_K = 6

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; cam: Cam }
  | { kind: 'move'; start: [number, number]; ids: ID[]; moved: boolean }
  | { kind: 'marquee'; start: [number, number]; add: boolean }
  | { kind: 'resize'; id: ID; start: [number, number] }
  | { kind: 'rotate'; id: ID; start: [number, number] }
  /** Drawing: press and drag adds points freehand. */
  | { kind: 'sketch' }
  /** Dragging one point of a line or area (or a new one, between two). */
  | { kind: 'vertex'; id: ID; index: number; insert: boolean; moved: boolean }

/**
 * A line joined to objects is drawn up to their edge, not through them (its
 * points stay on their centres, so it still follows them).
 */
function trimEnds(m: MapItem, byId: ReadonlyMap<ID, MapItem>): MapItem {
  const pts = m.points
  if (!pts || pts.length < 2 || !m.ends) return m
  const out = pts.map((p) => [...p] as Pt)
  const pull = (i: number, toward: number, id: ID | null) => {
    const o = id ? byId.get(id) : undefined
    if (!o || o.kind === 'path' || o.kind === 'area') return
    const [x, y] = out[i]!
    const [tx, ty] = out[toward]!
    const len = Math.hypot(tx - x, ty - y)
    const r = Math.min(o.w, o.h) * 0.45
    if (len <= r * 1.2) return
    out[i] = [x + ((tx - x) / len) * r, y + ((ty - y) / len) * r]
  }
  pull(0, 1, m.ends[0])
  pull(out.length - 1, out.length - 2, m.ends[1])
  return { ...m, points: out }
}

/** The point halfway along segment i (on the curve, when it's smooth). */
function midOf(points: readonly Pt[], i: number, smooth: boolean, closed: boolean): Pt {
  const n = points.length
  const P = (j: number) =>
    closed ? points[((j % n) + n) % n]! : points[Math.max(0, Math.min(n - 1, j))]!
  const p1 = P(i)
  const p2 = P(i + 1)
  if (!smooth || n < 3) return [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]
  const p0 = P(i - 1)
  const p3 = P(i + 2)
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
  return [
    (p1[0] + 3 * c1[0]! + 3 * c2[0]! + p2[0]) / 8,
    (p1[1] + 3 * c1[1]! + 3 * c2[1]! + p2[1]) / 8,
  ]
}

export function AtlasEditor({ map }: { map: MindMap }) {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const atlas = map.atlas!
  const look = LOOKS[atlas.look] ?? LOOKS.illustrated
  const wrap = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [cam, setCam] = useState<Cam>({ x: 400, y: 300, k: 1 })
  const [tool, setTool] = useState<Tool>('select')
  const [space, setSpace] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<ID>>(new Set())
  const [gesture, setGesture] = useState<Gesture | null>(null)
  /** Live preview while dragging: how far, or the new size / turn of one object. */
  const [preview, setPreview] = useState<{
    dx?: number
    dy?: number
    scale?: number
    rotation?: number
    box?: [number, number, number, number]
    points?: Pt[]
    ends?: [ID | null, ID | null]
  }>({})
  /** What the draw tool draws, remembered for lines and areas separately. */
  const [presets, setPresets] = useState<{ path: StrokePreset; area: StrokePreset }>({
    path: LINE_PRESETS[0]!,
    area: AREA_PRESETS[0]!,
  })
  const [drawKind, setDrawKind] = useState<'path' | 'area'>('path')
  const preset = presets[drawKind]
  const [draft, setDraft] = useState<Draft | null>(null)
  const [hover, setHover] = useState<Pt | null>(null)
  /** A press-and-drag stroke in progress (a ref, so fast moves never drop points). */
  const sketch = useRef<{ sx: number; sy: number; added: number; draft: Draft } | null>(null)
  const [query, setQuery] = useState('')
  const [libTab, setLibTab] = useState<'objects' | 'entries' | 'layers'>('objects')
  const navigate = useNavigate()
  const openEntry = (id: ID) => navigate(`/space/${doc.space.id}/entry/${id}`)
  const openMap = (id: ID) => navigate(`/space/${doc.space.id}/map/${id}`)

  const all = useMemo(() => itemsOf(doc, map.id), [doc, map.id])
  const layers = atlas.layers
  const hiddenLayers = useMemo(
    () => new Set(layers.filter((l) => l.hidden).map((l) => l.id)),
    [layers],
  )
  const lockedLayers = useMemo(
    () => new Set(layers.filter((l) => l.locked).map((l) => l.id)),
    [layers],
  )
  const items = useMemo(
    () =>
      drawOrder(
        all.filter((m) => !hiddenLayers.has(m.layerId)),
        layers.map((l) => l.id),
      ),
    [all, hiddenLayers, layers],
  )
  const editable = useCallback((m: MapItem) => !lockedLayers.has(m.layerId), [lockedLayers])
  const byId = useMemo(() => new Map(all.map((m) => [m.id, m])), [all])
  // Forget selected objects that were deleted, undone away, or hidden with their layer.
  const sel = useMemo(
    () =>
      new Set(
        [...selected].filter((id) => byId.has(id) && !hiddenLayers.has(byId.get(id)!.layerId)),
      ),
    [selected, byId, hiddenLayers],
  )

  /*
   * Small windows (M5, D92): the library and the details panel fold away so the map has room.
   * The library starts open; details open when you pick something, and either can be shown or
   * hidden from the map's toolbar. Narrower still, one side panel at a time. Wider again, both
   * come back.
   */
  const small = useNarrow('(max-width: 64rem)')
  const tiny = useNarrow('(max-width: 52rem)')
  const [libOpen, setLibOpenRaw] = useState(true)
  const [propsOpen, setPropsOpenRaw] = useState(false)
  const setLibOpen = (open: boolean) => {
    setLibOpenRaw(open)
    if (open && tiny) setPropsOpenRaw(false)
  }
  const setPropsOpen = (open: boolean) => {
    setPropsOpenRaw(open)
    if (open && tiny) setLibOpenRaw(false)
  }
  const [seen, setSeen] = useState({ small, picked: selected })
  if (seen.small !== small || seen.picked !== selected) {
    setSeen({ small, picked: selected })
    if (seen.small !== small) {
      setLibOpenRaw(true)
      setPropsOpenRaw(false)
    }
    // Picking something shows its details (but on a very small window, not while the library
    // is out for adding things).
    if (seen.picked !== selected && selected.size > 0 && !(tiny && libOpen)) setPropsOpenRaw(true)
  }

  /* ---------- Keyboard and screen readers (M4, D92) ---------- */

  const root = useRef<HTMLDivElement>(null)
  /** The objects the keyboard steps through, in reading order. */
  const stepOrder = useMemo(() => readingOrder(items.filter(editable)), [items, editable])
  /** What a screen reader hears about the picked object. */
  const picked = sel.size === 1 ? byId.get([...sel][0]!) : undefined
  const pickedAt = picked ? stepOrder.findIndex((m) => m.id === picked.id) : -1
  const pickedWords = picked
    ? [itemName(doc, picked), picked.kind === 'entry' ? 'entry' : kindNameOf(picked)].filter(
        Boolean,
      )
    : []
  const announce = picked
    ? `${pickedWords.join(', ')}${pickedAt >= 0 ? ` — ${pickedAt + 1} of ${stepOrder.length}` : ''}`
    : sel.size > 1
      ? `${sel.size} objects picked`
      : ''

  /* ---------- Camera ---------- */

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const fit = useCallback(
    (list: readonly MapItem[] = items) => {
      const b = boundsOf(list)
      const { w, h } = { w: wrap.current?.clientWidth ?? 800, h: wrap.current?.clientHeight ?? 600 }
      if (!b) return setCam({ x: w / 2, y: h / 2, k: 1 })
      const pad = 80
      const k = Math.max(
        MIN_K,
        Math.min(
          2,
          (w - pad * 2) / Math.max(1, b.x2 - b.x1),
          (h - pad * 2) / Math.max(1, b.y2 - b.y1),
        ),
      )
      setCam({ k, x: w / 2 - ((b.x1 + b.x2) / 2) * k, y: h / 2 - ((b.y1 + b.y2) / 2) * k })
    },
    [items],
  )

  // Show everything when the map first opens.
  const fittedFor = useRef<ID | null>(null)
  useLayoutEffect(() => {
    if (fittedFor.current === map.id || size.w < 50) return
    fittedFor.current = map.id
    fit()
  }, [map.id, size.w, fit])

  const toWorld = useCallback(
    (clientX: number, clientY: number): [number, number] => {
      const r = svg.current!.getBoundingClientRect()
      return [(clientX - r.left - cam.x) / cam.k, (clientY - r.top - cam.y) / cam.k]
    },
    [cam],
  )

  const zoomAt = (factor: number, sx = size.w / 2, sy = size.h / 2) =>
    setCam((c) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, c.k * factor))
      return { k, x: sx - ((sx - c.x) / c.k) * k, y: sy - ((sy - c.y) / c.k) * k }
    })

  // Scroll pans; pinch or ⌘/Ctrl + scroll zooms (non-passive so the page doesn't scroll).
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey)
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top)
      else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---------- Adding ---------- */

  const layerFor = (category: string) =>
    layers.find((l) => l.name === LAYER_FOR[category])?.id ?? layers[0]!.id

  /** The part of the map in view (less a margin), where new things are put. */
  const inView = () => {
    const m = 24
    return {
      x1: (m - cam.x) / cam.k,
      y1: (m + 56 - cam.y) / cam.k,
      x2: (size.w - m - cam.x) / cam.k,
      y2: (size.h - m - 40 - cam.y) / cam.k,
    }
  }

  /** Bring an object into view, if it isn't. */
  const reveal = (m: MapItem) => {
    const v = inView()
    const inside =
      m.x - m.w / 2 >= v.x1 &&
      m.x + m.w / 2 <= v.x2 &&
      m.y - m.h / 2 >= v.y1 &&
      m.y + m.h / 2 <= v.y2
    if (!inside) setCam((c) => ({ ...c, x: size.w / 2 - m.x * c.k, y: size.h / 2 - m.y * c.k }))
  }

  const layerNamed = (name: string) => layers.find((l) => l.name === name)?.id ?? layers[0]!.id

  function startDrawing(p: StrokePreset) {
    setPresets((s) => ({ ...s, [p.kind]: p }))
    setDrawKind(p.kind)
    setTool('draw')
    setDraft(null)
    setSelected(new Set())
    wrap.current?.focus({ preventScroll: true })
  }

  /**
   * Where a point lands: on an object's centre (so a road joins the town) or a
   * line's end, when close enough. Alt/Option places it exactly.
   */
  function snap(p: Pt, exact: boolean, exclude?: ID): { p: Pt; id: ID | null } {
    if (exact) return { p, id: null }
    const r = 14 / cam.k
    let best: { p: Pt; id: ID | null; d: number } | null = null
    for (const m of items) {
      if (m.id === exclude) continue
      if (m.kind === 'icon' || m.kind === 'entry') {
        const d = Math.hypot(p[0] - m.x, p[1] - m.y)
        if (d < Math.max(m.w / 2, r) && (!best || d < best.d)) best = { p: [m.x, m.y], id: m.id, d }
      } else if (m.kind === 'path' && m.points && m.points.length > 1) {
        for (const q of [m.points[0]!, m.points[m.points.length - 1]!]) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1])
          if (d < r && (!best || d < best.d)) best = { p: [q[0], q[1]], id: null, d }
        }
      }
    }
    return best ?? { p, id: null }
  }

  function finishDraft(d: Draft | null = draft, freehand = false) {
    setDraft(null)
    setHover(null)
    if (!d) return
    const area = preset.kind === 'area'
    const pts = freehand ? simplify(d.points, 1.5 / cam.k) : d.points
    if (pts.length < (area ? 3 : 2)) return
    const r = perform(`Draw ${preset.label.toLowerCase()}`, (ctx, doc2) => {
      // Districts and zones go on the zones layer, on top (made if this map has none yet).
      const zones = ZONE_PRESETS.has(preset.key) ? ensureZonesLayer(doc2!, map.id, ctx) : null
      const made = addItems(
        doc2!,
        map.id,
        [
          {
            kind: preset.kind,
            asset: preset.key,
            layerId: zones?.layerId ?? layerNamed(preset.layer),
            ...withBox(pts),
            rotation: 0,
            color: preset.color,
            ...(preset.fill ? { fill: preset.fill } : {}),
            strokeWidth: preset.width,
            lineStyle: preset.style,
            smooth: freehand || preset.smooth,
            label: '',
            ...(!area && (d.ends[0] || d.ends[1]) ? { ends: d.ends } : {}),
          },
        ],
        ctx,
      )
      return { items: made.items, patches: [...(zones?.patches ?? []), ...made.patches] }
    })
    setTool('select')
    if (r) setSelected(new Set([r.items[0]!.id]))
  }

  function addAsset(asset: Asset, at?: [number, number]) {
    const [x, y] =
      at ??
      freeSpot(
        items,
        (size.w / 2 - cam.x) / cam.k,
        (size.h / 2 - cam.y) / cam.k,
        asset.size,
        asset.size,
        inView(),
        true,
      )
    const r = perform(`Add ${asset.label.toLowerCase()}`, (ctx, d) =>
      addItems(
        d!,
        map.id,
        [
          {
            kind: 'icon',
            asset: asset.key,
            layerId: layerFor(asset.category),
            x,
            y,
            w: asset.size,
            h: asset.size,
            rotation: 0,
            color: asset.color,
            label: '',
          },
        ],
        ctx,
      ),
    )
    if (r) setSelected(new Set([r.items[0]!.id]))
    wrap.current?.focus({ preventScroll: true })
  }

  function addText(at?: [number, number]) {
    const [x, y] =
      at ??
      freeSpot(items, (size.w / 2 - cam.x) / cam.k, (size.h / 2 - cam.y) / cam.k, 160, 28, inView())
    const r = perform('Add label', (ctx, d) =>
      addItems(
        d!,
        map.id,
        [
          {
            kind: 'text',
            layerId: layerFor('text'),
            x,
            y,
            w: textWidth('New label', 28),
            h: 28,
            rotation: 0,
            color: look.ink,
            label: 'New label',
          },
        ],
        ctx,
      ),
    )
    if (r) setSelected(new Set([r.items[0]!.id]))
  }

  /** Put an entry on the map by reference: it shows its own name and portrait. */
  function addEntry(entityId: ID, at?: [number, number]) {
    const e = doc.entities[entityId]
    if (!e) return
    const box = size
    const size2 = 44
    const [x, y] =
      at ??
      freeSpot(
        items,
        (box.w / 2 - cam.x) / cam.k,
        (box.h / 2 - cam.y) / cam.k,
        size2,
        size2,
        inView(),
        true,
      )
    const r = perform(`Place ${e.title || 'entry'}`, (ctx, d) =>
      addItems(
        d!,
        map.id,
        [
          {
            kind: 'entry',
            entityId,
            layerId: layerNamed(layerNameForType(doc.entityTypes[e.typeId])),
            x,
            y,
            w: size2,
            h: size2,
            rotation: 0,
            label: '',
          },
        ],
        ctx,
      ),
    )
    if (r) setSelected(new Set([r.items[0]!.id]))
    wrap.current?.focus({ preventScroll: true })
  }

  /* ---------- Pointer gestures ---------- */

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.button !== 1) return
    wrap.current?.focus({ preventScroll: true })
    const target = e.target as Element
    // The little map badge: go into the map this object opens.
    const into = target.closest('[data-open-map]')?.getAttribute('data-open-map')
    if (into && e.button === 0 && tool !== 'draw') {
      e.preventDefault()
      return openMap(into)
    }
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle')
    const id = target.closest('[data-item]')?.getAttribute('data-item') ?? null
    const p = toWorld(e.clientX, e.clientY)
    e.currentTarget.setPointerCapture(e.pointerId)

    if (tool === 'pan' || space || e.button === 1) {
      setGesture({ kind: 'pan', sx: e.clientX, sy: e.clientY, cam })
      return
    }
    if (tool === 'draw') {
      const s = snap(p, e.altKey)
      let next: Draft = draft ?? { points: [s.p], ends: [s.id, null] }
      if (draft) {
        const first = draft.points[0]!
        const last = draft.points[draft.points.length - 1]!
        // An area closes when you click its first point again.
        if (
          preset.kind === 'area' &&
          draft.points.length >= 3 &&
          Math.hypot(first[0] - p[0], first[1] - p[1]) * cam.k < 10
        ) {
          finishDraft(draft)
          return
        }
        if (Math.hypot(last[0] - s.p[0], last[1] - s.p[1]) * cam.k > 4)
          next = { points: [...draft.points, s.p], ends: [draft.ends[0], s.id] }
      }
      setDraft(next)
      sketch.current = { sx: e.clientX, sy: e.clientY, added: 0, draft: next }
      setGesture({ kind: 'sketch' })
      return
    }
    if ((handle === 'vertex' || handle === 'insert') && sel.size === 1) {
      const index = Number(target.closest('[data-handle]')!.getAttribute('data-index'))
      setGesture({
        kind: 'vertex',
        id: [...sel][0]!,
        index,
        insert: handle === 'insert',
        moved: false,
      })
      return
    }
    if (handle && sel.size === 1) {
      const only = [...sel][0]!
      setGesture({ kind: handle === 'rotate' ? 'rotate' : 'resize', id: only, start: p })
      return
    }
    if (id) {
      const item = byId.get(id)!
      let next: Set<ID>
      if (e.shiftKey) {
        next = new Set(sel)
        if (next.has(id)) next.delete(id)
        else next.add(id)
      } else next = sel.has(id) ? new Set(sel) : new Set([id])
      // Alt/Option-click picks one object out of its group.
      if (!e.altKey) next = withGroups(all, next)
      setSelected(next)
      if (!editable(item)) return
      setGesture({
        kind: 'move',
        start: p,
        ids: [...next].filter((x) => editable(byId.get(x)!)),
        moved: false,
      })
      return
    }
    if (!e.shiftKey) setSelected(new Set())
    setGesture({ kind: 'marquee', start: p, add: e.shiftKey })
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (tool === 'draw' && (!gesture || gesture.kind === 'sketch')) {
      const p = toWorld(e.clientX, e.clientY)
      setHover(snap(p, e.altKey).p)
      const k = sketch.current
      if (gesture?.kind === 'sketch' && k) {
        if (Math.hypot(e.clientX - k.sx, e.clientY - k.sy) < 6) return
        k.draft = { points: [...k.draft.points, p], ends: [k.draft.ends[0], null] }
        k.sx = e.clientX
        k.sy = e.clientY
        k.added++
        setDraft(k.draft)
      }
      return
    }
    if (!gesture) return
    if (gesture.kind === 'pan') {
      setCam({
        ...gesture.cam,
        x: gesture.cam.x + e.clientX - gesture.sx,
        y: gesture.cam.y + e.clientY - gesture.sy,
      })
      return
    }
    const p = toWorld(e.clientX, e.clientY)
    if (gesture.kind === 'sketch') return
    if (gesture.kind === 'vertex') {
      const m = byId.get(gesture.id)!
      const base = m.points ?? []
      const isEnd =
        m.kind === 'path' &&
        !gesture.insert &&
        (gesture.index === 0 || gesture.index === base.length - 1)
      const s = isEnd ? snap(p, e.altKey, m.id) : { p, id: null }
      const pts: Pt[] = gesture.insert
        ? [...base.slice(0, gesture.index + 1), s.p, ...base.slice(gesture.index + 1)]
        : base.map((q, i) => (i === gesture.index ? s.p : q))
      if (!gesture.moved) setGesture({ ...gesture, moved: true })
      const ends: [ID | null, ID | null] = [...(m.ends ?? [null, null])] as [ID | null, ID | null]
      if (isEnd) ends[gesture.index === 0 ? 0 : 1] = s.id
      setPreview({ points: pts, ends })
      return
    }
    if (gesture.kind === 'move') {
      let dx = p[0] - gesture.start[0]
      let dy = p[1] - gesture.start[1]
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0)
      if (!gesture.moved && Math.hypot(dx, dy) * cam.k < 3) return
      setGesture({ ...gesture, moved: true })
      setPreview({ dx, dy })
    } else if (gesture.kind === 'marquee') {
      setPreview({ box: [gesture.start[0], gesture.start[1], p[0], p[1]] })
    } else {
      const m = byId.get(gesture.id)!
      if (gesture.kind === 'resize') {
        const d0 = Math.hypot(gesture.start[0] - m.x, gesture.start[1] - m.y)
        const d1 = Math.hypot(p[0] - m.x, p[1] - m.y)
        setPreview({ scale: Math.max(0.1, d1 / Math.max(1, d0)) })
      } else {
        const a0 = Math.atan2(gesture.start[1] - m.y, gesture.start[0] - m.x)
        const a1 = Math.atan2(p[1] - m.y, p[0] - m.x)
        let r = m.rotation + ((a1 - a0) * 180) / Math.PI
        if (e.shiftKey) r = Math.round(r / 15) * 15
        setPreview({ rotation: ((r % 360) + 360) % 360 })
      }
    }
  }

  function onPointerUp() {
    const g = gesture
    setGesture(null)
    const pv = preview
    setPreview({})
    if (!g) return
    if (g.kind === 'sketch') {
      // A press-and-drag stroke is a whole freehand line: it's done when you let go.
      const k = sketch.current
      sketch.current = null
      if (k && k.added >= 3) {
        const pts = [...k.draft.points]
        const s = snap(pts[pts.length - 1]!, false)
        pts[pts.length - 1] = s.p
        finishDraft({ points: pts, ends: [k.draft.ends[0], s.id] }, true)
      }
      return
    }
    if (g.kind === 'vertex') {
      if (g.moved && pv.points) {
        const m = byId.get(g.id)!
        perform('Edit shape', (ctx, d) =>
          updateItems(
            d!,
            new Map([
              [g.id, { ...withBox(pv.points!), ...(m.kind === 'path' ? { ends: pv.ends } : {}) }],
            ]),
            ctx,
          ),
        )
      }
      return
    }
    if (g.kind === 'move' && g.moved && (pv.dx || pv.dy)) {
      perform(g.ids.length > 1 ? 'Move objects' : 'Move', (ctx, d) =>
        updateItems(d!, moveChanges(g.ids, pv.dx ?? 0, pv.dy ?? 0), ctx),
      )
    } else if (g.kind === 'marquee' && pv.box) {
      const [ax, ay, bx, by] = pv.box
      const x1 = Math.min(ax, bx)
      const x2 = Math.max(ax, bx)
      const y1 = Math.min(ay, by)
      const y2 = Math.max(ay, by)
      const hit = items
        .filter((m) => editable(m))
        .filter((m) => {
          const b = itemBounds(m)
          return b.x1 < x2 && b.x2 > x1 && b.y1 < y2 && b.y2 > y1
        })
        .map((m) => m.id)
      setSelected(withGroups(all, new Set([...(g.add ? sel : []), ...hit])))
    } else if (g.kind === 'resize' && pv.scale) {
      const m = byId.get(g.id)!
      perform('Resize', (ctx, d) =>
        updateItems(
          d!,
          new Map([[g.id, { w: Math.max(8, m.w * pv.scale!), h: Math.max(8, m.h * pv.scale!) }]]),
          ctx,
        ),
      )
    } else if (g.kind === 'rotate' && pv.rotation !== undefined) {
      perform('Turn', (ctx, d) =>
        updateItems(d!, new Map([[g.id, { rotation: Math.round(pv.rotation!) }]]), ctx),
      )
    }
  }

  /**
   * Moving objects by dx, dy: lines attached to them follow; a line moved on its
   * own lets go of objects that stay behind.
   */
  function moveChanges(ids: readonly ID[], dx: number, dy: number) {
    const moving = new Set(ids)
    const changes = new Map<ID, Partial<MapItem>>()
    for (const id of ids) {
      const m = byId.get(id)!
      changes.set(id, {
        x: m.x + dx,
        y: m.y + dy,
        ...(m.points ? { points: m.points.map(([x, y]) => [x + dx, y + dy]) } : {}),
        ...(m.ends
          ? { ends: m.ends.map((e) => (e && moving.has(e) ? e : null)) as [ID | null, ID | null] }
          : {}),
      })
    }
    const follow = followEnds(all, new Map(ids.map((id) => [id, [dx, dy] as Pt])))
    for (const [id, c] of follow) changes.set(id, c)
    return changes
  }

  /* ---------- Keyboard ---------- */

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable="true"]')) return
    const mod = e.metaKey || e.ctrlKey
    const ids = [...sel].filter((id) => editable(byId.get(id)!))
    if (tool === 'draw') {
      if (e.key === 'Enter') {
        e.preventDefault()
        return finishDraft()
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        if (draft) setDraft(null)
        else setTool('select')
        return
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && draft) {
        e.preventDefault()
        const points = draft.points.slice(0, -1)
        setDraft(points.length ? { ...draft, points } : null)
        return
      }
    }
    // Tab and Enter are the map's only while the map itself has focus, not its toolbar.
    const onMap = e.target === e.currentTarget
    if (e.key === 'Tab' && onMap && !mod && !e.altKey) {
      // Step through the objects as you'd read them (M4, D92); past either end, Tab moves on
      // out of the map as usual.
      const at = sel.size === 1 ? stepOrder.findIndex((m) => sel.has(m.id)) : -1
      const next = e.shiftKey ? (at === -1 ? -1 : at - 1) : at + 1
      if (next < 0 || next >= stepOrder.length) {
        if (sel.size) setSelected(new Set())
        return
      }
      e.preventDefault()
      const m = stepOrder[next]!
      setSelected(new Set([m.id]))
      reveal(m)
      return
    }
    if (e.key === 'Enter' && onMap && sel.size === 1 && !mod) {
      // To the picked object's details: its name first, then linking it, its colour…
      e.preventDefault()
      setPropsOpen(true)
      requestAnimationFrame(() => {
        const panel = root.current?.querySelector(`.${styles.props}`)
        const field =
          panel?.querySelector<HTMLElement>(
            'input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=file]), textarea',
          ) ?? panel?.querySelector<HTMLElement>('button')
        field?.focus()
      })
      return
    }
    if (e.key === ' ' && !space) {
      e.preventDefault()
      setSpace(true)
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ids.length) {
      e.preventDefault()
      perform(ids.length > 1 ? 'Delete objects' : 'Delete', (ctx, d) => removeItems(d!, ids, ctx))
      setSelected(new Set())
    } else if (mod && e.key.toLowerCase() === 'd' && ids.length) {
      e.preventDefault()
      const r = perform('Duplicate', (ctx, d) => duplicateItems(d!, ids, ctx))
      if (r) setSelected(new Set(r.items.map((m) => m.id)))
    } else if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      setSelected(new Set(items.filter(editable).map((m) => m.id)))
    } else if (mod && e.key.toLowerCase() === 'g') {
      e.preventDefault()
      if (e.shiftKey) {
        if (ids.some((id) => byId.get(id)!.groupId))
          perform('Ungroup', (ctx, d) => ungroupItems(d!, ids, ctx))
      } else if (ids.length > 1) perform('Group', (ctx, d) => groupItems(d!, ids, ctx))
    } else if (e.key === 'Escape') {
      setSelected(new Set())
    } else if (e.key.startsWith('Arrow') && ids.length) {
      e.preventDefault()
      const step = e.shiftKey ? 10 : 1
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      perform('Nudge', (ctx, d) => updateItems(d!, moveChanges(ids, dx, dy), ctx), {
        coalesceKey: `nudge:${map.id}`,
      })
    } else if (!mod && e.key.toLowerCase() === 'v') {
      setTool('select')
      setDraft(null)
    } else if (!mod && e.key.toLowerCase() === 'h') setTool('pan')
    else if (!mod && e.key.toLowerCase() === 'l') startDrawing(presets.path)
    else if (!mod && e.key.toLowerCase() === 'a') startDrawing(presets.area)
  }

  /* ---------- Drawing ---------- */

  const labelsOn = atlas.labels !== false
  // Joined lines, drawn to the edge of what they join (kept steady so they don't redraw needlessly).
  // Also: objects linked to an entry and not named themselves show the entry's name.
  const prepare = useCallback(
    (m: MapItem): MapItem => {
      let out = m.ends ? trimEnds(m, byId) : m
      if (m.entityId && !m.label && m.kind !== 'entry') out = { ...out, label: itemName(doc, m) }
      return out
    },
    [byId, doc],
  )
  /** Entries already on this map (the library marks them). */
  const placed = useMemo(
    () => new Set(all.filter((m) => m.kind === 'entry' && m.entityId).map((m) => m.entityId!)),
    [all],
  )
  const prepared = useMemo(() => new Map(items.map((m) => [m.id, prepare(m)])), [items, prepare])
  /**
   * How small names may get at this zoom, in map units. Planned in steps of
   * zoom, not every frame of a zoom gesture (D117).
   */
  const zoomStep = Math.round(Math.log(cam.k) / Math.log(1.25))
  const nameMin = NAME_MIN_PX / 1.25 ** zoomStep
  /** Where each name goes, so names don't pile onto each other (D65). */
  const spots = useMemo(
    () =>
      labelsOn
        ? planLabels(
            items,
            (m) =>
              m.kind === 'entry'
                ? m.label || itemName(doc, { ...m, kind: 'icon' })
                : (prepared.get(m.id)?.label ?? ''),
            (m) => m.strokeWidth ?? presetOf(m.asset)?.width ?? 3,
            nameMin,
          )
        : new Map<ID, LabelSpot>(),
    [items, prepared, labelsOn, doc, nameMin],
  )
  const following = useMemo(
    () =>
      gesture?.kind === 'move' && (preview.dx || preview.dy)
        ? followEnds(
            all,
            new Map(gesture.ids.map((id) => [id, [preview.dx ?? 0, preview.dy ?? 0] as Pt])),
          )
        : null,
    [gesture, preview.dx, preview.dy, all],
  )
  const shown = (m: MapItem): MapItem => {
    const f = following?.get(m.id)
    if (f) return { ...m, ...f }
    if (gesture?.kind === 'vertex' && gesture.id === m.id && preview.points)
      return { ...m, ...withBox(preview.points) }
    if (!sel.has(m.id)) return m
    // (A moving selection isn't shifted here: it's drawn in one group that slides — see `moving`.)
    let out = m
    if (gesture?.kind === 'resize' && gesture.id === m.id && preview.scale)
      out = { ...out, w: out.w * preview.scale, h: out.h * preview.scale }
    if (gesture?.kind === 'rotate' && gesture.id === m.id && preview.rotation !== undefined)
      out = { ...out, rotation: preview.rotation }
    return out
  }

  const filtered = query.trim()
    ? ASSETS.filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()))
    : ASSETS
  const order = libraryOrder(atlas.look)
  /** One kind of icon in the library (buildings, geography…). */
  const assetSection = (key: LibrarySection) => {
    const c = CATEGORIES.find((x) => x.key === key)!
    const list = filtered.filter((a) => a.category === c.key)
    if (!list.length) return null
    return (
      <section key={c.key} aria-label={c.label}>
        <h3 className={styles.catHead}>{c.label}</h3>
        <ul className={styles.assets}>
          {list.map((a) => (
            <li key={a.key}>
              <button
                type="button"
                className={styles.asset}
                draggable
                title={`${a.label} — drag onto the map, or click to add`}
                aria-label={`Add ${a.label}`}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/x-atlas-asset', a.key)
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => addAsset(a)}
              >
                <AssetIcon asset={a} />
                <span>{a.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )
  }
  /**
   * How far an object's selection box reaches: below for its name, and wide
   * enough for the whole name, so outlines never run through words.
   */
  const nameBox = (m: MapItem) => {
    const labelBelow =
      m.kind === 'entry'
        ? labelsOn && !m.hideLabel
          ? Math.max(11, Math.min(20, (Math.min(m.w, m.h) / 2) * 0.55)) * 1.45
          : 0
        : m.kind !== 'text' && labelsOn && !m.hideLabel && (m.label || m.entityId)
          ? Math.max(11, Math.min(22, m.h * 0.28)) * 1.3
          : 0
    const name =
      m.kind === 'entry'
        ? m.label || itemName(doc, { ...m, kind: 'icon' }) || 'Deleted entry'
        : itemName(doc, m)
    const halfW = Math.max(m.w / 2, labelBelow ? (name.length * (labelBelow / 1.35) * 0.58) / 2 : 0)
    return { labelBelow, halfW }
  }
  const single = sel.size === 1 ? byId.get([...sel][0]!) : undefined
  /** Outlines for whole groups in the selection. */
  const groupBoxes = () => {
    const ids = new Set([...sel].map((id) => byId.get(id)?.groupId).filter(Boolean) as ID[])
    return [...ids].flatMap((gid) => {
      const members = [...sel].map((id) => shown(byId.get(id)!)).filter((m) => m.groupId === gid)
      if (members.length < 2) return []
      const boxes = members.map((m) => {
        if (m.points) return itemBounds(m)
        const { labelBelow, halfW } = nameBox(m)
        const above = !!spots.get(m.id)?.above
        return {
          x1: m.x - halfW,
          y1: m.y - m.h / 2 - (above ? labelBelow : 0),
          x2: m.x + halfW,
          y2: m.y + m.h / 2 + (above ? 0 : labelBelow),
        }
      })
      const b = {
        x1: Math.min(...boxes.map((r) => r.x1)),
        y1: Math.min(...boxes.map((r) => r.y1)),
        x2: Math.max(...boxes.map((r) => r.x2)),
        y2: Math.max(...boxes.map((r) => r.y2)),
      }
      return [{ id: gid, ...b }]
    })
  }

  /** Objects being dragged: drawn together in one group that slides, so they needn't redraw. */
  const moving = useMemo(
    () => (gesture?.kind === 'move' && gesture.moved ? new Set(gesture.ids) : null),
    [gesture],
  )

  const renderItem = (raw: MapItem, part: 'shape' | 'label') => {
    const m = shown(raw)
    // A name with no room at this zoom waits until you zoom in (D117).
    if (part === 'label' && spots.get(m.id)?.hidden) return null
    if (m.kind === 'path' || m.kind === 'area')
      return (
        <StrokeShape
          key={`${part}-${m.id}`}
          m={m === raw ? prepared.get(m.id)! : prepare(m)}
          ink={look.ink}
          halo={look.halo}
          ground={look.ground}
          labels={labelsOn}
          locked={!editable(raw)}
          patternPrefix={`pat-${map.id}`}
          part={part}
          labelOffset={spots.get(m.id)?.offset}
        />
      )
    if (m.kind === 'entry') {
      const e = m.entityId ? doc.entities[m.entityId] : undefined
      return (
        <EntryShape
          key={`${part}-${m.id}`}
          m={m}
          entity={e}
          type={e ? doc.entityTypes[e.typeId] : undefined}
          ink={look.ink}
          halo={look.halo}
          labels={labelsOn}
          locked={!editable(raw)}
          part={part}
          labelAbove={!!spots.get(m.id)?.above}
        />
      )
    }
    return (
      <ItemShape
        key={`${part}-${m.id}`}
        m={m === raw ? prepared.get(m.id)! : prepare(m)}
        ink={look.ink}
        halo={look.halo}
        labels={labelsOn}
        locked={!editable(raw)}
        part={part}
        labelAbove={!!spots.get(m.id)?.above}
      />
    )
  }

  /** The selection's outlines and handles — kept while a selection is dragged (it slides as one). */
  const outlines = useMemo(
    () => (
      <>
        {/* Selection outlines, and handles for a single object. */}
        {[...sel].map((id) => {
          const raw = byId.get(id)
          if (!raw || hiddenLayers.has(raw.layerId)) return null
          const m = shown(raw)
          const pad = 6 / cam.k
          const handle = 9 / cam.k
          if (m.points && m.points.length > 1) {
            const closed = m.kind === 'area'
            const n = m.points.length
            const showHandles = single?.id === id && editable(raw)
            return (
              <g key={`sel-${id}`} className={styles.selection}>
                <path
                  d={pathD(m.points, !!m.smooth, closed)}
                  strokeWidth={1.5 / cam.k}
                  strokeDasharray={showHandles ? undefined : `${5 / cam.k} ${4 / cam.k}`}
                />
                {showHandles &&
                  Array.from({ length: closed ? n : n - 1 }, (_, i) => {
                    const [x, y] = midOf(m.points!, i, !!m.smooth, closed)
                    return (
                      <circle
                        key={`i${i}`}
                        data-handle="insert"
                        data-index={i}
                        className={styles.insertHandle}
                        cx={x}
                        cy={y}
                        r={4 / cam.k}
                        strokeWidth={1.2 / cam.k}
                      >
                        <title>Drag to add a point</title>
                      </circle>
                    )
                  })}
                {showHandles &&
                  m.points.map(([x, y], i) => (
                    <circle
                      key={`v${i}`}
                      data-handle="vertex"
                      data-index={i}
                      className={styles.vertexHandle}
                      cx={x}
                      cy={y}
                      r={5.5 / cam.k}
                      strokeWidth={1.5 / cam.k}
                    >
                      <title>Drag to move this point · double-click to remove it</title>
                    </circle>
                  ))}
              </g>
            )
          }
          // The outline takes in the name under an icon, so it never cuts through it.
          const { labelBelow: nameH, halfW } = nameBox(m)
          const above = !!spots.get(m.id)?.above
          const labelBelow = above ? 0 : nameH
          const labelAboveH = above ? nameH : 0
          return (
            <g
              key={`sel-${id}`}
              transform={`translate(${m.x} ${m.y}) rotate(${m.rotation})`}
              className={styles.selection}
            >
              <rect
                x={-halfW - pad}
                y={-m.h / 2 - pad - labelAboveH}
                width={halfW * 2 + pad * 2}
                height={m.h + pad * 2 + nameH}
                strokeWidth={1.5 / cam.k}
                strokeDasharray={`${5 / cam.k} ${4 / cam.k}`}
              />
              {single?.id === id && editable(raw) && (
                <>
                  {m.kind !== 'entry' && (
                    <>
                      <line
                        x1={0}
                        y1={-m.h / 2 - pad - labelAboveH}
                        x2={0}
                        y2={-m.h / 2 - pad - labelAboveH - 22 / cam.k}
                        strokeWidth={1.5 / cam.k}
                      />
                      <circle
                        data-handle="rotate"
                        className={styles.rotateHandle}
                        cx={0}
                        cy={-m.h / 2 - pad - labelAboveH - 22 / cam.k}
                        r={handle / 1.6}
                        strokeWidth={1.5 / cam.k}
                      >
                        <title>Drag to turn (Shift: steps of 15°)</title>
                      </circle>
                    </>
                  )}
                  {[
                    [-1, -1],
                    [1, -1],
                    [1, 1],
                    [-1, 1],
                  ].map(([sx, sy]) => (
                    <rect
                      key={`${sx}${sy}`}
                      data-handle="resize"
                      className={styles.resizeHandle}
                      x={sx! * (halfW + pad) - handle / 2}
                      y={
                        (sy! > 0 ? m.h / 2 + pad + labelBelow : -(m.h / 2 + pad + labelAboveH)) -
                        handle / 2
                      }
                      width={handle}
                      height={handle}
                      strokeWidth={1.5 / cam.k}
                    >
                      <title>Drag to resize</title>
                    </rect>
                  ))}
                </>
              )}
            </g>
          )
        })}
        {/* A selected group gets one outline around all of it. */}
        {groupBoxes().map((g) => (
          <rect
            key={`grp-${g.id}`}
            className={styles.groupOutline}
            x={g.x1 - 12 / cam.k}
            y={g.y1 - 12 / cam.k}
            width={g.x2 - g.x1 + 24 / cam.k}
            height={g.y2 - g.y1 + 24 / cam.k}
            rx={6 / cam.k}
            strokeWidth={1 / cam.k}
            strokeDasharray={`${2 / cam.k} ${3 / cam.k}`}
          />
        ))}
      </>
    ),
    // `moving` freezes these while dragging; everything they draw from is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sel,
      byId,
      hiddenLayers,
      lockedLayers,
      cam.k,
      spots,
      labelsOn,
      doc,
      moving ? null : preview,
      moving ? null : gesture,
      moving ? null : following,
    ],
  )

  return (
    <div
      ref={root}
      className={styles.editor}
      onKeyDown={(e) => {
        // Escape in the details panel goes back to the map, with the object still picked.
        if (e.key === 'Escape' && (e.target as HTMLElement).closest(`.${styles.props}`)) {
          e.preventDefault()
          wrap.current?.focus()
        }
      }}
      data-small={small || undefined}
      data-lib={!small || libOpen || undefined}
      data-props={!small || propsOpen || undefined}
    >
      <aside className={styles.library} aria-label="Library" hidden={small && !libOpen}>
        <Segmented
          label="Library"
          options={[
            { value: 'objects', label: 'Objects' },
            { value: 'entries', label: 'Entries' },
            { value: 'layers', label: 'Layers' },
          ]}
          value={libTab}
          onChange={setLibTab}
        />
        {libTab !== 'layers' && (
          <label className={styles.search}>
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder={libTab === 'entries' ? 'Find an entry…' : 'Find an icon…'}
              aria-label={libTab === 'entries' ? 'Find an entry' : 'Find an icon'}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}
        {libTab === 'layers' ? (
          <Layers
            map={map}
            items={all}
            selected={sel}
            onSelect={(ids) => setSelected(new Set(ids))}
          />
        ) : libTab === 'entries' ? (
          <EntryLibrary doc={doc} query={query} placed={placed} onAdd={(id) => addEntry(id)} />
        ) : (
          <>
            <button type="button" className={styles.textTool} onClick={() => addText()}>
              <Type size={16} aria-hidden="true" /> Text label
            </button>
            <div className={styles.assetScroll}>
              {/* What fits the map's look comes first (M7, D92). */}
              {order.sections.map((key) => {
                if (key !== 'lines' && key !== 'areas') return assetSection(key)
                const group =
                  key === 'lines'
                    ? { key, label: 'Draw lines', list: leadWith(LINE_PRESETS, order.first) }
                    : { key, label: 'Draw areas', list: leadWith(AREA_PRESETS, order.first) }
                const q = query.trim().toLowerCase()
                const list = q
                  ? group.list.filter((p) => p.label.toLowerCase().includes(q))
                  : group.list
                if (!list.length) return null
                return (
                  <section key={group.key} aria-label={group.label}>
                    <h3 className={styles.catHead}>{group.label}</h3>
                    <ul className={styles.assets}>
                      {list.map((p) => (
                        <li key={p.key}>
                          <button
                            type="button"
                            className={styles.asset}
                            data-draw
                            aria-pressed={tool === 'draw' && preset.key === p.key}
                            title={`Draw a ${p.label.toLowerCase()} — click points on the map, or press and drag`}
                            onClick={() => startDrawing(p)}
                          >
                            <PresetIcon preset={p} />
                            <span>{p.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
              {filtered.length === 0 &&
                ![...LINE_PRESETS, ...AREA_PRESETS].some((p) =>
                  p.label.toLowerCase().includes(query.trim().toLowerCase()),
                ) && <p className={styles.muted}>No icon called that.</p>}
            </div>
          </>
        )}
      </aside>

      <div
        ref={wrap}
        className={styles.stage}
        tabIndex={0}
        aria-label={`${map.title || 'Map'} — drawn map, ${plural(stepOrder.length, 'object')}`}
        aria-describedby={`keys-${map.id}`}
        data-tool={tool === 'pan' || space ? 'pan' : tool}
        data-grabbing={gesture?.kind === 'pan' || undefined}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => e.key === ' ' && setSpace(false)}
        onBlur={() => setSpace(false)}
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes('text/x-atlas-asset') ||
            e.dataTransfer.types.includes('text/x-atlas-entity')
          ) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const entityId = e.dataTransfer.getData('text/x-atlas-entity')
          if (entityId) {
            e.preventDefault()
            return addEntry(entityId, toWorld(e.clientX, e.clientY))
          }
          const key = e.dataTransfer.getData('text/x-atlas-asset')
          const asset = assetOf(key)
          if (!asset) return
          e.preventDefault()
          addAsset(asset, toWorld(e.clientX, e.clientY))
        }}
      >
        <svg
          ref={svg}
          data-export="atlas"
          className={styles.svg}
          width={size.w}
          height={size.h}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={(e) => {
            if (tool === 'draw') return finishDraft()
            // The canvas holds the pointer while clicking, so look at what's really under it.
            const under = document.elementFromPoint(e.clientX, e.clientY)
            const h = under?.closest('[data-handle="vertex"]')
            const m = single
            if (!h) {
              // Double-click goes into the map an object opens, or else opens its entry.
              const hitId = under?.closest('[data-item]')?.getAttribute('data-item')
              const hit = hitId ? byId.get(hitId) : undefined
              const inner = hit ? linkedMapOf(doc, hit) : undefined
              if (inner) return openMap(inner.id)
              const e2 = hit?.entityId ? doc.entities[hit.entityId] : undefined
              if (e2 && !e2.deletedAt) openEntry(e2.id)
              return
            }
            // Double-click a point of a line or area to remove it.
            if (!m?.points) return
            const index = Number(h.getAttribute('data-index'))
            if (m.points.length <= (m.kind === 'area' ? 3 : 2)) return
            const pts = m.points.filter((_, i) => i !== index)
            const ends = m.ends
              ? ([
                  index === 0 ? null : m.ends[0],
                  index === m.points.length - 1 ? null : m.ends[1],
                ] as [ID | null, ID | null])
              : undefined
            perform('Remove point', (ctx, d) =>
              updateItems(
                d!,
                new Map([[m.id, { ...withBox(pts), ...(ends ? { ends } : {}) }]]),
                ctx,
              ),
            )
          }}
          role="application"
          aria-label="Map canvas"
        >
          <defs>
            {look.grid && (
              <pattern
                id={`grid-${map.id}`}
                width={look.grid.size}
                height={look.grid.size}
                patternUnits="userSpaceOnUse"
                data-camera-pattern=""
                patternTransform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}
              >
                <path
                  d={`M ${look.grid.size} 0 L 0 0 0 ${look.grid.size}`}
                  fill="none"
                  stroke={look.grid.color}
                  strokeWidth={1 / cam.k}
                />
              </pattern>
            )}
            {look.texture && (
              <pattern
                id={`tex-${map.id}`}
                width={look.texture === 'dots' ? 24 : 6}
                height={look.texture === 'dots' ? 24 : 6}
                patternUnits="userSpaceOnUse"
                data-camera-pattern=""
                patternTransform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}
              >
                {look.texture === 'dots' ? (
                  <circle cx="12" cy="12" r="1" fill="rgba(0,0,0,0.07)" />
                ) : (
                  <rect width="1" height="1" fill="rgba(80,60,30,0.05)" />
                )}
              </pattern>
            )}
          </defs>
          <rect width="100%" height="100%" fill={look.ground} />
          {look.texture && <rect width="100%" height="100%" fill={`url(#tex-${map.id})`} />}
          {look.grid && <rect width="100%" height="100%" fill={`url(#grid-${map.id})`} />}

          <g
            data-camera=""
            transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}
            style={{ '--name-min': `${NAME_MIN_PX / cam.k}px` } as CSSProperties}
          >
            <defs>
              <AreaPatterns prefix={`pat-${map.id}`} />
            </defs>
            {/* Shapes first, then every name and label above them all: nothing covers words. */}
            {(['shape', 'label'] as const).map((part) => (
              // A picture of the map (D91) keeps just these two.
              <g key={part} data-export-part={part}>
                {/* Between shapes and names: badges on things that open a map of their own. */}
                {part === 'label' &&
                  items.map((raw) => {
                    const inner = raw.linkMapId ? linkedMapOf(doc, raw) : undefined
                    if (!inner || raw.kind === 'path' || raw.kind === 'text') return null
                    const m0 = shown(raw)
                    const m = moving?.has(raw.id)
                      ? { ...m0, x: m0.x + (preview.dx ?? 0), y: m0.y + (preview.dy ?? 0) }
                      : m0
                    const r = 9 / cam.k
                    const [bx, by] =
                      m.kind === 'area'
                        ? [m.x, m.y - Math.max(16, Math.min(m.w, m.h) * 0.12) - r * 1.6]
                        : [m.x + (m.w / 2) * 0.8, m.y - (m.h / 2) * 0.8]
                    return (
                      <g
                        key={`badge-${m.id}`}
                        data-open-map={inner.id}
                        className={styles.mapBadge}
                        transform={`translate(${bx} ${by})`}
                      >
                        <title>{`Open ${inner.title || 'Untitled map'}`}</title>
                        <circle r={r} strokeWidth={1.5 / cam.k} />
                        <MapIcon
                          x={-r * 0.6}
                          y={-r * 0.6}
                          width={r * 1.2}
                          height={r * 1.2}
                          color="#ffffff"
                          strokeWidth={2.2}
                        />
                      </g>
                    )
                  })}
                {items.filter((m) => !moving?.has(m.id)).map((raw) => renderItem(raw, part))}
                {moving && (
                  <g transform={`translate(${preview.dx ?? 0} ${preview.dy ?? 0})`}>
                    {items.filter((m) => moving.has(m.id)).map((raw) => renderItem(raw, part))}
                  </g>
                )}
              </g>
            ))}
            {/* Selection outlines slide with a moving selection, like the objects. */}
            <g transform={moving ? `translate(${preview.dx ?? 0} ${preview.dy ?? 0})` : undefined}>
              {outlines}
            </g>
            {tool === 'draw' && (draft || hover) && (
              <g pointerEvents="none">
                {draft && (
                  <path
                    d={pathD(
                      hover ? [...draft.points, hover] : draft.points,
                      preset.smooth,
                      preset.kind === 'area' && draft.points.length >= 2,
                    )}
                    fill={preset.kind === 'area' ? preset.fill : 'none'}
                    fillOpacity={0.55}
                    stroke={preset.color}
                    strokeWidth={preset.width}
                    strokeDasharray={dashFor(preset.style, preset.width)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {draft?.points.map(([x, y], i) => (
                  <circle
                    key={i}
                    className={styles.draftPoint}
                    cx={x}
                    cy={y}
                    r={
                      (i === 0 && preset.kind === 'area' && draft.points.length >= 3 ? 7 : 4) /
                      cam.k
                    }
                    strokeWidth={1.5 / cam.k}
                  />
                ))}
                {hover && (
                  <circle
                    className={styles.draftPoint}
                    cx={hover[0]}
                    cy={hover[1]}
                    r={3 / cam.k}
                    strokeWidth={1.5 / cam.k}
                  />
                )}
              </g>
            )}
            {preview.box && (
              <rect
                className={styles.marquee}
                x={Math.min(preview.box[0], preview.box[2])}
                y={Math.min(preview.box[1], preview.box[3])}
                width={Math.abs(preview.box[2] - preview.box[0])}
                height={Math.abs(preview.box[3] - preview.box[1])}
                strokeWidth={1 / cam.k}
              />
            )}
          </g>
        </svg>

        {/* Tools: a corner of the canvas, never over the middle of the map. */}
        <p id={`keys-${map.id}`} className="visually-hidden">
          Tab steps through the objects. Arrow keys move the one picked, Enter goes to its name and
          details, Delete removes it, Escape lets go.
        </p>
        <p className="visually-hidden" role="status" aria-live="polite">
          {announce}
        </p>
        <div className={styles.tools} role="toolbar" aria-label="Map tools">
          {small && (
            // On a small window the side panels fold away (M5, D92), like the writing panel.
            <span className={styles.toolGroup}>
              <button
                type="button"
                aria-pressed={libOpen}
                aria-label={libOpen ? 'Hide the library' : 'Show the library'}
                title={libOpen ? 'Hide the library' : 'Show the library'}
                onClick={() => setLibOpen(!libOpen)}
              >
                <PanelLeft size={15} />
              </button>
              <button
                type="button"
                aria-pressed={propsOpen}
                aria-label={propsOpen ? 'Hide details' : 'Show details'}
                title={propsOpen ? 'Hide details' : 'Show details'}
                onClick={() => setPropsOpen(!propsOpen)}
              >
                <PanelRight size={15} />
              </button>
            </span>
          )}
          <span className={styles.toolGroup} role="radiogroup" aria-label="Tool">
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'select'}
              aria-label="Select (V)"
              title="Select (V)"
              onClick={() => {
                setTool('select')
                setDraft(null)
              }}
            >
              <MousePointer2 size={15} />
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'pan'}
              aria-label="Move around (H, or hold Space)"
              title="Move around (H, or hold Space)"
              onClick={() => setTool('pan')}
            >
              <Hand size={15} />
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'draw' && drawKind === 'path'}
              aria-label={`Draw a line — ${presets.path.label} (L)`}
              title={`Draw a line — ${presets.path.label} (L)`}
              onClick={() => startDrawing(presets.path)}
            >
              <Spline size={15} />
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'draw' && drawKind === 'area'}
              aria-label={`Draw an area — ${presets.area.label} (A)`}
              title={`Draw an area — ${presets.area.label} (A)`}
              onClick={() => startDrawing(presets.area)}
            >
              <Pentagon size={15} />
            </button>
          </span>
          <span className={styles.toolGroup}>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => zoomAt(1 / 1.25)}
            >
              <Minus size={15} />
            </button>
            <span className={styles.zoomLabel} aria-live="polite">
              {Math.round(cam.k * 100)}%
            </span>
            <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomAt(1.25)}>
              <Plus size={15} />
            </button>
            <button
              type="button"
              aria-label="Show everything"
              title="Show everything"
              onClick={() => fit()}
            >
              <Maximize size={15} />
            </button>
          </span>
          <span className={styles.toolGroup}>
            <button
              type="button"
              aria-pressed={labelsOn}
              aria-label={labelsOn ? 'Hide labels' : 'Show labels'}
              title={labelsOn ? 'Hide labels' : 'Show labels'}
              onClick={() =>
                perform(labelsOn ? 'Hide labels' : 'Show labels', (ctx, d) =>
                  updateAtlas(d!, map.id, { labels: !labelsOn }, ctx),
                )
              }
            >
              <Tag size={15} />
            </button>
          </span>
        </div>

        {tool === 'draw' ? (
          <div className={styles.emptyHint}>
            <p>
              {draft
                ? `Click to add points · double-click or Enter to finish${
                    preset.kind === 'area' ? ', or click the first point' : ''
                  } · Backspace undoes a point · Esc stops`
                : `Drawing ${preset.kind === 'area' ? 'an area' : 'a line'}: ${preset.label.toLowerCase()}. Click points on the map, or press and drag to draw freehand. Hold Alt to place a point exactly.`}
            </p>
          </div>
        ) : (
          items.length === 0 && (
            <div className={styles.emptyHint}>
              <p>Drag a house, a mountain or a castle from the library onto the map to start.</p>
            </div>
          )
        )}
      </div>

      {(!small || propsOpen) && (
        <AtlasProperties
          doc={doc}
          map={map}
          selected={[...sel].map((id) => byId.get(id)!).filter(Boolean)}
          onSelect={(ids) => setSelected(new Set(ids))}
        />
      )}
    </div>
  )
}

/** One object on the map. Its label sits under it, with a soft halo so it reads anywhere. */
const ItemShape = memo(function ItemShape({
  m,
  ink,
  halo,
  labels,
  locked,
  part,
  labelAbove,
}: {
  m: MapItem
  ink: string
  halo: string
  labels: boolean
  locked: boolean
  part: 'shape' | 'label'
  /** The name sits above (when below is taken by another name). */
  labelAbove?: boolean
}) {
  const color = m.color ?? ink
  const showLabel = labels && !m.hideLabel && !!m.label
  const labelSize = Math.max(11, Math.min(22, m.h * 0.28))
  if (m.kind === 'text') {
    if (part === 'shape') return null
    return (
      <g
        data-item={m.id}
        transform={`translate(${m.x} ${m.y}) rotate(${m.rotation})`}
        data-locked={locked || undefined}
      >
        <rect x={-m.w / 2} y={-m.h / 2} width={m.w} height={m.h} fill="transparent" />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={m.h * 0.72}
          fontWeight={600}
          fill={color}
          stroke={halo}
          strokeWidth={m.h * 0.12}
          paintOrder="stroke"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {m.label || 'Label'}
        </text>
      </g>
    )
  }
  const asset = assetOf(m.asset)
  if (part === 'label') {
    if (!showLabel) return null
    return (
      <g data-item={m.id} data-locked={locked || undefined}>
        <text
          x={m.x}
          y={labelAbove ? m.y - m.h / 2 - labelSize * 0.35 : m.y + m.h / 2 + labelSize * 0.2}
          // Below: the name hangs from under the icon, so a name grown to stay readable (M11)
          // grows downward, away from it.
          dominantBaseline={labelAbove ? undefined : 'hanging'}
          textAnchor="middle"
          fontWeight={600}
          fill={ink}
          stroke={halo}
          paintOrder="stroke"
          style={nameStyle(labelSize)}
        >
          {m.label}
        </text>
      </g>
    )
  }
  return (
    <g data-item={m.id} data-locked={locked || undefined}>
      <g transform={`translate(${m.x} ${m.y}) rotate(${m.rotation})`}>
        {/* The whole box is grabbable, not just the thin lines. */}
        <rect x={-m.w / 2} y={-m.h / 2} width={m.w} height={m.h} fill="transparent" />
        {asset ? (
          <AssetGlyph asset={asset} size={Math.min(m.w, m.h)} color={color} knockout={halo} />
        ) : (
          <circle r={m.w / 2} fill="none" stroke={color} strokeWidth={2} />
        )}
      </g>
    </g>
  )
})

/**
 * The library's Entries tab: everything in the space, by kind. Drag one onto
 * the map, or click to place it; it stays linked to the entry.
 */
function EntryLibrary({
  doc,
  query,
  placed,
  onAdd,
}: {
  doc: import('../../core/doc').SpaceDoc
  query: string
  placed: ReadonlySet<ID>
  onAdd: (id: ID) => void
}) {
  const q = query.trim().toLowerCase()
  const entries = liveEntities(doc)
  const groups = entityTypesInOrder(doc)
    .map((type) => ({
      type,
      list: entries
        .filter((e) => e.typeId === type.id && (!q || e.title.toLowerCase().includes(q)))
        .sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .filter((g) => g.list.length > 0)
  return (
    <div className={styles.assetScroll}>
      <p className={styles.hint}>
        Drag an entry onto the map, or click to place it. It keeps its own name and picture, and
        double-clicking it opens its page.
      </p>
      {groups.map(({ type, list }) => (
        <section key={type.id} aria-label={type.pluralName}>
          <h3 className={styles.catHead}>{type.pluralName}</h3>
          <ul className={styles.entryList}>
            {list.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className={styles.entryRow}
                  draggable
                  title={`${e.title || 'Untitled'} — drag onto the map, or click to place`}
                  aria-label={`Place ${e.title || 'Untitled'}`}
                  onDragStart={(ev) => {
                    ev.dataTransfer.setData('text/x-atlas-entity', e.id)
                    ev.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => onAdd(e.id)}
                >
                  <span className={styles.entryAvatar} data-color={type.color}>
                    <StoredImage
                      id={e.imageIds[0]}
                      alt=""
                      fallback={<EntityIcon name={type.icon} size={13} aria-hidden="true" />}
                    />
                  </span>
                  <span className={styles.entryTitle}>{e.title || 'Untitled'}</span>
                  {placed.has(e.id) && (
                    <span className={styles.onMap} title="Already on this map">
                      On map
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && (
        <p className={styles.muted}>
          {q ? 'No entry called that.' : 'No entries in this space yet.'}
        </p>
      )}
    </div>
  )
}
