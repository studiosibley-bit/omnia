/**
 * An entry placed on a drawn map (D63): a round marker with its portrait (or
 * its kind's icon), ringed in its kind's colour, with its name underneath. It
 * shows the entry by reference, so a renamed character is renamed here too.
 */
import { memo } from 'react'
import type { CatColor, Entity, EntityType, MapItem } from '../../core/model/types'
import { ENTITY_ICONS } from '../../ui/icons'
import { useImageUrl } from '../../ui/ImageSlot'
import { nameStyle } from './labels'

/** Category colours as fixed paint: a map looks the same in light and dark themes. */
export const CAT_PAINT: Record<CatColor, string> = {
  violet: '#5a48d6',
  blue: '#1f63b0',
  teal: '#0f7a72',
  green: '#1f7a45',
  amber: '#8a6400',
  orange: '#b0500f',
  rose: '#b8325e',
}

export const EntryShape = memo(function EntryShape({
  m,
  entity,
  type,
  ink,
  halo,
  labels,
  locked,
  part,
  labelAbove,
}: {
  m: MapItem
  entity: Entity | undefined
  type: EntityType | undefined
  ink: string
  halo: string
  labels: boolean
  locked: boolean
  part: 'shape' | 'label'
  /** The name sits above (when below is taken by another name). */
  labelAbove?: boolean
}) {
  const gone = !entity || !!entity.deletedAt
  const url = useImageUrl(gone ? null : entity.imageIds[0])
  const r = Math.min(m.w, m.h) / 2
  const ring = m.color ?? (type ? CAT_PAINT[type.color] : ink)
  const name = m.label || (gone ? 'Deleted entry' : entity.title || 'Untitled')
  const labelSize = Math.max(11, Math.min(20, r * 0.55))

  if (part === 'label') {
    if (!labels || m.hideLabel) return null
    return (
      <g data-item={m.id} data-locked={locked || undefined}>
        <text
          x={m.x}
          y={labelAbove ? m.y - r - labelSize * 0.45 : m.y + r + labelSize * 0.3}
          dominantBaseline={labelAbove ? undefined : 'hanging'}
          textAnchor="middle"
          fontWeight={600}
          fontStyle={gone ? 'italic' : undefined}
          fill={ink}
          opacity={gone ? 0.6 : 1}
          stroke={halo}
          paintOrder="stroke"
          style={nameStyle(labelSize)}
        >
          {name}
        </text>
      </g>
    )
  }

  const Icon = (type && ENTITY_ICONS[type.icon]) || ENTITY_ICONS.StickyNote
  const clip = `clip-${m.id}`
  return (
    <g data-item={m.id} data-locked={locked || undefined} opacity={gone ? 0.55 : 1}>
      <circle cx={m.x} cy={m.y} r={r + Math.max(2, r * 0.12)} fill={halo} />
      {url ? (
        <>
          <clipPath id={clip}>
            <circle cx={m.x} cy={m.y} r={r} />
          </clipPath>
          <image
            href={url}
            x={m.x - r}
            y={m.y - r}
            width={r * 2}
            height={r * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
          />
        </>
      ) : (
        <>
          <circle cx={m.x} cy={m.y} r={r} fill={ring} fillOpacity={0.14} />
          {Icon && (
            <Icon
              x={m.x - r * 0.55}
              y={m.y - r * 0.55}
              width={r * 1.1}
              height={r * 1.1}
              color={ring}
              strokeWidth={2}
            />
          )}
        </>
      )}
      <circle
        cx={m.x}
        cy={m.y}
        r={r}
        fill="none"
        stroke={ring}
        strokeWidth={Math.max(2, r * 0.1)}
        strokeDasharray={gone ? `${r * 0.3} ${r * 0.2}` : undefined}
      />
    </g>
  )
})
