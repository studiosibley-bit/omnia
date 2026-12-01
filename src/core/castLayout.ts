/**
 * Where characters sit on the relationship map (D43).
 *  - focus: the chosen character in the centre, their connections in a ring.
 *  - network: everyone, spread by a small, repeatable force layout so friends
 *    cluster and strangers drift apart (the chosen character stays central).
 */
import type { ID } from './model/types'

export interface Point {
  x: number
  y: number
}

/**
 * `aspect` is the map's height ÷ width: the ring takes the map's shape, so a
 * tall, narrow map gets a tall oval and can be shown larger.
 */
export function focusLayout(center: ID, around: readonly ID[], aspect = 0.7): Map<ID, Point> {
  const out = new Map<ID, Point>([[center, { x: 0, y: 0 }]])
  const n = around.length
  // Every line between the centre card and a neighbour must be longer than
  // its label (DESIGN-SYSTEM §8): half the centre card + half a card + a
  // label ≈ 250 sideways, ≈ 200 up and down (cards are short).
  const rx = Math.max(250, n * 46)
  const ry = Math.max(200, n * 36, rx * Math.min(Math.max(aspect, 0.6), 1.6))
  around.forEach((id, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1)
    out.set(id, { x: Math.round(rx * Math.cos(a)), y: Math.round(ry * Math.sin(a)) })
  })
  return out
}

/**
 * Focus layout where neighbours that share a reason share one box (D44): each
 * slot is one card in the ring — a single neighbour, or a box listing several.
 * Taller boxes sit further out, so the line to them stays longer than its label.
 */
export function bundledFocusLayout(
  center: ID,
  slots: ReadonlyArray<{ key: string; size: number }>,
  aspect = 0.7,
): Map<string, Point> {
  const ring = focusLayout(
    center,
    slots.map((s) => s.key),
    aspect,
  )
  const out = new Map<string, Point>([[center, { x: 0, y: 0 }]])
  for (const slot of slots) {
    const p = ring.get(slot.key)!
    const k = Math.min(1 + 0.2 * (slot.size - 1), 1.8)
    out.set(slot.key, { x: Math.round(p.x * k), y: Math.round(p.y * k) })
  }
  return out
}

export function networkLayout(
  ids: readonly ID[],
  edges: ReadonlyArray<[ID, ID]>,
  pinned: ID | null = null,
): Map<ID, Point> {
  const n = ids.length
  const pos = new Map<ID, Point>()
  const radius = Math.max(220, n * 40)
  ids.forEach((id, i) => {
    const a = (2 * Math.PI * i) / Math.max(n, 1)
    pos.set(id, { x: radius * Math.cos(a), y: radius * Math.sin(a) })
  })
  if (pinned && pos.has(pinned)) pos.set(pinned, { x: 0, y: 0 })
  const ideal = 230
  // Fewer passes for a big cast (the work grows with the square of its size);
  // it settles well before 220 either way.
  const steps = n <= 120 ? 220 : Math.max(80, Math.round((220 * 120) / n))
  for (let step = 0; step < steps; step++) {
    const force = new Map<ID, Point>(ids.map((id) => [id, { x: 0, y: 0 }]))
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = pos.get(ids[i]!)!
        const b = pos.get(ids[j]!)!
        const dx = a.x - b.x || 0.01
        const dy = a.y - b.y || 0.01
        const d2 = dx * dx + dy * dy
        const d = Math.sqrt(d2)
        const push = (ideal * ideal) / d
        const fa = force.get(ids[i]!)!
        const fb = force.get(ids[j]!)!
        fa.x += (dx / d) * push
        fa.y += (dy / d) * push
        fb.x -= (dx / d) * push
        fb.y -= (dy / d) * push
      }
    }
    for (const [s, t] of edges) {
      const a = pos.get(s)
      const b = pos.get(t)
      if (!a || !b) continue
      const dx = a.x - b.x
      const dy = a.y - b.y
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01
      const pull = (d * d) / ideal
      force.get(s)!.x -= (dx / d) * pull
      force.get(s)!.y -= (dy / d) * pull
      force.get(t)!.x += (dx / d) * pull
      force.get(t)!.y += (dy / d) * pull
    }
    const temp = 40 * (1 - step / steps) + 2
    for (const id of ids) {
      if (id === pinned) continue
      const f = force.get(id)!
      // A pull to the middle keeps loners (nothing connected) close by.
      const p = pos.get(id)!
      f.x -= p.x * 0.1
      f.y -= p.y * 0.1
      const len = Math.sqrt(f.x * f.x + f.y * f.y) || 1
      p.x += (f.x / len) * Math.min(len, temp)
      p.y += (f.y / len) * Math.min(len, temp)
    }
  }
  return new Map([...pos].map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]))
}
