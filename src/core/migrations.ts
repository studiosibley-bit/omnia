import type { Entity, EntityType, ID, Space } from './model/types'
import type { OpContext } from './ops'
import { presetToType } from './ops'
import { findPreset, LORE_KIND_OPTIONS, PRESETS, RETIRED_PRESETS } from './presets'
import { fromText } from './outline'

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

/**
 * v5: fewer, better types (docs/ENTRY-TYPES.md). In story spaces, Culture,
 * Religion, Species, Rule/System and Object entries move into one Lore type —
 * every field kept, with their old type recorded as the Lore kind. The old
 * types are retired (soft-deleted, never purged). Organization becomes Group.
 * Thin duplicate types are retired only if they hold no entries.
 *
 * Returns only the records that changed.
 */
export function consolidateV5(
  space: Space,
  types: EntityType[],
  entities: Entity[],
  ctx: OpContext,
): { types: EntityType[]; entities: Entity[] } {
  const at = ctx.now()
  const changedTypes = new Map<ID, EntityType>()
  const changedEntities: Entity[] = []
  const live = (t: EntityType) => t.deletedAt === undefined
  const hasEntries = (typeId: ID) =>
    entities.some((e) => e.typeId === typeId && e.deletedAt === undefined)

  if (space.kind === 'story') {
    const retired = types.filter(
      (t) => live(t) && t.presetKey && t.presetKey in RETIRED_PRESETS.intoLore,
    )
    if (retired.length > 0) {
      let lore = types.find((t) => live(t) && t.presetKey === 'lore')
      if (!lore) {
        const preset = PRESETS.story.find((p) => p.key === 'lore')!
        const order = Math.min(...retired.map((t) => t.order))
        lore = presetToType(preset, space.id, order, ctx)
        changedTypes.set(lore.id, lore)
      }
      const kindDef = lore.fieldDefs.find((d) => d.key === 'loreKind')
      for (const old of retired) {
        const kind = RETIRED_PRESETS.intoLore[old.presetKey!]!
        for (const e of entities) {
          if (e.typeId !== old.id) continue
          const hasKind = e.fields.some((f) => f.key === 'loreKind')
          const kindField = {
            id: ctx.newId(),
            label: kindDef?.label ?? 'Kind',
            kind: 'select' as const,
            key: 'loreKind' as const,
            options: [...LORE_KIND_OPTIONS],
            value: kind,
          }
          changedEntities.push({
            ...e,
            typeId: lore.id,
            fields: hasKind ? e.fields : [kindField, ...e.fields],
            // Keep the real edit time: an upgrade isn't an edit.
          })
        }
        changedTypes.set(old.id, { ...old, deletedAt: at, updatedAt: at })
      }
    }

    const org = types.find((t) => live(t) && t.presetKey === 'organization')
    if (org && org.name === 'Organization') {
      changedTypes.set(org.id, { ...org, name: 'Group', pluralName: 'Groups', updatedAt: at })
    }
    const notes = types.find((t) => live(t) && t.presetKey === 'note')
    if (notes && notes.pluralName === 'Notes & Research') {
      changedTypes.set(notes.id, { ...notes, pluralName: 'Notes', updatedAt: at })
    }
  }

  for (const [kind, key] of RETIRED_PRESETS.removeIfEmpty) {
    if (space.kind !== kind) continue
    for (const t of types) {
      if (live(t) && t.presetKey === key && !hasEntries(t.id)) {
        changedTypes.set(t.id, { ...t, deletedAt: at, updatedAt: at })
      }
    }
  }

  return { types: [...changedTypes.values()], entities: changedEntities }
}
