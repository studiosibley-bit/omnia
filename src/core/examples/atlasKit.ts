/** Putting things on a drawn map, for the examples (D101). */
import { addItems, updateAtlas, withBox, type NewItem } from '../atlas'
import type { SpaceDoc } from '../doc'
import type { Entity, ID, MapItem } from '../model/types'
import type { OpContext } from '../ops'

/** The id of a map's layer, by name. */
export function layerOf(doc: SpaceDoc, mapId: ID, name: string): ID {
  const layer = doc.maps[mapId]?.atlas?.layers.find((l) => l.name === name)
  if (!layer) throw new Error(`No layer “${name}”`)
  return layer.id
}

export type Placed =
  | {
      kind: 'area' | 'path'
      asset: string
      layer: ID
      points: Array<[number, number]>
      label?: string
      color?: string
      fill?: string
      width?: number
      lineStyle?: MapItem['lineStyle']
      /** Round the corners off (the default, except for districts). */
      smooth?: boolean
    }
  | {
      kind: 'icon'
      asset: string
      layer: ID
      x: number
      y: number
      size: number
      color?: string
      label?: string
    }
  | { kind: 'entry'; entity: Entity; layer: ID; x: number; y: number; size: number; linkMapId?: ID }
  | { kind: 'text'; layer: ID; x: number; y: number; label: string; size: number }

function toItem(p: Placed): NewItem {
  const base = { layerId: p.layer, rotation: 0 }
  switch (p.kind) {
    case 'area':
    case 'path':
      return {
        ...base,
        kind: p.kind,
        asset: p.asset,
        ...withBox(p.points),
        smooth: p.smooth ?? (p.kind === 'path' || p.asset !== 'area:district'),
        label: p.label ?? '',
        ...(p.color ? { color: p.color } : {}),
        ...(p.fill ? { fill: p.fill } : {}),
        ...(p.width ? { strokeWidth: p.width } : {}),
        ...(p.lineStyle ? { lineStyle: p.lineStyle } : {}),
      }
    case 'icon':
      return {
        ...base,
        kind: 'icon',
        asset: p.asset,
        x: p.x,
        y: p.y,
        w: p.size,
        h: p.size,
        label: p.label ?? '',
        ...(p.color ? { color: p.color } : {}),
      }
    case 'entry':
      return {
        ...base,
        kind: 'entry',
        entityId: p.entity.id,
        x: p.x,
        y: p.y,
        w: p.size,
        h: p.size,
        label: '',
        ...(p.linkMapId ? { linkMapId: p.linkMapId } : {}),
      }
    case 'text':
      return {
        ...base,
        kind: 'text',
        x: p.x,
        y: p.y,
        w: Math.max(40, p.label.length * p.size * 0.55),
        h: p.size,
        label: p.label,
      }
  }
}

export const atlasItem = {
  add: (doc: SpaceDoc, mapId: ID, items: Placed[], ctx: OpContext) =>
    addItems(doc, mapId, items.map(toItem), ctx).patches,
  describe: (doc: SpaceDoc, mapId: ID, description: string, ctx: OpContext) =>
    updateAtlas(doc, mapId, { description }, ctx),
}
