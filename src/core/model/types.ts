/**
 * The core data model. Every record is plain JSON-serialisable data so it can be
 * stored, exported, imported and (one day) synced without translation.
 *
 * Conventions (see docs/DECISIONS.md D8):
 *  - `id` is a ULID. Timestamps are milliseconds since 1970 (Date.now()).
 *  - Soft delete: `deletedAt` is set instead of removing the record.
 *  - Every record except a Space carries `spaceId`, so a whole space loads in one query.
 */

export type ID = string

export interface Meta {
  id: ID
  createdAt: number
  updatedAt: number
  deletedAt?: number
}

/** Category colours from the design tokens (--color-cat-*). */
export const CAT_COLORS = ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'rose'] as const
export type CatColor = (typeof CAT_COLORS)[number]

/* ------------------------------------------------------------------ */
/* Containers                                                          */
/* ------------------------------------------------------------------ */

/**
 * A Space is a shared canon (called a "Universe" in the original spec).
 * The kind only decides which presets and which story-specific tools appear.
 */
export type SpaceKind = 'story' | 'planning' | 'research'

export interface Space extends Meta {
  title: string
  kind: SpaceKind
  description: string
  color: CatColor
}

export type ProjectKind =
  'novel' | 'short-story' | 'screenplay' | 'comic' | 'film' | 'series' | 'game' | 'plan' | 'other'

/** A single work inside a space. References space entities, owns its own. */
export interface Project extends Meta {
  spaceId: ID
  title: string
  kind: ProjectKind
  description: string
}

/* ------------------------------------------------------------------ */
/* Entities and their types                                            */
/* ------------------------------------------------------------------ */

export const FIELD_KINDS = [
  'text', // single line
  'longText', // multi-line rich text (TipTap JSON) — plain string until the editor lands
  'number',
  'date', // fictional or real date: { sort: number, label: string }
  'tags',
  'select',
  'checkbox',
  'url',
  'entityRef', // stored as Links with this field's id (never duplicated here)
] as const
export type FieldKind = (typeof FIELD_KINDS)[number]

/** A field definition on an entity type — the template new entries start from. */
export interface FieldDef {
  id: ID
  label: string
  kind: FieldKind
  options?: string[] // for select
}

/** A field on a specific entity. Users can add, remove, rename and reorder freely. */
export interface Field {
  id: ID
  label: string
  kind: FieldKind
  value: FieldValue
  options?: string[]
}

export interface FictionalDate {
  /** Sortable position on the timeline (calendar-defined units). */
  sort: number
  /** How the user wrote it, e.g. "3rd of Frostmoon, 412 AE". */
  label: string
}

export type FieldValue = string | number | boolean | string[] | FictionalDate | null

export interface EntityType extends Meta {
  spaceId: ID
  /** Stable key for built-in presets (e.g. "character"); absent for user-made types. */
  presetKey?: string
  name: string // "Character"
  pluralName: string // "Characters"
  icon: string // Lucide icon name
  color: CatColor
  fieldDefs: FieldDef[]
  order: number
}

export interface Entity extends Meta {
  spaceId: ID
  /** The space itself (shared canon) or a project inside it. */
  containerId: ID
  typeId: ID
  title: string
  summary: string
  fields: Field[]
  tags: string[]
  imageIds: ID[]
}

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

export interface Link extends Meta {
  spaceId: ID
  fromId: ID
  toId: ID
  /** e.g. "sister of", "lives at", "appears in". User-extensible. */
  kind: string
  directed: boolean
  notes: string
  /** Set when this link is the value of an entity-reference field. */
  fieldId?: ID
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

export interface RecordMap {
  spaces: Space
  projects: Project
  entityTypes: EntityType
  entities: Entity
  links: Link
}

export type TableName = keyof RecordMap

export const TABLES: readonly TableName[] = [
  'spaces',
  'projects',
  'entityTypes',
  'entities',
  'links',
] as const
