/**
 * The drawn map's library (D61): icons in one consistent line style — the
 * app's own icon set, plus a few terrain shapes drawn the same way (hills,
 * cliffs, valleys, dunes, caves, islands, ruins, tunnels, stairs). Every one
 * can be recoloured, resized, turned and labelled on the map.
 */
import {
  Anchor,
  Armchair,
  Bath,
  Bed,
  Bridge,
  Building,
  Building2,
  Castle,
  Church,
  Circle,
  Crown,
  DoorOpen,
  EyeOff,
  Factory,
  Flag,
  Flower2,
  Gem,
  Hospital,
  Hotel,
  House,
  Lamp,
  Landmark,
  Library,
  Lighthouse,
  MapPin,
  Mountain,
  MountainSnow,
  Plane,
  Route,
  School,
  Ship,
  Signpost,
  Skull,
  Sofa,
  Star,
  Store,
  Swords,
  Tent,
  TowerControl,
  TrainFront,
  TrainTrack,
  TreeDeciduous,
  TreePalm,
  TreePine,
  Trees,
  TriangleAlert,
  Users,
  UtensilsCrossed,
  Warehouse,
  Waves,
  Wheat,
  type LucideIcon,
} from 'lucide-react'
import type { SVGProps } from 'react'

export type AssetCategory = 'buildings' | 'terrain' | 'infrastructure' | 'markers' | 'interior'

export const CATEGORIES: Array<{ key: AssetCategory; label: string }> = [
  { key: 'buildings', label: 'Buildings' },
  { key: 'terrain', label: 'Geography' },
  { key: 'infrastructure', label: 'Roads & travel' },
  { key: 'markers', label: 'Markers' },
  { key: 'interior', label: 'Inside' },
]

/** A shape drawn in the same 24×24, 2-px round line style as the icon set. */
type Custom = { d: string }

export interface Asset {
  key: string
  label: string
  category: AssetCategory
  icon: LucideIcon | Custom
  /** Starting colour and size (map units). */
  color: string
  size: number
}

const C = {
  building: '#b8693a',
  civic: '#8a5fb0',
  green: '#3f8f5a',
  forest: '#2f7a4a',
  stone: '#7d7163',
  snow: '#6f8aa6',
  water: '#2f7fc1',
  sand: '#c2933a',
  road: '#6d7480',
  marker: '#c4416f',
  danger: '#c0392b',
  gold: '#b8902a',
  inside: '#8c7a63',
}

const custom = {
  ruins: { d: 'M3 20h18M5 20V9h3v4M10 20v-6h3v2M15 20V7h3v3M18 13v7' },
  hills: { d: 'M2 18c3-6 6-6 9 0M9 18c3-8 8-8 13 0' },
  cliff: { d: 'M3 20h7V8l4-3 3 4h4M10 12h3M10 16h2' },
  valley: { d: 'M2 6l7 10 3-3 3 3 7-10M6 20h12' },
  desert: { d: 'M2 17c3-3 6-3 9 0s6 3 11 0M5 12c2-2 4-2 6 0M15 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0' },
  cave: { d: 'M3 20c0-8 4-14 9-14s9 6 9 14M8 20c0-4 2-7 4-7s4 3 4 7M3 20h18' },
  island: {
    d: 'M4 16c2-2 5-3 8-3s6 1 8 3M2 19c2 1 4 1 6 0s4-1 6 0 4 1 8 0M12 13V6M12 6c-2-2-5-1-6 1M12 6c2-2 5-1 6 1',
  },
  lake: { d: 'M4 13c0-4 4-7 8-7s8 3 8 7-4 6-8 6-8-2-8-6zM8 13c1-1 2-1 3 0s2 1 3 0' },
  tunnel: { d: 'M3 20V12a9 9 0 0 1 18 0v8M7 20v-7a5 5 0 0 1 10 0v7M3 20h18' },
  stairs: { d: 'M4 20h4v-4h4v-4h4V8h4V4' },
  border: { d: 'M3 12h3M9 12h3M15 12h3M21 12h0M6 8v8M18 8v8' },
}

export const ASSETS: Asset[] = [
  // Buildings and structures
  { key: 'house', label: 'House', category: 'buildings', icon: House, color: C.building, size: 48 },
  {
    key: 'apartments',
    label: 'Apartments',
    category: 'buildings',
    icon: Building2,
    color: C.building,
    size: 52,
  },
  {
    key: 'building',
    label: 'Building',
    category: 'buildings',
    icon: Building,
    color: C.building,
    size: 52,
  },
  { key: 'shop', label: 'Shop', category: 'buildings', icon: Store, color: C.building, size: 48 },
  { key: 'inn', label: 'Inn', category: 'buildings', icon: Hotel, color: C.building, size: 48 },
  { key: 'school', label: 'School', category: 'buildings', icon: School, color: C.civic, size: 52 },
  {
    key: 'hospital',
    label: 'Hospital',
    category: 'buildings',
    icon: Hospital,
    color: C.danger,
    size: 52,
  },
  { key: 'church', label: 'Church', category: 'buildings', icon: Church, color: C.civic, size: 52 },
  {
    key: 'library',
    label: 'Library',
    category: 'buildings',
    icon: Library,
    color: C.civic,
    size: 48,
  },
  { key: 'castle', label: 'Castle', category: 'buildings', icon: Castle, color: C.stone, size: 64 },
  {
    key: 'tower',
    label: 'Tower',
    category: 'buildings',
    icon: TowerControl,
    color: C.stone,
    size: 56,
  },
  {
    key: 'lighthouse',
    label: 'Lighthouse',
    category: 'buildings',
    icon: Lighthouse,
    color: C.danger,
    size: 56,
  },
  { key: 'farm', label: 'Farm', category: 'buildings', icon: Wheat, color: C.sand, size: 48 },
  {
    key: 'warehouse',
    label: 'Warehouse',
    category: 'buildings',
    icon: Warehouse,
    color: C.building,
    size: 52,
  },
  {
    key: 'factory',
    label: 'Factory',
    category: 'buildings',
    icon: Factory,
    color: C.road,
    size: 56,
  },
  {
    key: 'landmark',
    label: 'Monument',
    category: 'buildings',
    icon: Landmark,
    color: C.stone,
    size: 56,
  },
  {
    key: 'ruins',
    label: 'Ruins',
    category: 'buildings',
    icon: custom.ruins,
    color: C.stone,
    size: 56,
  },
  { key: 'camp', label: 'Camp', category: 'buildings', icon: Tent, color: C.building, size: 44 },
  // Geography and terrain
  {
    key: 'mountain',
    label: 'Mountain',
    category: 'terrain',
    icon: Mountain,
    color: C.stone,
    size: 72,
  },
  {
    key: 'peak',
    label: 'Snowy peak',
    category: 'terrain',
    icon: MountainSnow,
    color: C.snow,
    size: 72,
  },
  {
    key: 'hills',
    label: 'Hills',
    category: 'terrain',
    icon: custom.hills,
    color: C.green,
    size: 64,
  },
  { key: 'forest', label: 'Forest', category: 'terrain', icon: Trees, color: C.forest, size: 64 },
  {
    key: 'tree',
    label: 'Tree',
    category: 'terrain',
    icon: TreeDeciduous,
    color: C.green,
    size: 40,
  },
  { key: 'pine', label: 'Pine', category: 'terrain', icon: TreePine, color: C.forest, size: 40 },
  { key: 'palm', label: 'Palm', category: 'terrain', icon: TreePalm, color: C.green, size: 40 },
  { key: 'field', label: 'Fields', category: 'terrain', icon: Wheat, color: C.sand, size: 48 },
  {
    key: 'flowers',
    label: 'Meadow',
    category: 'terrain',
    icon: Flower2,
    color: C.marker,
    size: 36,
  },
  { key: 'lake', label: 'Lake', category: 'terrain', icon: custom.lake, color: C.water, size: 64 },
  { key: 'sea', label: 'Sea / ocean', category: 'terrain', icon: Waves, color: C.water, size: 72 },
  {
    key: 'island',
    label: 'Island',
    category: 'terrain',
    icon: custom.island,
    color: C.green,
    size: 64,
  },
  {
    key: 'cliff',
    label: 'Cliff',
    category: 'terrain',
    icon: custom.cliff,
    color: C.stone,
    size: 60,
  },
  {
    key: 'valley',
    label: 'Valley',
    category: 'terrain',
    icon: custom.valley,
    color: C.green,
    size: 64,
  },
  {
    key: 'desert',
    label: 'Desert',
    category: 'terrain',
    icon: custom.desert,
    color: C.sand,
    size: 64,
  },
  { key: 'cave', label: 'Cave', category: 'terrain', icon: custom.cave, color: C.stone, size: 52 },
  // Roads and travel (drawn roads and rivers come with the line tools)
  {
    key: 'crossroads',
    label: 'Crossroads',
    category: 'infrastructure',
    icon: Route,
    color: C.road,
    size: 44,
  },
  {
    key: 'signpost',
    label: 'Signpost',
    category: 'infrastructure',
    icon: Signpost,
    color: C.road,
    size: 40,
  },
  {
    key: 'railway',
    label: 'Railway',
    category: 'infrastructure',
    icon: TrainTrack,
    color: C.road,
    size: 48,
  },
  {
    key: 'station',
    label: 'Station',
    category: 'infrastructure',
    icon: TrainFront,
    color: C.road,
    size: 48,
  },
  {
    key: 'bridge',
    label: 'Bridge',
    category: 'infrastructure',
    icon: Bridge,
    color: C.stone,
    size: 56,
  },
  {
    key: 'tunnel',
    label: 'Tunnel',
    category: 'infrastructure',
    icon: custom.tunnel,
    color: C.stone,
    size: 48,
  },
  {
    key: 'dock',
    label: 'Dock',
    category: 'infrastructure',
    icon: Anchor,
    color: C.water,
    size: 44,
  },
  {
    key: 'harbour',
    label: 'Harbour',
    category: 'infrastructure',
    icon: Ship,
    color: C.water,
    size: 52,
  },
  {
    key: 'airport',
    label: 'Airport',
    category: 'infrastructure',
    icon: Plane,
    color: C.road,
    size: 52,
  },
  // Markers
  {
    key: 'pin',
    label: 'Point of interest',
    category: 'markers',
    icon: MapPin,
    color: C.marker,
    size: 40,
  },
  {
    key: 'star',
    label: 'Important place',
    category: 'markers',
    icon: Star,
    color: C.gold,
    size: 40,
  },
  { key: 'flag', label: 'Flag', category: 'markers', icon: Flag, color: C.marker, size: 40 },
  {
    key: 'meeting',
    label: 'Meeting place',
    category: 'markers',
    icon: Users,
    color: C.civic,
    size: 40,
  },
  {
    key: 'hidden',
    label: 'Hidden place',
    category: 'markers',
    icon: EyeOff,
    color: C.stone,
    size: 40,
  },
  {
    key: 'danger',
    label: 'Danger',
    category: 'markers',
    icon: TriangleAlert,
    color: C.danger,
    size: 40,
  },
  { key: 'death', label: 'Deadly', category: 'markers', icon: Skull, color: C.danger, size: 40 },
  { key: 'battle', label: 'Battle', category: 'markers', icon: Swords, color: C.danger, size: 44 },
  { key: 'treasure', label: 'Treasure', category: 'markers', icon: Gem, color: C.gold, size: 40 },
  { key: 'capital', label: 'Capital', category: 'markers', icon: Crown, color: C.gold, size: 44 },
  {
    key: 'border',
    label: 'Border post',
    category: 'markers',
    icon: custom.border,
    color: C.marker,
    size: 44,
  },
  {
    key: 'dot',
    label: 'Custom marker',
    category: 'markers',
    icon: Circle,
    color: C.marker,
    size: 28,
  },
  // Inside (floor plans)
  { key: 'door', label: 'Door', category: 'interior', icon: DoorOpen, color: C.inside, size: 36 },
  {
    key: 'stairs',
    label: 'Stairs',
    category: 'interior',
    icon: custom.stairs,
    color: C.inside,
    size: 40,
  },
  { key: 'bed', label: 'Bed', category: 'interior', icon: Bed, color: C.inside, size: 40 },
  { key: 'sofa', label: 'Sofa', category: 'interior', icon: Sofa, color: C.inside, size: 40 },
  { key: 'chair', label: 'Chair', category: 'interior', icon: Armchair, color: C.inside, size: 32 },
  {
    key: 'table',
    label: 'Kitchen',
    category: 'interior',
    icon: UtensilsCrossed,
    color: C.inside,
    size: 36,
  },
  { key: 'bath', label: 'Bath', category: 'interior', icon: Bath, color: C.inside, size: 40 },
  { key: 'lamp', label: 'Lamp', category: 'interior', icon: Lamp, color: C.inside, size: 32 },
]

const BY_KEY = new Map(ASSETS.map((a) => [a.key, a]))
export const assetOf = (key: string | undefined) => (key ? BY_KEY.get(key) : undefined)

/**
 * An asset drawn inside the map's SVG, centred in a box of `size` (map units).
 * `strokeWidth` stays 2 in the icon's own 24-unit grid, so lines thicken as it grows.
 */
export function AssetGlyph({
  asset,
  size,
  color,
  knockout,
  ...rest
}: {
  asset: Asset
  size: number
  color: string
  /** A soft edge of this colour behind the lines, so roads and rivers underneath don't run through it. */
  knockout?: string
} & Omit<SVGProps<SVGSVGElement>, 'color'>) {
  // Lines stay about the same weight on the map whatever the size (2 in the
  // 24-unit grid at the usual size, thinner in that grid as the icon grows).
  const strokeWidth = Math.max(0.6, Math.min(2.4, (2 * 48) / Math.max(1, size)))
  const draw = (stroke: string, width: number, key?: string) => {
    const props = {
      x: -size / 2,
      y: -size / 2,
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke,
      strokeWidth: width,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
      ...rest,
    }
    if ('d' in asset.icon)
      return (
        <svg key={key} {...props}>
          <path d={asset.icon.d} />
        </svg>
      )
    const Icon = asset.icon
    return <Icon key={key} {...props} size={size} color={stroke} absoluteStrokeWidth={false} />
  }
  if (!knockout) return draw(color, strokeWidth)
  return (
    <>
      {draw(knockout, strokeWidth * 3.2, 'k')}
      {draw(color, strokeWidth, 'c')}
    </>
  )
}

/** The same glyph for the library (outside a map), at a plain pixel size. */
export function AssetIcon({ asset, size = 22 }: { asset: Asset; size?: number }) {
  if ('d' in asset.icon) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={asset.color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={asset.icon.d} />
      </svg>
    )
  }
  const Icon = asset.icon
  return <Icon size={size} color={asset.color} aria-hidden="true" />
}
