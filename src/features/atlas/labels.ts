/**
 * Where names go on a drawn map (D65), so they don't pile onto each other.
 * Names are placed in order of importance — text labels, then areas, then
 * entries and icons, then lines. An icon's or entry's name goes below it, or
 * above when below is taken; a line's name slides along the line to a clear
 * stretch. Sizes here match how the shapes draw their names.
 */
import type { CSSProperties } from 'react'
import type { ID, MapItem } from '../../core/model/types'

export interface LabelSpot {
  /** Icons and entries: the name sits above instead of below. */
  above?: boolean
  /** Lines: how far along the line the name is centred (0–100). */
  offset?: number
  /**
   * Zoomed out, names grow to stay readable; one with no clear spot left waits
   * until you zoom in (D117). Never hidden at a name's own size.
   */
  hidden?: boolean
}

type Box = { x1: number; y1: number; x2: number; y2: number }
const overlaps = (a: Box, b: Box) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** Roughly how wide a name is at a font size. */
const textW = (name: string, size: number) => name.length * size * 0.58

export const iconLabelSize = (m: Pick<MapItem, 'h'>) => clamp(m.h * 0.28, 11, 22)
export const entryLabelSize = (m: Pick<MapItem, 'w' | 'h'>) =>
  clamp((Math.min(m.w, m.h) / 2) * 0.55, 11, 20)
export const areaLabelSize = (m: Pick<MapItem, 'w' | 'h'>) =>
  clamp(Math.min(m.w, m.h) * 0.12, 12, 40)
export const lineLabelSize = (width: number) => clamp(width * 1.4 + 6, 11, 20)

/**
 * Names stay readable when the map is zoomed out (M11, D92): at least this many pixels on
 * screen, growing to at most three times their own size. The map sets `--name-min` (this, in
 * map units, for its zoom); a picture of the map sets it to 0 so names keep their size.
 */
export const NAME_MIN_PX = 11

export function nameStyle(size: number, halo = 0.28): CSSProperties {
  return {
    fontFamily: 'var(--font-sans)',
    fontSize: `clamp(${size}px, var(--name-min, 0px), ${size * 3}px)`,
    strokeWidth: `${halo}em`,
  }
}

/** A point a fraction t along a polyline, with the line's total length. */
function along(points: ReadonlyArray<[number, number]>, t: number): [number, number] {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])
    seg.push(d)
    total += d
  }
  let want = total * t
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i]! || i === seg.length - 1) {
      const k = seg[i]! ? Math.min(1, want / seg[i]!) : 0
      const [ax, ay] = points[i]!
      const [bx, by] = points[i + 1]!
      return [ax + (bx - ax) * k, ay + (by - ay) * k]
    }
    want -= seg[i]!
  }
  return points[0]!
}

function lineLength(points: ReadonlyArray<[number, number]>) {
  let total = 0
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])
  return total
}

export function planLabels(
  items: readonly MapItem[],
  nameOf: (m: MapItem) => string,
  widthOf: (m: MapItem) => number,
  /** The smallest a name draws, in map units, at this zoom (`--name-min`); 0 for its own size. */
  nameMin = 0,
): Map<ID, LabelSpot> {
  const plan = new Map<ID, LabelSpot>()
  /** The size a name actually draws at (see nameStyle), and whether it grew to get there. */
  const drawn = (size: number) => ({
    size: clamp(nameMin, size, size * 3),
    grown: nameMin > size,
  })
  const taken: Box[] = []
  const rank = (m: MapItem) =>
    m.kind === 'text'
      ? 0
      : m.kind === 'area'
        ? 1
        : m.kind === 'entry'
          ? 2
          : m.kind === 'icon'
            ? 3
            : 4
  const named = items.filter((m) => m.kind === 'text' || (!m.hideLabel && nameOf(m)))
  for (const m of [...named].sort((a, b) => rank(a) - rank(b))) {
    const name = nameOf(m) || 'Label'
    if (m.kind === 'text') {
      taken.push({ x1: m.x - m.w / 2, y1: m.y - m.h / 2, x2: m.x + m.w / 2, y2: m.y + m.h / 2 })
    } else if (m.kind === 'area') {
      const { size } = drawn(areaLabelSize(m))
      const w = textW(name, size) * 1.12
      taken.push({ x1: m.x - w / 2, y1: m.y - size * 0.6, x2: m.x + w / 2, y2: m.y + size * 0.6 })
    } else if (m.kind === 'icon' || m.kind === 'entry') {
      const { size, grown } = drawn(m.kind === 'entry' ? entryLabelSize(m) : iconLabelSize(m))
      const half = m.kind === 'entry' ? Math.min(m.w, m.h) / 2 : m.h / 2
      const w = textW(name, size)
      const below = {
        x1: m.x - w / 2,
        y1: m.y + half + size * 0.15,
        x2: m.x + w / 2,
        y2: m.y + half + size * 1.3,
      }
      const above = {
        x1: m.x - w / 2,
        y1: m.y - half - size * 1.3,
        x2: m.x + w / 2,
        y2: m.y - half - size * 0.15,
      }
      const belowTaken = taken.some((b) => overlaps(b, below))
      const aboveTaken = taken.some((b) => overlaps(b, above))
      if (grown && belowTaken && aboveTaken) {
        plan.set(m.id, { hidden: true })
        continue
      }
      const useAbove = belowTaken && !aboveTaken
      taken.push(useAbove ? above : below)
      if (useAbove) plan.set(m.id, { above: true })
    } else if (m.kind === 'path' && m.points && m.points.length > 1) {
      const { size, grown } = drawn(lineLabelSize(widthOf(m)))
      const len = lineLength(m.points)
      const half = len ? Math.min(0.5, textW(name, size) / 2 / len) : 0.5
      const boxAt = (t: number): Box => {
        const xs: number[] = []
        const ys: number[] = []
        for (let k = 0; k <= 4; k++) {
          const [x, y] = along(m.points!, clamp(t - half + (k / 4) * half * 2, 0, 1))
          xs.push(x)
          ys.push(y)
        }
        const pad = size * 0.7 + widthOf(m) / 2
        return {
          x1: Math.min(...xs) - pad,
          y1: Math.min(...ys) - pad,
          x2: Math.max(...xs) + pad,
          y2: Math.max(...ys) + pad,
        }
      }
      const tries = [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85].filter(
        (t) => t - half >= 0 && t + half <= 1,
      )
      const clear = tries.find((c) => !taken.some((b) => overlaps(b, boxAt(c))))
      if (clear === undefined && grown) {
        plan.set(m.id, { hidden: true })
        continue
      }
      const t = clear ?? 0.5
      taken.push(boxAt(t))
      if (t !== 0.5) plan.set(m.id, { offset: Math.round(t * 100) })
    }
  }
  return plan
}
