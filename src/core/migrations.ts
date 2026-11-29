import type { Entity, EntityType, Space } from './model/types'
import { findPreset } from './presets'

/*
 * Data upgrades for records saved by older versions of the app. Pure
 * functions, so they're tested directly and reused by both the database
 * migrations and (later) importing old export files.
 */

/**
 * v2: entry types gained `layout`, `listView` and field `key`s.
 * Preset types get their preset's choices; user-made types get the standard
 * layout. Field keys are matched by the preset field's original label.
 */
export function upgradeTypeV2(type: EntityType, space?: Pick<Space, 'kind'>): EntityType {
  const preset = type.presetKey ? findPreset(space?.kind, type.presetKey) : undefined
  const keyByLabel = new Map(
    (preset?.fields ?? []).filter((f) => f.key).map((f) => [f.label.toLowerCase(), f.key!]),
  )
  return {
    ...type,
    layout: type.layout ?? preset?.layout ?? 'standard',
    listView: type.listView ?? preset?.listView ?? 'gallery',
    ...(type.listOptions || !preset?.listOptions ? {} : { listOptions: { ...preset.listOptions } }),
    fieldDefs: type.fieldDefs.map((d) => {
      const key = d.key ?? keyByLabel.get(d.label.toLowerCase())
      return key ? { ...d, key } : d
    }),
  }
}

/** v2: an entry's fields pick up the key of the type field they were copied from (matched by label). */
export function upgradeEntityV2(entity: Entity, type: EntityType | undefined): Entity {
  if (!type) return entity
  const keyByLabel = new Map(
    type.fieldDefs.filter((d) => d.key).map((d) => [d.label.toLowerCase(), d.key!]),
  )
  let changed = false
  const fields = entity.fields.map((f) => {
    if (f.key) return f
    const key = keyByLabel.get(f.label.toLowerCase())
    if (!key) return f
    changed = true
    return { ...f, key }
  })
  return changed ? { ...entity, fields } : entity
}
