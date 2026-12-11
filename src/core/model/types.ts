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
  /** Story structures saved from this space's plans, to start new stories from (D48). */
  frameworks?: SavedFramework[]
  /** Writing goals and the daily log (D72). */
  writing?: WritingLog
  /**
   * Made as a copy of another space (S6, D85): restored from a snapshot or duplicated. The
   * overview says so until it's dismissed.
   */
  copyOf?: SpaceCopy
}

export interface SpaceCopy {
  title: string
  /** When the copied state was saved: the snapshot's time, or when it was duplicated. */
  at: number
  how: 'snapshot' | 'duplicate'
}

/** Words written each day in a space, and the daily goal (D72). */
export interface WritingLog {
  /** Words a day to aim for. */
  dailyGoal?: number
  /** Words written on each day, by local date ("2026-12-03"). Only additions count. */
  days?: Record<string, number>
  /**
   * An example's made-up history (D114): these words are in `days` so the space's own
   * Progress page has something to show, but the library's Today, streak and goal leave
   * them out. Words written in it for real still count.
   */
  sample?: { days: Record<string, number>; dailyGoal?: number }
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
  /** The plan version currently in use (Stage 3); other versions are alternatives. */
  planId?: ID | null
  /** The story's cover picture, beside its title (D52). */
  coverImageId?: ID | null
  /** The story's playlist (D59). */
  songs?: Song[]
  /** The story's mood board (D59): pictures, colours and words. */
  moodboard?: MoodItem[]
  /** A word target for all its writing (D72), and the day to reach it by. */
  wordTarget?: number
  targetDate?: string
  /** Words written in its documents each day, by local date (D114). Only additions count. */
  writingDays?: Record<string, number>
  /** How the book was last exported (D115): kept so it's the same next time. */
  bookExport?: BookExport
  /**
   * The story's page setup (audit R3, D77): paper, type, margins, header and footer for all
   * its writing. Unset until first changed; until then it's what most of its scenes use.
   */
  writing?: WritingSettings
  /**
   * Planning spaces (audit L5, D78): the Project entry this is the writing of. A Project
   * entry and its documents are one thing; this record holds the documents and word target.
   */
  entryId?: ID
  /**
   * A story in the Trash (S1, D83): the entries that moved to the shared world when it was
   * removed, so restoring the story takes them back.
   */
  sharedEntryIds?: ID[]
}

/** One thing pinned to a mood board (D59). */
export interface MoodItem {
  id: ID
  kind: 'image' | 'color' | 'words'
  imageId?: ID
  /** #rrggbb, for a colour. */
  color?: string
  /** The words (for "words"), or a caption under a picture or colour. */
  text?: string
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
  'born', // a Character's birth date (D119)
  'died', // a Character's death date (D119)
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
  /** Other names it goes by ("Gran", "the old man"), for @-mentions in writing (D104). */
  aliases?: string[]
  summary: string
  fields: Field[]
  tags: string[]
  imageIds: ID[]
  /** Songs that fit this entry — its playlist (D59). */
  songs?: Song[]
  /** A map picture of this place, with pins on it (D59). */
  mapImageId?: ID | null
  pins?: MapPin[]
}

/** A pin on a place's map (D59): where (0–1 across and down) and what. */
export interface MapPin {
  id: ID
  x: number
  y: number
  /** The entry it marks — a place, an event, a person… */
  entityId?: ID
  /** Or just a label. */
  label?: string
}

/** A song on a playlist (D59): a title, and a link to hear it if you have one. */
export interface Song {
  id: ID
  title: string
  artist?: string
  /** YouTube, Spotify, Apple Music… any link. */
  url?: string
  /** Why it fits. */
  note?: string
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
  /** Relationship details (D43): what it is, how it came about, where it stands now. */
  description?: string
  history?: string
  /** e.g. Active, Strained, Over, Unknown. */
  status?: string
  /** 0–100: how strong the bond (or the feud) is. */
  strength?: number
}

/* ------------------------------------------------------------------ */
/* Mind maps (Stage 2, D33)                                            */
/* ------------------------------------------------------------------ */

/**
 * How a map works, chosen once when it's made:
 *  - branches: ideas grow from a centre and lay themselves out (Tab / Enter)
 *  - whiteboard: cards go wherever you put them
 */
export type MapStyle = 'branches' | 'whiteboard' | 'atlas'

export interface MindMap extends Meta {
  spaceId: ID
  title: string
  style: MapStyle
  /**
   * The story this map is for (D90): chosen when it's made or later, and carried by inner maps.
   * On a story's own plot board (D54) it's the story the board maps.
   */
  storyId?: ID | null
  /**
   * Marks a story's plot board (D90). Older boards don't carry it: a whiteboard or branches
   * map with a story and no marker is a plot board; any map given a story later says false.
   */
  plotBoard?: boolean
  /** A drawn map of a place (audit L9, D80): the Location entry it depicts. */
  placeId?: ID | null
  /** A drawn map (style 'atlas', D61): its look, description and layers. */
  atlas?: AtlasSettings
}

/** How a drawn map looks (D61). */
export type AtlasLook = 'illustrated' | 'minimal' | 'town' | 'region' | 'floorplan' | 'world'

export interface AtlasSettings {
  look: AtlasLook
  description?: string
  /** Layers, bottom first. Every item sits on one. */
  layers: AtlasLayer[]
  /** Labels on objects shown (true, the default) or hidden for a clean view. */
  labels?: boolean
}

export interface AtlasLayer {
  id: ID
  name: string
  hidden?: boolean
  locked?: boolean
  /** 'zones': where districts and zones go — on top, see-through (D64). Survives renaming. */
  role?: 'zones'
}

/**
 * One thing on a drawn map (D61): an icon (a house, a mountain…), a drawn
 * line (road, river, border) or area (lake, forest, island), a text label, or
 * an entry from the space shown by reference. Positions are map units.
 */
export interface MapItem extends Meta {
  spaceId: ID
  mapId: ID
  kind: 'icon' | 'path' | 'area' | 'text' | 'entry'
  layerId: ID
  /** Stacking order within the map (higher is on top). */
  z: number
  /** Centre, size and turn of icons, text and entries. */
  x: number
  y: number
  w: number
  h: number
  rotation: number
  /** Which asset (icons): 'house', 'mountain'… */
  asset?: string
  /** For 'entry': the entry shown (its own name and picture are used). */
  entityId?: ID | null
  /** Lines and areas: their points, in map units. */
  points?: Array<[number, number]>
  /** Lines and areas: smooth curves through the points rather than straight segments. */
  smooth?: boolean
  /** Lines: the objects their first and last points are attached to (they follow them). */
  ends?: [ID | null, ID | null]
  label?: string
  color?: string
  /** Lines: thickness; areas: outline thickness. */
  strokeWidth?: number
  lineStyle?: 'solid' | 'dashed' | 'dotted' | 'double'
  /** Areas: fill colour. */
  fill?: string
  description?: string
  notes?: string
  category?: string
  imageIds?: ID[]
  /** Other entries this object relates to. */
  related?: ID[]
  fields?: Array<{ id: ID; label: string; value: string }>
  /** Objects grouped together select and move as one. */
  groupId?: ID | null
  /** A more detailed map this one opens into (a town on a region map). */
  linkMapId?: ID | null
  hideLabel?: boolean
}

export interface MapNode extends Meta {
  spaceId: ID
  mapId: ID
  /** The card's words. Unused when the card shows an entry (the entry's title is shown). */
  text: string
  /** Set when the card is an entry from the space. */
  entityId?: ID | null
  /**
   * On a story's plot board: the scene or part of the plan this card stands for
   * (D54). The card shows its current title; `text` keeps the last one as a fallback.
   */
  planNodeId?: ID | null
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
/* Story planner (Stage 3, D34)                                        */
/* ------------------------------------------------------------------ */

/**
 * What a line of the plan is: a built-in unit (part, act, sequence, chapter,
 * beat), a scene, a note — or a unit the story defines itself (episode, issue,
 * level…). Units nest freely; scenes are the leaves (they hold notes).
 */
export type BuiltinKind = 'part' | 'act' | 'sequence' | 'chapter' | 'beat' | 'scene' | 'note'
export type PlanKind = string

/** A unit of a story's structure: a built-in one renamed, or the story's own. */
export interface PlanUnit {
  key: PlanKind
  label: string
}
export type SceneStatus = 'idea' | 'drafted' | 'done'

/** One line of the plan outline. Scene details live on scene lines. */
export interface PlanNode extends OutlineNode {
  children: PlanNode[]
  kind?: PlanKind
  /** Guidance from the structure template ("Something knocks the hero's world off course"). */
  hint?: string
  summary?: string
  povId?: ID | null
  placeId?: ID | null
  /** The world event this scene shows (audit L7, D79), e.g. “The Wrenfield fire”. */
  eventId?: ID | null
  /** Entries in the scene (as well as anyone @-mentioned). */
  cast?: ID[]
  /** Thread ids (subplots) this scene belongs to. */
  threads?: ID[]
  status?: SceneStatus
  /** When it happens in the story's world, as typed ("Day 3, evening"). See core/storyTime (D51). */
  when?: string
  /** A key event in the story (marked ◆ on the map and timeline). */
  keyEvent?: boolean
  /** Songs for this part (D59). */
  songs?: Song[]
  /** The scene's prose — the manuscript is every scene's draft, read in order (D52). */
  draft?: string
  /** When the draft was last written to (ms) — a long gap starts a new session (D55). */
  draftAt?: number
  /** Earlier versions of the draft, oldest first (D55). */
  revisions?: DraftRevision[]
  /* The element's own workspace (D50) — any line, scene or unit. All optional. */
  description?: string
  /** What this part does for the story (why it's here). */
  purpose?: string
  conflict?: string
  /** Pictures for reference (mood, places, faces…). */
  imageIds?: ID[]
  /** The plan's own fields (StoryPlan.fields), by field id. */
  extra?: Record<ID, string>
  /** Connections to other parts of the plan: "causes", "foreshadows"… (by line id). */
  links?: PlanLink[]
}

/** A saved version of a scene's draft (D55). */
export interface DraftRevision {
  id: ID
  /** When it was kept (ms). */
  at: number
  text: string
  /** "Before restoring", or a name the writer gave it. */
  note?: string
}

export interface PlanLink {
  id: ID
  toId: ID
  kind: string
}

/** A field a story adds to every part of its plan ("Mood", "Word goal"…). */
export interface PlanField {
  id: ID
  label: string
}

export interface PlanThread {
  id: ID
  name: string
  color: CatColor
  /** One line on what the subplot is ("A hidden organization pulls the strings"). */
  description?: string
}

/** Something planted in one scene and paid off in another. */
export interface PlanClue {
  id: ID
  text: string
  plantedIn: ID | null
  revealedIn: ID | null
}

/** How one character changes over the story. */
export interface PlanArc {
  id: ID
  entityId: ID
  start: string
  end: string
  /** Turning points, decisions… tied to scenes. */
  moments: ArcMoment[]
  /* What drives them (D53). All optional. */
  /** What they want — the goal they chase. */
  want?: string
  /** What they actually need (often what they don't know they need). */
  need?: string
  /** The flaw, wound or fear in the way. */
  flaw?: string
  /** The fight inside them. */
  conflict?: string
  /** Rises (positive), falls (negative), holds firm and changes others (flat)… or any words. */
  shape?: string
}

/** One step on a character's journey, in a scene (D53). */
export interface ArcMoment {
  id: ID
  sceneId: ID
  text: string
  /** Turning point, decision, revelation, setback… (any words). */
  kind?: string
  /** Toward who they become (+1), away (−1), or steady (0). Unset counts as +1. */
  shift?: number
}

export type StructureKey = string

/** A structure saved from a plan, to start other stories from (D48). */
export interface SavedFramework {
  key: string
  name: string
  description: string
  units?: PlanUnit[]
  /** The shape: units with titles and hints, no scenes or details. */
  nodes: Array<{ kind: PlanKind; title: string; hint?: string; children: SavedFramework['nodes'] }>
}

/**
 * A plan for one story. A story can have several (alternatives to try out);
 * its `planId` says which one is in use.
 */
export interface StoryPlan extends Meta {
  spaceId: ID
  projectId: ID
  title: string
  structure: StructureKey
  premise: string
  synopsis: string
  outline: { nodes: PlanNode[] }
  threads: PlanThread[]
  clues: PlanClue[]
  arcs: PlanArc[]
  /** Renamed built-in units and the story's own units (D48). */
  units?: PlanUnit[]
  /** The story dashboard (D49). All optional — fill in what helps. */
  genre?: string
  themes?: string[]
  /** The main conflict: who wants what, and what stands in the way. */
  conflict?: string /** Extra fields shown on every part of the plan (D50). */
  fields?: PlanField[]
  /** How long the whole manuscript should be, in words (D55). */
  wordGoal?: number
  /**
   * Not placed yet (D66): events and scenes you know need to happen but don't
   * know where yet. Kept as scenes-in-waiting, so placing one keeps all of it.
   */
  unplaced?: PlanNode[]
  /** Deleted scenes waiting in the Trash (S2, D83), with where they were. */
  trashedScenes?: TrashedScene[]
}

export interface TrashedScene {
  node: PlanNode
  /** The line it sat under (null = top level) and its place there. */
  parentId: ID | null
  index: number
  deletedAt: number
}

/* ------------------------------------------------------------------ */
/* Writing Studio (D67)                                                */
/* ------------------------------------------------------------------ */

/** What kind of writing a document is: it sets its defaults, templates and tools. */
export type WritingKind =
  | 'novel'
  | 'short-story'
  | 'screenplay'
  | 'tv'
  | 'essay'
  | 'article'
  | 'journal'
  | 'notes'
  | 'research'
  | 'business'
  | 'custom'

/** A rich-text body as stored (ProseMirror/Tiptap JSON). */
export interface RichContent {
  type: string
  attrs?: Record<string, unknown>
  content?: RichContent[]
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>
  text?: string
}

/** How a document looks and prints. Every field is optional; the kind fills in the rest. */
export interface WritingSettings {
  font?: string
  /** Body text size, in points. */
  size?: number
  lineHeight?: number
  /** Width of the writing area in the continuous view: the whole page (default, D71) or a reading column. */
  width?: 'reading' | 'full' | 'narrow' | 'medium' | 'wide'
  /** Indent the first line of each paragraph (books) rather than spacing paragraphs apart. */
  indent?: boolean
  /** Space after each paragraph, in lines (when not indenting). */
  paragraphSpacing?: number
  /** Paper (D71). */
  page?: PaperSize
  /** Custom paper, in inches (portrait). */
  pageWidth?: number
  pageHeight?: number
  orientation?: 'portrait' | 'landscape'
  /** One margin for every side, in inches (older documents). */
  margin?: number
  /** Page margins, in inches. */
  margins?: { top: number; right: number; bottom: number; left: number }
  /** Continuous (default) or the page layout, remembered per document (D71). */
  view?: 'continuous' | 'page'
  header?: string
  footer?: string
  pageNumbers?: boolean
  /** Scripts: number scenes in the margins. */
  sceneNumbers?: boolean
  /** Scripts: scene numbers are locked (D125); each heading keeps the number stored on it. */
  numbersLocked?: boolean
  /** Scripts: the revision being made (D125): 1 Blue, 2 Pink…, and the date it started; 0 none. */
  revision?: { level: number; date?: string }
  /** Scripts: the title page (D70). */
  titlePage?: TitlePage
  /**
   * Manuscript style (D115): the header sits top right with the page number after it
   * ("Smith / TITLE / 3"), and the first page (the title page) has no header.
   */
  headerRight?: boolean
}

/** How a book leaves the app (D115): the look, front matter and chapter headings. */
export type BookLook = 'standard' | 'reading' | 'own'
export type ChapterStyle = 'title' | 'number' | 'both'
export interface BookExport {
  look: BookLook
  /** A page with the title (and, in a manuscript, the author's details). */
  titlePage: boolean
  /** The name on the title page and in a manuscript's running head. */
  author?: string
  /** Address, email, phone, agent — top left of a manuscript's title page. */
  contact?: string
  dedication?: string
  chapterStyle: ChapterStyle
  sceneTitles: boolean
}

export type PaperSize = 'letter' | 'a4' | 'legal' | 'a5' | 'custom'

/** A script's title page: what goes on the front. */
export interface TitlePage {
  title?: string
  /** "Written by", "Screenplay by", "Teleplay by"… */
  credit?: string
  authors?: string
  /** "Based on the novel by…" */
  source?: string
  draft?: string
  contact?: string
}

/**
 * A piece of writing (D67): a whole essay, one chapter or scene of a book, a
 * screenplay, a journal… Folders and the parts of a long project are records
 * too (`role`), so a project's documents form a tree you can rearrange.
 */
export interface WritingDoc extends Meta {
  spaceId: ID
  /** The project or story it belongs to; null = a standalone document in the space. */
  projectId: ID | null
  /** The folder or part it sits in (null = top level). */
  parentId: ID | null
  /** Order among its siblings. */
  order: number
  role: 'document' | 'folder'
  title: string
  kind: WritingKind
  /** The words (null for folders). */
  content: RichContent | null
  settings?: WritingSettings
  /** Cached word count of `content`, kept up to date as you write. */
  words: number
  tags?: string[]
  favorite?: boolean
  archived?: boolean
  status?: 'draft' | 'revising' | 'done'
  /** A word target for this document. */
  goal?: number
  /** The scene (or chapter) of a story plan this is the writing of. */
  planNodeId?: ID | null
  /** Offered as a starting point when making new documents. */
  template?: boolean
  /** When you last had it open (for Recent). */
  openedAt?: number
  /** Comments on its words (D72); the words carry a `comment` mark with the same id. */
  comments?: DocComment[]
}

/** A comment on part of a document (D72). */
export interface DocComment {
  id: ID
  text: string
  /** The words it was made on, as they were then. */
  quote: string
  createdAt: number
  resolved?: boolean
  replies?: Array<{ id: ID; text: string; createdAt: number }>
}

/** A saved version of a document's words (D67), kept apart and loaded when asked for. */
export interface DocRevision {
  id: ID
  spaceId: ID
  documentId: ID
  content: RichContent
  words: number
  createdAt: number
  /** Kept by you ("Before the big rewrite"), or automatically. */
  label?: string
  auto?: boolean
  /** Kept together with the rest of a story's writing ("a version of the whole book", D127). */
  batch?: ID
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
  plans: StoryPlan
  mapItems: MapItem
  documents: WritingDoc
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
  'plans',
  'mapItems',
  'documents',
] as const
