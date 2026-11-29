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
  /** Cover photo; when absent a tinted cover in `color` is shown. */
  coverImageId?: ID | null
}

/**
 * An uploaded picture. Stored separately from the space's data (it can be
 * large) and loaded only when shown. Bytes are kept as an ArrayBuffer, which
 * every browser engine stores reliably.
 */
export interface ImageRecord {
  id: ID
  spaceId: ID
  data: ArrayBuffer
  mime: string
  width: number
  height: number
  createdAt: number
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
  'outline', // nested bullets (Workflowy-style): { nodes: OutlineNode[] }
] as const
export type FieldKind = (typeof FIELD_KINDS)[number]

/** A field definition on an entity type — the template new entries start from. */
/**
 * A field's role, independent of its label. Layouts use keys to find e.g. the
 * "done" checkbox or the "part of" link even after the user renames the field.
 */
export const FIELD_KEYS = [
  'role',
  'status',
  'stage',
  'done',
  'due',
  'date',
  'priority',
  'project',
  'partOf',
  'where',
  'leader',
  'owner',
  'author',
  'link',
  'body', // the main outline of a Note, Idea or Rule
  'loreKind', // Culture, Religion, Species… (decides Lore's guided questions)
  'log', // a Person's dated conversation log (outline nodes with `at`)
  'followUps', // a Person's "ask next time" checklist
  'quotes', // a Source's quotes and highlights
] as const
export type FieldKey = (typeof FIELD_KEYS)[number]

export interface FieldDef {
  id: ID
  label: string
  kind: FieldKind
  options?: string[] // for select
  key?: FieldKey
}

/** A field on a specific entity. Users can add, remove, rename and reorder freely. */
export interface Field {
  id: ID
  label: string
  kind: FieldKind
  value: FieldValue
  options?: string[]
  key?: FieldKey
}

export interface FictionalDate {
  /** Sortable position on the timeline (calendar-defined units). */
  sort: number
  /** How the user wrote it, e.g. "3rd of Frostmoon, 412 AE". */
  label: string
  /** For real calendar dates (planning, research): YYYY-MM-DD. `sort` is then a day number. */
  iso?: string
}

/** One bullet. Text is plain for now; rich text arrives in step 1.7. */
export interface OutlineNode {
  id: ID
  text: string
  children: OutlineNode[]
  collapsed?: boolean
  done?: boolean
  /** When it was written (conversation logs). */
  at?: number
  /** Where it came from, e.g. "p. 42" (quotes). */
  cite?: string
}

export interface Outline {
  nodes: OutlineNode[]
}

/** A saved copy of a whole space (a `.storyworld` zip) kept on this computer. */
export interface SnapshotRecord {
  id: ID
  spaceId: ID
  createdAt: number
  /** 'auto' (daily) or 'manual'. */
  reason: 'auto' | 'manual'
  size: number
  data: ArrayBuffer
}

export type FieldValue = string | number | boolean | string[] | FictionalDate | Outline | null

/** How a single entry of a type is presented (docs/ENTRY-TYPES.md). */
export const PAGE_LAYOUTS = [
  'standard',
  'profile',
  'article',
  'outline',
  'place',
  'moment',
  'checklist',
  'reference',
  'lore', // guided questions
] as const
export type PageLayout = (typeof PAGE_LAYOUTS)[number]

/** How many entries of a type are shown together. */
export const LIST_VIEWS = [
  'gallery',
  'table',
  'checklist',
  'board',
  'documents',
  'tree',
  'timeline',
] as const
export type ListView = (typeof LIST_VIEWS)[number]

export interface ListOptions {
  /** Board columns come from this select field (by key, else by label). */
  groupBy?: FieldKey | string
}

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
  layout: PageLayout
  listView: ListView
  listOptions?: ListOptions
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
/* Mind maps (Stage 2, D33)                                            */
/* ------------------------------------------------------------------ */

/**
 * How a map works, chosen once when it's made:
 *  - branches: ideas grow from a centre and lay themselves out (Tab / Enter)
 *  - whiteboard: cards go wherever you put them
 */
export type MapStyle = 'branches' | 'whiteboard'

export interface MindMap extends Meta {
  spaceId: ID
  title: string
  style: MapStyle
}

export interface MapNode extends Meta {
  spaceId: ID
  mapId: ID
  /** The card's words. Unused when the card shows an entry (the entry's title is shown). */
  text: string
  /** Set when the card is an entry from the space. */
  entityId?: ID | null
  /** Branches: the card this one grows from. null for cards placed by hand. */
  parentId: ID | null
  /** Order among siblings. */
  order: number
  /** Centre of a hand-placed card, in canvas units. Branch cards are laid out automatically. */
  x: number
  y: number
  /** Branches: which side of a centre a first-level branch grows on. */
  side?: 'left' | 'right'
  color?: CatColor | null
  collapsed?: boolean
}

/**
 * A line drawn on a map that isn't a relationship (at least one end is a plain
 * card). Lines between two entries are real Links instead (D33).
 */
export interface MapEdge extends Meta {
  spaceId: ID
  mapId: ID
  fromId: ID
  toId: ID
  label: string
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
  maps: MindMap
  mapNodes: MapNode
  mapEdges: MapEdge
}

export type TableName = keyof RecordMap

export const TABLES: readonly TableName[] = [
  'spaces',
  'projects',
  'entityTypes',
  'entities',
  'links',
  'maps',
  'mapNodes',
  'mapEdges',
] as const
