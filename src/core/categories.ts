/**
 * Categories of a type's entries (D43) — for characters, the Role choices:
 * Protagonist, Supporting, Antagonist, Minor… Edited once for the whole type;
 * every entry's Role choices follow, and renaming a category moves its
 * entries along with it. Nothing an entry holds is ever dropped.
 */
import { entitiesOfType, type SpaceDoc } from './doc'
import type { Entity, EntityType, FieldKey, ID } from './model/types'
import { OpError, type OpContext } from './ops'
import type { Patch } from './patch'

/** The category choices for a type (from its field with this key). */
export function typeCategories(type: EntityType | undefined, key: FieldKey = 'role'): string[] {
  return type?.fieldDefs.find((d) => d.key === key)?.options ?? []
}

/** An entry's category, or '' if it has none. */
export function categoryOf(entity: Entity, key: FieldKey = 'role'): string {
  const v = entity.fields.find((f) => f.key === key)?.value
  return typeof v === 'string' ? v : ''
}

/**
 * Set a type's categories. `renames` maps old names to new ones, so entries
 * in a renamed category move with it.
 */
export function setCategories(
  doc: SpaceDoc,
  typeId: ID,
  options: string[],
  renames: Record<string, string>,
  ctx: OpContext,
  key: FieldKey = 'role',
): Patch[] {
  const type = doc.entityTypes[typeId]
  if (!type) throw new OpError('Type not found')
  const clean = [...new Set(options.map((o) => o.trim()).filter(Boolean))]
  const at = ctx.now()
  const patches: Patch[] = []
  if (type.fieldDefs.some((d) => d.key === key)) {
    const after: EntityType = {
      ...type,
      fieldDefs: type.fieldDefs.map((d) => (d.key === key ? { ...d, options: clean } : d)),
      updatedAt: at,
    }
    patches.push({ table: 'entityTypes', id: type.id, before: type, after })
  }
  for (const e of entitiesOfType(doc, typeId)) {
    const field = e.fields.find((f) => f.key === key)
    if (!field) continue
    const value =
      typeof field.value === 'string' && renames[field.value] ? renames[field.value]! : field.value
    const after: Entity = {
      ...e,
      fields: e.fields.map((f) => (f.id === field.id ? { ...f, options: clean, value } : f)),
      updatedAt: value !== field.value ? at : e.updatedAt,
    }
    patches.push({ table: 'entities', id: e.id, before: e, after })
  }
  return patches
}
