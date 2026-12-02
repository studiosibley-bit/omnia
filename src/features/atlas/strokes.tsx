/**
 * Lines (roads, rivers, borders…) and areas (lakes, forests, seas…) on a
 * drawn map (D62): the kinds you can draw, and how they're painted.
 */
import { memo } from 'react'
import { pathD } from '../../core/atlas'
import type { MapItem } from '../../core/model/types'

export type LineStyle = NonNullable<MapItem['lineStyle']>

export interface StrokePreset {
  key: string
  kind: 'path' | 'area'
  label: string
  /** Line colour (lines) or outline colour (areas). */
  color: string
  /** Areas: fill colour. */
  fill?: string
  width: number
  style: LineStyle
  smooth: boolean
  /** Which default layer it goes on. */
  layer: string
  /** Areas: a faint texture over the fill. */
  pattern?: 'trees' | 'dots' | 'hatch' | 'reeds'
  /**
   * Areas drawn over everything (districts, zones): a faint tint you can see
   * through, grabbed by its edge so what's inside stays clickable.
   */
  seeThrough?: boolean
}

export const LINE_PRESETS: StrokePreset[] = [
  {
    key: 'line:road',
    kind: 'path',
    label: 'Road',
    color: '#8f7350',
    width: 8,
    style: 'double',
    smooth: true,
    layer: 'Roads & paths',
  },
  {
    key: 'line:path',
    kind: 'path',
    label: 'Path / trail',
    color: '#8a6a45',
    width: 3,
    style: 'dashed',
    smooth: true,
    layer: 'Roads & paths',
  },
  {
    key: 'line:street',
    kind: 'path',
    label: 'Street',
    color: '#7d7163',
    width: 6,
    style: 'solid',
    smooth: false,
    layer: 'Roads & paths',
  },
  {
    key: 'line:river',
    kind: 'path',
    label: 'River',
    color: '#4a86c5',
    width: 9,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
  },
  {
    key: 'line:stream',
    kind: 'path',
    label: 'Stream',
    color: '#5f9ad3',
    width: 3,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
  },
  {
    key: 'line:border',
    kind: 'path',
    label: 'Border',
    color: '#a2475e',
    width: 3,
    style: 'dashed',
    smooth: false,
    layer: 'Geography',
  },
  {
    key: 'line:wall',
    kind: 'path',
    label: 'Wall',
    color: '#5e564c',
    width: 5,
    style: 'solid',
    smooth: false,
    layer: 'Buildings',
  },
  {
    key: 'line:route',
    kind: 'path',
    label: 'Sea route',
    color: '#3f6f9f',
    width: 3,
    style: 'dotted',
    smooth: true,
    layer: 'Roads & paths',
  },
]

export const AREA_PRESETS: StrokePreset[] = [
  {
    key: 'area:land',
    kind: 'area',
    label: 'Land / island',
    color: '#8a7553',
    fill: '#eadfbf',
    width: 2,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
  },
  {
    key: 'area:sea',
    kind: 'area',
    label: 'Sea / ocean',
    color: '#4a7fb0',
    fill: '#8fb6d8',
    width: 1.5,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
  },
  {
    key: 'area:lake',
    kind: 'area',
    label: 'Lake',
    color: '#4a86c5',
    fill: '#a3c8e6',
    width: 2,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
  },
  {
    key: 'area:forest',
    kind: 'area',
    label: 'Forest',
    color: '#4f7a3f',
    fill: '#a3c48c',
    width: 2,
    style: 'solid',
    smooth: true,
    layer: 'Geography',
    pattern: 'trees',
  },
  {
    key: 'area:fields',
    kind: 'area',
    label: 'Fields',
    color: '#a58e3c',
    fill: '#e6d596',
    width: 1.5,
    style: 'solid',
    smooth: false,
    layer: 'Geography',
    pattern: 'hatch',
  },
  {
    key: 'area:desert',
    kind: 'area',
    label: 'Desert',
    color: '#b8925a',
    fill: '#efd8a6',
    width: 1.5,
    style: 'dashed',
    smooth: true,
    layer: 'Geography',
    pattern: 'dots',
  },
  {
    key: 'area:marsh',
    kind: 'area',
    label: 'Marsh',
    color: '#5d7b5a',
    fill: '#b5c9a8',
    width: 1.5,
    style: 'dashed',
    smooth: true,
    layer: 'Geography',
    pattern: 'reeds',
  },
  {
    key: 'area:district',
    kind: 'area',
    label: 'District / zone',
    color: '#8a5fb0',
    fill: '#ddd0ea',
    width: 2,
    style: 'dashed',
    smooth: false,
    layer: 'Zones',
    seeThrough: true,
  },
  {
    key: 'area:room',
    kind: 'area',
    label: 'Room / floor',
    color: '#5e564c',
    fill: '#f1ece2',
    width: 3,
    style: 'solid',
    smooth: false,
    layer: 'Buildings',
  },
]

export const STROKE_PRESETS = [...LINE_PRESETS, ...AREA_PRESETS]
const BY_KEY = new Map(STROKE_PRESETS.map((p) => [p.key, p]))
export const presetOf = (key?: string) => (key ? BY_KEY.get(key) : undefined)

export const LINE_STYLES: Array<{ key: LineStyle; label: string }> = [
  { key: 'solid', label: 'Solid' },
  { key: 'dashed', label: 'Dashed' },
  { key: 'dotted', label: 'Dotted' },
  { key: 'double', label: 'Double' },
]

/** Dash pattern for a style at a thickness. */
export function dashFor(style: LineStyle | undefined, w: number): string | undefined {
  if (style === 'dashed') return `${w * 3 + 4} ${w * 2 + 3}`
  if (style === 'dotted') return `0 ${w * 2 + 2}`
  return undefined
}

/** The textures areas can carry, defined once per map (in map units, so they scale with it). */
export function AreaPatterns({ prefix }: { prefix: string }) {
  const ink = 'rgba(40, 35, 25, 0.22)'
  return (
    <>
      <pattern id={`${prefix}-trees`} width="22" height="20" patternUnits="userSpaceOnUse">
        <path
          d="M6 13 L9 6 L12 13 Z M17 19 L20 12 L23 19 Z"
          fill="none"
          stroke={ink}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </pattern>
      <pattern id={`${prefix}-dots`} width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="1" fill={ink} />
        <circle cx="9" cy="9" r="0.8" fill={ink} />
      </pattern>
      <pattern
        id={`${prefix}-hatch`}
        width="10"
        height="10"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(35)"
      >
        <line x1="0" y1="0" x2="0" y2="10" stroke={ink} strokeWidth="1.2" />
      </pattern>
      <pattern id={`${prefix}-reeds`} width="18" height="14" patternUnits="userSpaceOnUse">
        <path
          d="M4 11 V6 M7 11 V4 M10 11 V7 M13 11 h-11"
          fill="none"
          stroke={ink}
          strokeWidth="1"
          strokeLinecap="round"
        />
      </pattern>
    </>
  )
}

/**
 * A line or area on the map. A wide invisible edge makes thin lines easy to
 * grab; a line's name runs along it, an area's sits in its middle.
 */
export const StrokeShape = memo(function StrokeShape({
  m,
  ink,
  halo,
  ground,
  labels,
  locked,
  patternPrefix,
  part,
  labelOffset,
}: {
  m: MapItem
  ink: string
  halo: string
  ground: string
  labels: boolean
  locked: boolean
  patternPrefix: string
  part: 'shape' | 'label'
  /** Lines: how far along (0–100) the name is centred; 50 unless that's taken. */
  labelOffset?: number
}) {
  const pts = m.points ?? []
  if (pts.length < 2) return null
  const area = m.kind === 'area'
  const preset = presetOf(m.asset)
  const color = m.color ?? preset?.color ?? ink
  const w = m.strokeWidth ?? preset?.width ?? 3
  const d = pathD(pts, !!m.smooth, area)
  const style = m.lineStyle ?? 'solid'
  const showLabel = labels && !m.hideLabel && !!m.label
  const labelId = `lbl-${m.id}`
  // Text along a line reads left to right, whichever way the line was drawn.
  const reversed = pts[0]![0] > pts[pts.length - 1]![0]
  const labelSize = area
    ? Math.max(12, Math.min(40, Math.min(m.w, m.h) * 0.12))
    : Math.max(11, Math.min(20, w * 1.4 + 6))

  if (part === 'label') {
    if (!showLabel) return null
    return (
      <g>
        {showLabel && !area && (
          <>
            <path
              id={labelId}
              d={pathD(reversed ? [...pts].reverse() : pts, !!m.smooth)}
              fill="none"
              stroke="none"
            />
            <text
              fontSize={labelSize}
              fontWeight={600}
              fill={ink}
              stroke={halo}
              strokeWidth={labelSize * 0.28}
              paintOrder="stroke"
              dy={-(w / 2 + labelSize * 0.35)}
              pointerEvents="none"
              style={{ fontFamily: 'var(--font-sans)' }}
            >
              <textPath
                href={`#${labelId}`}
                startOffset={`${reversed ? 100 - (labelOffset ?? 50) : (labelOffset ?? 50)}%`}
                textAnchor="middle"
              >
                {m.label}
              </textPath>
            </text>
          </>
        )}
        {showLabel && area && (
          <text
            x={m.x}
            y={m.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={labelSize}
            fontWeight={600}
            fontStyle="italic"
            letterSpacing={labelSize * 0.08}
            fill={ink}
            stroke={halo}
            strokeWidth={labelSize * 0.22}
            paintOrder="stroke"
            pointerEvents="none"
            style={{ fontFamily: 'var(--font-sans)' }}
          >
            {m.label}
          </text>
        )}
      </g>
    )
  }
  return (
    <g data-item={m.id} data-locked={locked || undefined}>
      {area && (
        <>
          <path
            d={d}
            fill={m.fill ?? preset?.fill ?? '#ddd'}
            fillOpacity={preset?.seeThrough ? 0.22 : 0.85}
            stroke="none"
            pointerEvents={preset?.seeThrough ? 'none' : undefined}
          />
          {preset?.pattern && (
            <path
              d={d}
              fill={`url(#${patternPrefix}-${preset.pattern})`}
              stroke="none"
              pointerEvents="none"
            />
          )}
        </>
      )}
      {/* Easy to grab: a wide transparent edge along the line. */}
      <path
        d={d}
        fill={area && !preset?.seeThrough ? 'transparent' : 'none'}
        stroke="transparent"
        strokeWidth={Math.max(w + 10, 14)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {w > 0 &&
        (style === 'double' ? (
          <>
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={w}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
            <path
              d={d}
              fill="none"
              stroke={ground}
              strokeWidth={Math.max(1, w * 0.5)}
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          </>
        ) : (
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={w}
            strokeDasharray={dashFor(style, w)}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
        ))}
    </g>
  )
})

/** A small sample of a line or area kind, for the library. */
export function PresetIcon({ preset, size = 22 }: { preset: StrokePreset; size?: number }) {
  const w = Math.max(1.5, Math.min(4, preset.width / 2.2))
  if (preset.kind === 'area') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
          d={pathD(
            [
              [4, 8],
              [11, 3],
              [20, 6],
              [21, 16],
              [12, 21],
              [3, 16],
            ],
            preset.smooth,
            true,
          )}
          fill={preset.fill}
          stroke={preset.color}
          strokeWidth={1.5}
          strokeDasharray={dashFor(preset.style, 1.2)}
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  const d = pathD(
    [
      [2, 18],
      [8, 9],
      [15, 15],
      [22, 5],
    ],
    preset.smooth,
  )
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={d}
        stroke={preset.color}
        strokeWidth={w}
        strokeDasharray={dashFor(preset.style, w * 0.6)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {preset.style === 'double' && (
        <path
          d={d}
          stroke="#ece6d6"
          strokeWidth={w * 0.45}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
