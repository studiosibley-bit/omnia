/**
 * How each kind of drawn map looks (D61): its ground, its ink (labels and
 * default lines), and an optional grid. A map keeps its own colours whatever
 * the app's theme — like a picture — so it looks the same everywhere.
 */
import type { AtlasLook } from '../../core/model/types'

export interface LookStyle {
  ground: string
  ink: string
  /** Soft background for labels so they read over anything. */
  halo: string
  grid?: { size: number; color: string }
  /** A faint pattern drawn over the ground. */
  texture?: 'paper' | 'dots'
}

export const LOOKS: Record<AtlasLook, LookStyle> = {
  illustrated: { ground: '#ece0c3', ink: '#4f3f2c', halo: '#f4ead4', texture: 'paper' },
  minimal: { ground: '#f5f5f2', ink: '#2f3237', halo: '#ffffff' },
  town: {
    ground: '#e8e5de',
    ink: '#34322e',
    halo: '#f2f0ea',
    grid: { size: 40, color: 'rgba(60, 55, 45, 0.08)' },
  },
  region: { ground: '#e2e8d3', ink: '#33402e', halo: '#eef2e3', texture: 'dots' },
  floorplan: {
    ground: '#f2f6fb',
    ink: '#24364d',
    halo: '#ffffff',
    grid: { size: 20, color: 'rgba(40, 90, 160, 0.12)' },
  },
  world: { ground: '#b9d2e6', ink: '#1f3550', halo: '#d6e5f1', texture: 'dots' },
}

/**
 * What the library shows first for each look (M7, D92): a floor plan leads with walls, rooms
 * and what's inside; a town with buildings and streets; other maps with the land. Nothing is
 * hidden: the rest follows in the usual order.
 */
export type LibrarySection =
  'lines' | 'areas' | 'buildings' | 'terrain' | 'infrastructure' | 'markers' | 'interior'

const USUAL: LibrarySection[] = [
  'lines',
  'areas',
  'buildings',
  'terrain',
  'infrastructure',
  'markers',
  'interior',
]

const LEADS: Partial<Record<AtlasLook, { sections: LibrarySection[]; first: string[] }>> = {
  floorplan: {
    sections: ['interior', 'areas', 'lines', 'markers'],
    first: ['area:room', 'line:wall'],
  },
  town: {
    sections: ['buildings', 'lines', 'areas', 'infrastructure'],
    first: ['line:street', 'line:road', 'area:district'],
  },
}

export function libraryOrder(look: AtlasLook): { sections: LibrarySection[]; first: string[] } {
  const lead = LEADS[look]
  if (!lead) return { sections: USUAL, first: [] }
  return {
    sections: [...lead.sections, ...USUAL.filter((s) => !lead.sections.includes(s))],
    first: lead.first,
  }
}

/** A list with the look's leading items first, the rest in their usual order. */
export function leadWith<T extends { key: string }>(list: readonly T[], first: string[]): T[] {
  const rank = (t: T) => (first.includes(t.key) ? first.indexOf(t.key) : first.length)
  return [...list].sort((a, b) => rank(a) - rank(b))
}
