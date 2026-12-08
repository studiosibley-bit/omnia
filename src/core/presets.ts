import type {
  CatColor,
  FieldKey,
  FieldKind,
  ListOptions,
  ListView,
  PageLayout,
  SpaceKind,
} from './model/types'
import { LORE_KINDS } from './lore'

/**
 * Starting entity types for each kind of space. Each type has one job and one
 * purpose-built tool (`layout`) and list (`listView`) — fixed, not user
 * options (docs/ENTRY-TYPES.md). Users can still rename types and add, remove
 * or rename fields.
 */

export interface PresetField {
  label: string
  kind: FieldKind
  options?: string[]
  key?: FieldKey
}

export interface TypePreset {
  key: string
  name: string
  pluralName: string
  icon: string // Lucide icon name
  color: CatColor
  layout: PageLayout
  listView: ListView
  listOptions?: ListOptions
  fields: PresetField[]
}

const t = (label: string, key?: FieldKey): PresetField => ({
  label,
  kind: 'text',
  ...(key && { key }),
})
const long = (label: string): PresetField => ({ label, kind: 'longText' })
/** The main bullets of a Note, Idea or Rule — the Workflowy-style outliner. */
const bullets = (label: string): PresetField => ({ label, kind: 'outline', key: 'body' })
const ref = (label: string, key?: FieldKey): PresetField => ({
  label,
  kind: 'entityRef',
  ...(key && { key }),
})
const date = (label: string, key: FieldKey = 'date'): PresetField => ({ label, kind: 'date', key })
const select = (label: string, options: string[], key?: FieldKey): PresetField => ({
  label,
  kind: 'select',
  options,
  ...(key && { key }),
})

/* ---------- Building blocks shared across space kinds ---------- */

const note: TypePreset = {
  key: 'note',
  name: 'Note',
  pluralName: 'Notes',
  icon: 'StickyNote',
  color: 'amber',
  layout: 'outline',
  listView: 'documents',
  fields: [bullets('Body')],
}

const source: TypePreset = {
  key: 'source',
  name: 'Source',
  pluralName: 'Sources',
  icon: 'BookMarked',
  color: 'blue',
  layout: 'reference',
  listView: 'table',
  fields: [
    t('Author', 'author'),
    { label: 'Link', kind: 'url', key: 'link' },
    date('Date'),
    long('Key points'),
  ],
}

const idea: TypePreset = {
  key: 'idea',
  name: 'Idea',
  pluralName: 'Ideas',
  icon: 'Lightbulb',
  color: 'violet',
  layout: 'outline',
  listView: 'board',
  listOptions: { groupBy: 'stage' },
  fields: [select('Stage', ['Spark', 'Exploring', 'Ready', 'Parked'], 'stage'), bullets('Details')],
}

/* ---------- Story worlds ---------- */

export const LORE_KIND_OPTIONS = [...LORE_KINDS]

const storyPresets: TypePreset[] = [
  {
    key: 'character',
    name: 'Character',
    pluralName: 'Characters',
    icon: 'User',
    color: 'violet',
    layout: 'profile',
    listView: 'gallery',
    fields: [
      select('Role', ['Protagonist', 'Antagonist', 'Supporting', 'Minor'], 'role'),
      t('Age'),
      t('Occupation'),
      select('Status', ['Alive', 'Dead', 'Unknown'], 'status'),
      // In story time, like a scene's time: ages and deaths follow from them (D119).
      date('Born', 'born'),
      date('Died', 'died'),
      long('Appearance'),
      long('Personality'),
      long('History'),
      long('Motivations'),
      long('Fears'),
    ],
  },
  {
    key: 'location',
    name: 'Location',
    pluralName: 'Locations',
    icon: 'MapPin',
    color: 'green',
    layout: 'place',
    listView: 'tree',
    fields: [
      t('Kind'),
      ref('Part of', 'partOf'),
      long('Description'),
      long('Atmosphere'),
      long('History'),
    ],
  },
  {
    // Families, factions, guilds, kingdoms, crews — anything people belong to.
    key: 'organization',
    name: 'Group',
    pluralName: 'Groups',
    icon: 'Landmark',
    color: 'blue',
    layout: 'profile',
    listView: 'gallery',
    fields: [
      select(
        'Kind',
        ['Family', 'Faction', 'Guild', 'Kingdom', 'Order', 'Company', 'Crew', 'Other'],
        'role',
      ),
      ref('Leader', 'leader'),
      ref('Headquarters', 'where'),
      long('Purpose'),
      long('History'),
    ],
  },
  {
    // One type for everything that makes a world believable; the kind picks the questions.
    key: 'lore',
    name: 'Lore',
    pluralName: 'Lore',
    icon: 'Sparkles',
    color: 'teal',
    layout: 'lore',
    listView: 'gallery',
    fields: [select('Kind', LORE_KIND_OPTIONS, 'loreKind')],
  },
  {
    key: 'event',
    name: 'Event',
    pluralName: 'Events',
    icon: 'CalendarClock',
    color: 'rose',
    layout: 'moment',
    listView: 'timeline',
    fields: [date('When'), ref('Where', 'where'), long('What happened'), long('Consequences')],
  },
  // Research for the book, next to it: who said it, where, and the quotes worth keeping (D116).
  source,
  { ...note, pluralName: 'Notes' },
]

/* ---------- Planning ---------- */

const planningPresets: TypePreset[] = [
  {
    key: 'task',
    name: 'Task',
    pluralName: 'Tasks',
    icon: 'CircleCheck',
    color: 'green',
    layout: 'checklist',
    listView: 'checklist',
    fields: [
      { label: 'Done', kind: 'checkbox', key: 'done' },
      date('Due', 'due'),
      select('Priority', ['Low', 'Medium', 'High'], 'priority'),
      ref('Project', 'project'),
      long('Details'),
    ],
  },
  {
    key: 'project',
    name: 'Project',
    pluralName: 'Projects',
    icon: 'FolderKanban',
    color: 'violet',
    layout: 'checklist',
    listView: 'board',
    listOptions: { groupBy: 'status' },
    fields: [
      select('Status', ['Not started', 'In progress', 'On hold', 'Done'], 'status'),
      date('Due', 'due'),
      long('Goal'),
      long('Notes'),
    ],
  },
  note,
  {
    key: 'person',
    name: 'Person',
    pluralName: 'People',
    icon: 'User',
    color: 'blue',
    layout: 'profile',
    listView: 'table',
    fields: [t('Role', 'role'), t('Contact'), long('Notes')],
  },
  idea,
]

/* ---------- Research / notes ---------- */

const researchPresets: TypePreset[] = [
  note,
  source,
  {
    key: 'topic',
    name: 'Topic',
    pluralName: 'Topics',
    icon: 'Hash',
    color: 'teal',
    layout: 'article',
    listView: 'tree',
    fields: [ref('Part of', 'partOf'), long('Summary'), long('Open questions')],
  },
]

/** Types removed in the consolidation (v5); kept here so old data can be upgraded. */
export const RETIRED_PRESETS = {
  /** Story types merged into Lore, and the Lore kind they become. */
  intoLore: {
    culture: 'Culture',
    belief: 'Religion or belief',
    species: 'Species',
    rule: 'Magic or technology',
    object: 'Artifact',
  } as Record<string, (typeof LORE_KINDS)[number]>,
  /** Thin duplicates removed when empty: [space kind, preset key]. */
  removeIfEmpty: [
    ['planning', 'place'],
    ['planning', 'source'],
    ['research', 'idea'],
    ['research', 'person'],
  ] as Array<[SpaceKind, string]>,
}

export const PRESETS: Record<SpaceKind, TypePreset[]> = {
  story: storyPresets,
  planning: planningPresets,
  research: researchPresets,
}

/** Find a preset by key in any space kind (used by migrations). */
export function findPreset(kind: SpaceKind | undefined, key: string): TypePreset | undefined {
  const lists = kind ? [PRESETS[kind], ...Object.values(PRESETS)] : Object.values(PRESETS)
  for (const list of lists) {
    const hit = list.find((p) => p.key === key)
    if (hit) return hit
  }
  return undefined
}

export const SPACE_KIND_INFO: Record<
  SpaceKind,
  { label: string; description: string; color: CatColor }
> = {
  story: {
    label: 'Story world',
    description: 'Characters, places, lore, research and the stories set in them.',
    color: 'violet',
  },
  planning: {
    label: 'Planning',
    description: 'Projects, tasks, people and ideas — organised your way.',
    color: 'green',
  },
  research: {
    label: 'Research & notes',
    description: 'Notes, sources and topics, all linked together.',
    color: 'blue',
  },
}
