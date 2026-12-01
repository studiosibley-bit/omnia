/**
 * The story map (D52): the plot as a diagram, drawn from the outline — the
 * main plot at the top, each act (or top-level part) under it, and what each
 * part holds under that. Markers show subplots (coloured dots), characters'
 * turning points (★) and key events (◆).
 *
 * Flow draws it as a tree; Grid lays the parts out as columns. Nothing here
 * is stored separately: change the outline and the map follows. (Phase 6
 * makes the map editable — what-ifs, cause and effect.)
 */
import { Maximize2, Minus, Plus, ScanSearch } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { plainText } from '../../core/mentions'
import type { CatColor, ID, PlanNode, StoryPlan } from '../../core/model/types'
import { partColor, scenesWithin, unitLabel } from '../../core/plans'
import styles from './StoryMap.module.css'

const ROOT_W = 190
const PART_W = 150
const LEAF_W = 106
const ROOT_H = 54
const PART_H = 54
const LEAF_H = 50
const LEAF_GAP = 10
const PART_GAP = 26
const PAD = 16
const Y_ROOT = PAD
const Y_PART = Y_ROOT + ROOT_H + 40
const Y_LEAF = Y_PART + PART_H + 38

interface Box {
  node: PlanNode | null
  x: number
  y: number
  w: number
  h: number
  color: CatColor | 'root'
  parent?: Box
}

function layout(parts: PlanNode[]) {
  const boxes: Box[] = []
  let x = PAD
  const partBoxes: Box[] = []
  parts.forEach((part, i) => {
    const kids = part.children.filter((c) => c.kind !== 'note')
    const kidsW = kids.length ? kids.length * LEAF_W + (kids.length - 1) * LEAF_GAP : 0
    const groupW = Math.max(PART_W, kidsW)
    const color = partColor(i)
    const box: Box = {
      node: part,
      x: x + (groupW - PART_W) / 2,
      y: Y_PART,
      w: PART_W,
      h: PART_H,
      color,
    }
    partBoxes.push(box)
    let kx = x + (groupW - kidsW) / 2
    for (const k of kids) {
      boxes.push({ node: k, x: kx, y: Y_LEAF, w: LEAF_W, h: LEAF_H, color, parent: box })
      kx += LEAF_W + LEAF_GAP
    }
    x += groupW + PART_GAP
  })
  const width = Math.max(x - PART_GAP + PAD, ROOT_W + PAD * 2)
  const root: Box = {
    node: null,
    x: (width - ROOT_W) / 2,
    y: Y_ROOT,
    w: ROOT_W,
    h: ROOT_H,
    color: 'root',
  }
  partBoxes.forEach((b) => (b.parent = root))
  const height =
    (boxes.length ? Y_LEAF + LEAF_H : parts.length ? Y_PART + PART_H : Y_ROOT + ROOT_H) + PAD
  return { all: [root, ...partBoxes, ...boxes], width, height }
}

export function StoryMap({
  plan,
  title,
  selectedId,
  onSelect,
  onOpenElement,
  onExpand,
  tall = false,
}: {
  plan: StoryPlan
  /** The story's title, for the main plot box. */
  title: string
  selectedId: ID | null
  onSelect: (id: ID) => void
  onOpenElement: (id: ID) => void
  /** The overview's ⤢: open the full map. */
  onExpand?: () => void
  tall?: boolean
}) {
  const [mode, setMode] = useState<'flow' | 'grid'>('flow')
  const [zoom, setZoom] = useState<number | null>(null) // null: fit to the panel
  const [fit, setFit] = useState(1)
  const viewRef = useRef<HTMLDivElement>(null)
  const parts = plan.outline.nodes.filter((n) => n.kind !== 'note')
  const map = useMemo(
    () => layout(plan.outline.nodes.filter((n) => n.kind !== 'note')),
    [plan.outline],
  )

  // Which parts hold a turning point (a character's arc moment).
  const turning = useMemo(
    () => new Set(plan.arcs.flatMap((a) => a.moments.map((m) => m.sceneId))),
    [plan.arcs],
  )
  const threadColor = new Map(plan.threads.map((t) => [t.id, t.color]))
  const markers = (node: PlanNode) => {
    const scenes = scenesWithin(node)
    const threads = [...new Set(scenes.flatMap((s) => s.threads ?? []))]
      .map((id) => threadColor.get(id))
      .filter((c): c is CatColor => !!c)
      .slice(0, 3)
    return {
      threads,
      turning: scenes.some((s) => turning.has(s.id)),
      key: scenes.some((s) => s.keyEvent),
      selected: !!selectedId && scenes.some((s) => s.id === selectedId),
    }
  }

  useLayoutEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 8
      const h = el.clientHeight - 8
      // Fit the panel, but never shrink past easy reading — a wide plot scrolls instead.
      setFit(Math.max(0.8, Math.min(1.2, w / map.width, h > 80 ? h / map.height : 1.2)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [map.width, map.height, mode])

  const scale = zoom ?? fit
  const setScale = (z: number) => setZoom(Math.round(Math.max(0.4, Math.min(1.5, z)) * 100) / 100)
  const open = (node: PlanNode) =>
    node.kind === 'scene' ? onSelect(node.id) : onOpenElement(node.id)

  const label = (node: PlanNode, isPart: boolean) => {
    const text = plainText(node.text)
    const unit = node.kind ? unitLabel(plan, node.kind) : ''
    // "Act 2 — Confrontation" reads as "Confrontation (Act 2)", as on the mockup.
    const split = /^(.+?)\s+[—–:-]\s+(.+)$/.exec(text)
    if (split && isPart) return { text: split[2]!, unit: split[1]! }
    return {
      text: text || (node.kind === 'scene' ? 'Untitled scene' : `Untitled ${unit.toLowerCase()}`),
      unit: unit && !text.toLowerCase().startsWith(unit.toLowerCase()) ? unit : '',
    }
  }

  const nodeButton = (b: Box, style?: CSSProperties) => {
    if (!b.node) {
      return (
        <div key="root" className={styles.root} style={style}>
          <span className={styles.nodeTitle} title={title}>
            {title || 'Untitled story'}
          </span>
          <span className={styles.nodeSub}>(Main plot)</span>
        </div>
      )
    }
    const node = b.node
    const m = markers(node)
    const isPart = !b.parent?.node
    const { text, unit } = label(node, isPart)
    return (
      <button
        key={node.id}
        type="button"
        className={isPart ? styles.part : styles.leaf}
        data-selected={m.selected || undefined}
        style={{ ...style, '--c': `var(--color-cat-${b.color})` } as CSSProperties}
        onClick={() => open(node)}
        title={text}
        aria-label={`${unit ? `${unit}: ` : ''}${text}`}
      >
        <span className={styles.nodeTitle}>{text}</span>
        {isPart && unit && <span className={styles.nodeSub}>({unit})</span>}
        {(m.threads.length > 0 || m.turning || m.key) && (
          <span className={styles.marks} aria-hidden="true">
            {m.threads.map((c) => (
              <i key={c} className={styles.dot} style={{ background: `var(--color-cat-${c})` }} />
            ))}
            {m.turning && <i className={styles.star}>★</i>}
            {m.key && <i className={styles.diamond}>◆</i>}
          </span>
        )}
      </button>
    )
  }

  return (
    <div className={styles.map} data-tall={tall || undefined}>
      <div className={styles.toolbar}>
        <div className={styles.modes} role="radiogroup" aria-label="Map layout">
          {(['grid', 'flow'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={styles.mode}
              onClick={() => setMode(m)}
            >
              {m === 'grid' ? 'Grid' : 'Flow'}
            </button>
          ))}
        </div>
        {mode === 'flow' && (
          <>
            <label className={styles.zoom}>
              <span>Zoom:</span>
              <input
                type="range"
                min={40}
                max={150}
                value={Math.round(scale * 100)}
                aria-label="Zoom"
                onChange={(e) => setScale(Number(e.target.value) / 100)}
              />
            </label>
            <button
              type="button"
              className={styles.tool}
              aria-label="Zoom out"
              onClick={() => setScale(scale - 0.1)}
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className={styles.tool}
              aria-label="Zoom in"
              onClick={() => setScale(scale + 0.1)}
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className={styles.tool}
              aria-label="Fit to view"
              title="Fit to view"
              onClick={() => setZoom(null)}
            >
              <ScanSearch size={14} />
            </button>
          </>
        )}
        {onExpand && (
          <button
            type="button"
            className={styles.tool}
            aria-label="Open the full story map"
            title="Open the full story map"
            onClick={onExpand}
          >
            <Maximize2 size={14} />
          </button>
        )}
      </div>

      <div className={styles.body}>
        {parts.length === 0 ? (
          <p className={styles.empty}>
            The map draws itself from the outline. Add acts and scenes there to see the plot here.
          </p>
        ) : mode === 'flow' ? (
          <div className={styles.view} ref={viewRef}>
            <div
              className={styles.canvasSize}
              style={{ width: map.width * scale, height: map.height * scale }}
            >
              <div
                className={styles.canvas}
                style={{ width: map.width, height: map.height, transform: `scale(${scale})` }}
              >
                <svg
                  className={styles.lines}
                  width={map.width}
                  height={map.height}
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="story-map-arrow"
                      viewBox="0 0 8 8"
                      refX="7"
                      refY="4"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto"
                    >
                      <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                    </marker>
                  </defs>
                  {map.all
                    .filter((b) => b.parent)
                    .map((b, i) => {
                      const p = b.parent!
                      const px = p.x + p.w / 2
                      const py = p.y + p.h
                      const cx = b.x + b.w / 2
                      const mid = py + (b.y - py) / 2
                      return (
                        <path
                          key={i}
                          d={`M${px},${py} V${mid} H${cx} V${b.y - 2}`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.5}
                          markerEnd="url(#story-map-arrow)"
                        />
                      )
                    })}
                </svg>
                {map.all.map((b) =>
                  nodeButton(b, { left: b.x, top: b.y, width: b.w, height: b.h }),
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.gridView}>
            {parts.map((part, i) => {
              const color = partColor(i)
              const kids = part.children.filter((c) => c.kind !== 'note')
              return (
                <div key={part.id} className={styles.column}>
                  {nodeButton({ node: part, x: 0, y: 0, w: 0, h: 0, color })}
                  {kids.map((k) =>
                    nodeButton({
                      node: k,
                      x: 0,
                      y: 0,
                      w: 0,
                      h: 0,
                      color,
                      parent: { node: part, x: 0, y: 0, w: 0, h: 0, color },
                    }),
                  )}
                </div>
              )
            })}
          </div>
        )}

        <dl className={styles.legend} aria-label="Legend">
          <dt className={styles.legendHead}>Legend</dt>
          <dd>
            <i className={styles.legendRoot} aria-hidden="true" /> Main plot
          </dd>
          <dd>
            <i
              className={styles.dot}
              style={{ background: 'var(--color-cat-blue)' }}
              aria-hidden="true"
            />{' '}
            Subplot
          </dd>
          <dd>
            <i className={styles.star} aria-hidden="true">
              ★
            </i>{' '}
            Turning point
          </dd>
          <dd>
            <i className={styles.diamond} aria-hidden="true">
              ◆
            </i>{' '}
            Key event
          </dd>
        </dl>
      </div>
    </div>
  )
}
