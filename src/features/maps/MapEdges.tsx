/**
 * Lines on a map.
 *  - BranchEdge: the curve from a card to what grows from it (branches maps).
 *  - LineEdge: a line drawn between any two cards, edge to edge, with a label.
 *    Between two entries it's a relationship; its label is the relationship.
 */
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  type Edge,
  type EdgeProps,
  type InternalNode,
} from '@xyflow/react'
import { useId, useEffect, useRef, useState } from 'react'
import type { CatColor } from '../../core/model/types'
import { useMapActions } from './mapActions'
import styles from './MapCanvas.module.css'

export interface BranchData extends Record<string, unknown> {
  side: 'left' | 'right'
  color: CatColor | null
  depth: number
}

export interface LineData extends Record<string, unknown> {
  label: string
  /** 'link' = a relationship between two entries; 'edge' = a line on this map. */
  kind: 'link' | 'edge'
  editing: boolean
  /** Branches maps: bend the line away from this point (the centre) so it doesn't cut through it. */
  away: { x: number; y: number } | null
  /** Words offered while labelling (a story's plot board: "causes", "what if…"). */
  suggest?: readonly string[]
}

export type BranchEdgeType = Edge<BranchData, 'branch'>
export type LineEdgeType = Edge<LineData, 'line'>

function box(n: InternalNode) {
  const { x, y } = n.internals.positionAbsolute
  const w = n.measured.width ?? 0
  const h = n.measured.height ?? 0
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 }
}

export function BranchEdge({ source, target, data }: EdgeProps<BranchEdgeType>) {
  const s = useInternalNode(source)
  const t = useInternalNode(target)
  if (!s || !t || !data) return null
  const a = box(s)
  const b = box(t)
  const right = data.side !== 'left'
  const sx = right ? a.x + a.w : a.x
  const tx = right ? b.x : b.x + b.w
  const dx = (tx - sx) / 2
  const path = `M ${sx},${a.cy} C ${sx + dx},${a.cy} ${tx - dx},${b.cy} ${tx},${b.cy}`
  return (
    <path
      d={path}
      className={styles.branch}
      data-depth={Math.min(data.depth, 3)}
      style={{ stroke: data.color ? `var(--color-cat-${data.color})` : undefined }}
      fill="none"
    />
  )
}

/** Where the line from a card's centre towards (tx, ty) leaves the card. */
function exit(b: ReturnType<typeof box>, tx: number, ty: number, margin = 4) {
  const dx = tx - b.cx
  const dy = ty - b.cy
  if (dx === 0 && dy === 0) return { x: b.cx, y: b.cy }
  const sx = dx === 0 ? Infinity : (b.w / 2 + margin) / Math.abs(dx)
  const sy = dy === 0 ? Infinity : (b.h / 2 + margin) / Math.abs(dy)
  const k = Math.min(sx, sy)
  return { x: b.cx + dx * k, y: b.cy + dy * k }
}

export function LineEdge({
  id,
  source,
  target,
  data,
  selected,
  markerEnd,
}: EdgeProps<LineEdgeType>) {
  const s = useInternalNode(source)
  const t = useInternalNode(target)
  const actions = useMapActions()
  if (!s || !t || !data) return null
  const a = box(s)
  const b = box(t)
  const { path, mx, my } = route(a, b, data.away, markerEnd ? 6 : 4)

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={16}
        className={styles.line}
        data-kind={data.kind}
        data-selected={selected || undefined}
      />
      <EdgeLabelRenderer>
        {(data.label || data.editing || selected) && (
          <div
            className={`${styles.lineLabel} nodrag nopan`}
            data-kind={data.kind}
            data-selected={selected || undefined}
            style={{ transform: `translate(-50%, -50%) translate(${mx}px, ${my}px)` }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              actions.startLineEdit(id)
            }}
          >
            {data.editing ? (
              <LabelEditor
                initial={data.label}
                suggest={data.suggest}
                placeholder={data.kind === 'link' ? 'How are they connected?' : 'Label'}
                onDone={(value) => actions.finishLineEdit(id, value)}
              />
            ) : (
              <button
                type="button"
                className={styles.lineLabelText}
                data-empty={!data.label || undefined}
                onClick={(e) => {
                  e.stopPropagation()
                  actions.startLineEdit(id)
                }}
              >
                {data.label || 'Add label'}
              </button>
            )}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  )
}

/**
 * A straight line, or (when there's a centre to avoid) a gentle arc bowed away
 * from it. Returns the path and the point for the label.
 */
function route(
  a: ReturnType<typeof box>,
  b: ReturnType<typeof box>,
  away: { x: number; y: number } | null,
  endMargin: number,
) {
  if (!away) {
    const p1 = exit(a, b.cx, b.cy)
    const p2 = exit(b, a.cx, a.cy, endMargin)
    return {
      path: `M ${p1.x},${p1.y} L ${p2.x},${p2.y}`,
      mx: (p1.x + p2.x) / 2,
      my: (p1.y + p2.y) / 2,
    }
  }
  const dx = b.cx - a.cx
  const dy = b.cy - a.cy
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const midX = (a.cx + b.cx) / 2
  const midY = (a.cy + b.cy) / 2
  const dot = (midX - away.x) * nx + (midY - away.y) * ny
  // Bow outward from the centre; when the line runs right through it, bow upward.
  const sign = Math.abs(dot) > 8 ? Math.sign(dot) : ny < 0 ? 1 : -1
  const bend = Math.min(160, Math.max(48, len * 0.35)) * sign
  const cx = midX + nx * bend
  const cy = midY + ny * bend
  const p1 = exit(a, cx, cy)
  const p2 = exit(b, cx, cy, endMargin)
  return {
    path: `M ${p1.x},${p1.y} Q ${cx},${cy} ${p2.x},${p2.y}`,
    mx: (p1.x + 2 * cx + p2.x) / 4,
    my: (p1.y + 2 * cy + p2.y) / 4,
  }
}

function LabelEditor({
  initial,
  placeholder,
  suggest,
  onDone,
}: {
  initial: string
  placeholder: string
  suggest?: readonly string[]
  onDone: (value: string | null) => void
}) {
  const listId = useId()
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const finish = (v: string | null) => {
    if (done.current) return
    done.current = true
    onDone(v)
  }
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <>
      {suggest && (
        <datalist id={listId}>
          {suggest.map((w) => (
            <option key={w} value={w} />
          ))}
        </datalist>
      )}
      <input
        ref={ref}
        className={styles.lineInput}
        value={value}
        list={suggest ? listId : undefined}
        size={Math.max(8, value.length + 1)}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') {
            e.preventDefault()
            finish(value)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            finish(null)
          }
        }}
        onBlur={() => finish(value)}
      />
    </>
  )
}
