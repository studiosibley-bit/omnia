import type {
  CatColor,
  FieldKey,
  FieldKind,
  ListOptions,
  ListView,
  PageLayout,
  SpaceKind,
} from './model/types'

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
    key: 'organization',
    name: 'Organization',
    pluralName: 'Organizations',
    icon: 'Landmark',
    color: 'blue',
    layout: 'profile',
    listView: 'gallery',
    fields: [
      t('Kind', 'role'),
      ref('Leader', 'leader'),
      ref('Headquarters', 'where'),
      long('Purpose'),
      long('History'),
    ],
  },
  {
    key: 'culture',
    name: 'Culture',
    pluralName: 'Cultures',
    icon: 'Users',
    color: 'teal',
    layout: 'article',
    listView: 'gallery',
    fields: [long('Values'), long('Customs'), long('Language'), long('Art & dress')],
  },
  {
    key: 'belief',
    name: 'Religion / Belief',
    pluralName: 'Religions & Beliefs',
    icon: 'Sparkles',
    color: 'amber',
    layout: 'article',
    listView: 'gallery',
    fields: [long('Core beliefs'), long('Practices'), long('Followers'), long('History')],
  },
  {
    key: 'species',
    name: 'Species',
    pluralName: 'Species',
    icon: 'PawPrint',
    color: 'orange',
    layout: 'article',
    listView: 'table',
    fields: [t('Lifespan'), long('Appearance'), long('Abilities'), long('Habitat')],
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
  {
    key: 'object',
    name: 'Object',
    pluralName: 'Objects',
    icon: 'Gem',
    color: 'amber',
    layout: 'profile',
    listView: 'gallery',
    fields: [
      ref('Owner', 'owner'),
      long('Description'),
      long('Powers or purpose'),
      long('History'),
    ],
  },
  {
    key: 'rule',
    name: 'Rule / System',
    pluralName: 'Rules & Systems',
    icon: 'Atom',
    color: 'teal',
    layout: 'outline',
    listView: 'tree',
    fields: [
      bullets('How it works'),
      long('Costs & limits'),
      long('Who can use it'),
      long('Exceptions'),
    ],
  },
  { ...note, pluralName: 'Notes & Research' },
]

/* ---------- Planning ---------- */

const planningPresets: TypePreset[] = [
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
    key: 'person',
    name: 'Person',
    pluralName: 'People',
    icon: 'User',
    color: 'blue',
    layout: 'profile',
    listView: 'table',
    fields: [t('Role', 'role'), t('Contact'), long('Notes')],
  },
  {
    key: 'place',
    name: 'Place',
    pluralName: 'Places',
    icon: 'MapPin',
    color: 'teal',
    layout: 'place',
    listView: 'table',
    fields: [t('Address'), ref('Part of', 'partOf'), long('Notes')],
  },
  idea,
  note,
  source,
]

/* ---------- Research / notes ---------- */

const researchPresets: TypePreset[] = [
  note,
  source,
  idea,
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
  {
    key: 'person',
    name: 'Person',
    pluralName: 'People',
    icon: 'User',
    color: 'rose',
    layout: 'profile',
    listView: 'gallery',
    fields: [t('Known for', 'role'), long('Notes')],
  },
]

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
    description: 'Characters, places, lore and the stories set in them.',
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
