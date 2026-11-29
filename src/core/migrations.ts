import type { Entity, EntityType, ID, Space } from './model/types'
import { fromText } from './outline'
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

/**
 * v3: Notes, Ideas and Rules became outlines. Their main long-text field turns
 * into bullets (one per line, indentation kept) — no text is ever dropped.
 * Fields the user renamed are left alone; the outline page adds a fresh body.
 */
const V3_BODY: Record<string, string> = { note: 'body', idea: 'details', rule: 'how it works' }

export function upgradeTypeV3(type: EntityType): EntityType {
  const label = type.presetKey && V3_BODY[type.presetKey]
  if (!label) return type
  let changed = false
  const fieldDefs = type.fieldDefs.map((d) => {
    if (d.kind !== 'longText' || d.label.toLowerCase() !== label) return d
    changed = true
    return { ...d, kind: 'outline' as const, key: 'body' as const }
  })
  return changed ? { ...type, fieldDefs } : type
}

export function upgradeEntityV3(
  entity: Entity,
  type: EntityType | undefined,
  newId: () => ID,
): Entity {
  const label = type?.presetKey && V3_BODY[type.presetKey]
  if (!label) return entity
  let changed = false
  const fields = entity.fields.map((f) => {
    if (f.kind !== 'longText' || f.label.toLowerCase() !== label) return f
    changed = true
    const text = typeof f.value === 'string' ? f.value : ''
    return {
      ...f,
      kind: 'outline' as const,
      key: 'body' as const,
      value: { nodes: fromText(text, newId) },
    }
  })
  return changed ? { ...entity, fields } : entity
}
