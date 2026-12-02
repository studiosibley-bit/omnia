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
import { Hand, Maximize, Minus, MousePointer2, Plus, Search, Tag, Type } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  addItems,
  boundsOf,
  duplicateItems,
  freeSpot,
  itemBounds,
  itemsOf,
  removeItems,
  textWidth,
  updateAtlas,
  updateItems,
  withGroups,
} from '../../core/atlas'
import type { ID, MapItem, MindMap } from '../../core/model/types'
import { useActions, useWorkspace } from '../../state/react'
import { ASSETS, AssetGlyph, AssetIcon, assetOf, CATEGORIES, type Asset } from './assets'
import { LOOKS } from './looks'
import { AtlasProperties } from './AtlasProperties'
import styles from './Atlas.module.css'

type Cam = { x: number; y: number; k: number }
type Tool = 'select' | 'pan'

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
  }>({})
  const [query, setQuery] = useState('')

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
  const items = useMemo(() => all.filter((m) => !hiddenLayers.has(m.layerId)), [all, hiddenLayers])
  const editable = useCallback((m: MapItem) => !lockedLayers.has(m.layerId), [lockedLayers])
  const byId = useMemo(() => new Map(all.map((m) => [m.id, m])), [all])
  // Forget selected objects that were deleted (or undone away).
  const sel = useMemo(() => new Set([...selected].filter((id) => byId.has(id))), [selected, byId])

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

  function addAsset(asset: Asset, at?: [number, number]) {
    const [x, y] =
      at ??
      freeSpot(
        items,
        (size.w / 2 - cam.x) / cam.k,
        (size.h / 2 - cam.y) / cam.k,
        asset.size,
        asset.size,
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
      at ?? freeSpot(items, (size.w / 2 - cam.x) / cam.k, (size.h / 2 - cam.y) / cam.k, 160, 28)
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

  /* ---------- Pointer gestures ---------- */

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.button !== 1) return
    wrap.current?.focus({ preventScroll: true })
    const target = e.target as Element
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle')
    const id = target.closest('[data-item]')?.getAttribute('data-item') ?? null
    const p = toWorld(e.clientX, e.clientY)
    e.currentTarget.setPointerCapture(e.pointerId)

    if (tool === 'pan' || space || e.button === 1) {
      setGesture({ kind: 'pan', sx: e.clientX, sy: e.clientY, cam })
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
      next = withGroups(all, next)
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
    if (g.kind === 'move' && g.moved && (pv.dx || pv.dy)) {
      const changes = new Map<ID, Partial<MapItem>>()
      for (const id of g.ids) {
        const m = byId.get(id)!
        changes.set(id, {
          x: m.x + pv.dx!,
          y: m.y + pv.dy!,
          ...(m.points ? { points: m.points.map(([x, y]) => [x + pv.dx!, y + pv.dy!]) } : {}),
        })
      }
      perform(g.ids.length > 1 ? 'Move objects' : 'Move', (ctx, d) => updateItems(d!, changes, ctx))
    } else if (g.kind === 'marquee' && pv.box) {
      const [ax, ay, bx, by] = pv.box
      const x1 = Math.min(ax, bx)
      const x2 = Math.max(ax, bx)
      const y1 = Math.min(ay, by)
      const y2 = Math.max(ay, by)
      const hit = items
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

  /* ---------- Keyboard ---------- */

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable="true"]')) return
    const mod = e.metaKey || e.ctrlKey
    const ids = [...sel].filter((id) => editable(byId.get(id)!))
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
      setSelected(new Set(items.map((m) => m.id)))
    } else if (e.key === 'Escape') {
      setSelected(new Set())
    } else if (e.key.startsWith('Arrow') && ids.length) {
      e.preventDefault()
      const step = e.shiftKey ? 10 : 1
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      const changes = new Map<ID, Partial<MapItem>>()
      for (const id of ids) {
        const m = byId.get(id)!
        changes.set(id, {
          x: m.x + dx,
          y: m.y + dy,
          ...(m.points ? { points: m.points.map(([x, y]) => [x + dx, y + dy]) } : {}),
        })
      }
      perform('Nudge', (ctx, d) => updateItems(d!, changes, ctx), {
        coalesceKey: `nudge:${map.id}`,
      })
    } else if (!mod && e.key.toLowerCase() === 'v') setTool('select')
    else if (!mod && e.key.toLowerCase() === 'h') setTool('pan')
  }

  /* ---------- Drawing ---------- */

  const labelsOn = atlas.labels !== false
  const shown = (m: MapItem) => {
    if (!sel.has(m.id)) return m
    let out = m
    if (preview.dx !== undefined || preview.dy !== undefined) {
      const dx = preview.dx ?? 0
      const dy = preview.dy ?? 0
      out = {
        ...out,
        x: out.x + dx,
        y: out.y + dy,
        ...(out.points ? { points: out.points.map(([x, y]) => [x + dx, y + dy]) } : {}),
      }
    }
    if (gesture?.kind === 'resize' && gesture.id === m.id && preview.scale)
      out = { ...out, w: out.w * preview.scale, h: out.h * preview.scale }
    if (gesture?.kind === 'rotate' && gesture.id === m.id && preview.rotation !== undefined)
      out = { ...out, rotation: preview.rotation }
    return out
  }

  const filtered = query.trim()
    ? ASSETS.filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()))
    : ASSETS
  const single = sel.size === 1 ? byId.get([...sel][0]!) : undefined

  return (
    <div className={styles.editor}>
      <aside className={styles.library} aria-label="Library">
        <label className={styles.search}>
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder="Find an icon…"
            aria-label="Find an icon"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button type="button" className={styles.textTool} onClick={() => addText()}>
          <Type size={16} aria-hidden="true" /> Text label
        </button>
        <div className={styles.assetScroll}>
          {CATEGORIES.map((c) => {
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
          })}
          {filtered.length === 0 && <p className={styles.muted}>No icon called that.</p>}
        </div>
      </aside>

      <div
        ref={wrap}
        className={styles.stage}
        tabIndex={0}
        aria-label={`${map.title || 'Map'} — canvas`}
        data-tool={tool === 'pan' || space ? 'pan' : 'select'}
        data-grabbing={gesture?.kind === 'pan' || undefined}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => e.key === ' ' && setSpace(false)}
        onBlur={() => setSpace(false)}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('text/x-atlas-asset')) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const key = e.dataTransfer.getData('text/x-atlas-asset')
          const asset = assetOf(key)
          if (!asset) return
          e.preventDefault()
          addAsset(asset, toWorld(e.clientX, e.clientY))
        }}
      >
        <svg
          ref={svg}
          className={styles.svg}
          width={size.w}
          height={size.h}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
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

          <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
            {items.map((raw) => {
              const m = shown(raw)
              return (
                <ItemShape
                  key={m.id}
                  m={m}
                  ink={look.ink}
                  halo={look.halo}
                  labels={labelsOn}
                  locked={!editable(raw)}
                />
              )
            })}
            {/* Selection outlines, and handles for a single object. */}
            {[...sel].map((id) => {
              const raw = byId.get(id)
              if (!raw || hiddenLayers.has(raw.layerId)) return null
              const m = shown(raw)
              const pad = 6 / cam.k
              const handle = 9 / cam.k
              // The outline takes in the name under an icon, so it never cuts through it.
              const labelBelow =
                m.kind !== 'text' && labelsOn && !m.hideLabel && m.label
                  ? Math.max(11, Math.min(22, m.h * 0.28)) * 1.3
                  : 0
              return (
                <g
                  key={`sel-${id}`}
                  transform={`translate(${m.x} ${m.y}) rotate(${m.rotation})`}
                  className={styles.selection}
                >
                  <rect
                    x={-m.w / 2 - pad}
                    y={-m.h / 2 - pad}
                    width={m.w + pad * 2}
                    height={m.h + pad * 2 + labelBelow}
                    strokeWidth={1.5 / cam.k}
                    strokeDasharray={`${5 / cam.k} ${4 / cam.k}`}
                  />
                  {single?.id === id && editable(raw) && (
                    <>
                      <line
                        x1={0}
                        y1={-m.h / 2 - pad}
                        x2={0}
                        y2={-m.h / 2 - pad - 22 / cam.k}
                        strokeWidth={1.5 / cam.k}
                      />
                      <circle
                        data-handle="rotate"
                        className={styles.rotateHandle}
                        cx={0}
                        cy={-m.h / 2 - pad - 22 / cam.k}
                        r={handle / 1.6}
                        strokeWidth={1.5 / cam.k}
                      >
                        <title>Drag to turn (Shift: steps of 15°)</title>
                      </circle>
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
                          x={sx! * (m.w / 2 + pad) - handle / 2}
                          y={(sy! > 0 ? m.h / 2 + pad + labelBelow : -(m.h / 2 + pad)) - handle / 2}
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
        <div className={styles.tools} role="toolbar" aria-label="Map tools">
          <span className={styles.toolGroup} role="radiogroup" aria-label="Tool">
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'select'}
              aria-label="Select (V)"
              title="Select (V)"
              onClick={() => setTool('select')}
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

        {items.length === 0 && (
          <div className={styles.emptyHint}>
            <p>Drag a house, a mountain or a castle from the library onto the map to start.</p>
          </div>
        )}
      </div>

      <AtlasProperties
        doc={doc}
        map={map}
        selected={[...sel].map((id) => byId.get(id)!).filter(Boolean)}
        onSelect={(ids) => setSelected(new Set(ids))}
      />
    </div>
  )
}

/** One object on the map. Its label sits under it, with a soft halo so it reads anywhere. */
function ItemShape({
  m,
  ink,
  halo,
  labels,
  locked,
}: {
  m: MapItem
  ink: string
  halo: string
  labels: boolean
  locked: boolean
}) {
  const color = m.color ?? ink
  const showLabel = labels && !m.hideLabel && !!m.label
  const labelSize = Math.max(11, Math.min(22, m.h * 0.28))
  if (m.kind === 'text') {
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
  return (
    <g data-item={m.id} data-locked={locked || undefined}>
      <g transform={`translate(${m.x} ${m.y}) rotate(${m.rotation})`}>
        {/* The whole box is grabbable, not just the thin lines. */}
        <rect x={-m.w / 2} y={-m.h / 2} width={m.w} height={m.h} fill="transparent" />
        {asset ? (
          <AssetGlyph asset={asset} size={Math.min(m.w, m.h)} color={color} />
        ) : (
          <circle r={m.w / 2} fill="none" stroke={color} strokeWidth={2} />
        )}
      </g>
      {showLabel && (
        <text
          x={m.x}
          y={m.y + m.h / 2 + labelSize * 0.95}
          textAnchor="middle"
          fontSize={labelSize}
          fontWeight={600}
          fill={ink}
          stroke={halo}
          strokeWidth={labelSize * 0.28}
          paintOrder="stroke"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {m.label}
        </text>
      )}
    </g>
  )
}
