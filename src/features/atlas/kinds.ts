import type { MapItem } from '../../core/model/types'
import { assetOf } from './assets'
import { presetOf } from './strokes'

/** What kind of thing an object is: "Tower", "River", "Text label"… */
export function kindNameOf(m: MapItem): string {
  if (m.kind === 'text') return 'Text label'
  const stroke = m.kind === 'path' || m.kind === 'area' ? presetOf(m.asset) : undefined
  return (
    assetOf(m.asset)?.label ??
    stroke?.label ??
    (m.kind === 'area' ? 'Area' : m.kind === 'path' ? 'Line' : 'Object')
  )
}
