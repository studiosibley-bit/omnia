import type { CatColor, FieldKind, SpaceKind } from './model/types'

/**
 * Starting entity types for each kind of space. These are only starting
 * points: users can rename, recolour, add or remove fields, or delete them.
 */

export interface PresetField {
  label: string
  kind: FieldKind
  options?: string[]
}

export interface TypePreset {
  key: string
  name: string
  pluralName: string
  icon: string // Lucide icon name
  color: CatColor
  fields: PresetField[]
}

const t = (label: string): PresetField => ({ label, kind: 'text' })
const long = (label: string): PresetField => ({ label, kind: 'longText' })
const ref = (label: string): PresetField => ({ label, kind: 'entityRef' })
const date = (label: string): PresetField => ({ label, kind: 'date' })
const select = (label: string, options: string[]): PresetField => ({
  label,
  kind: 'select',
  options,
})

/* ---------- Building blocks shared across space kinds ---------- */

const note: TypePreset = {
  key: 'note',
  name: 'Note',
  pluralName: 'Notes',
  icon: 'StickyNote',
  color: 'amber',
  fields: [long('Body')],
}

const source: TypePreset = {
  key: 'source',
  name: 'Source',
  pluralName: 'Sources',
  icon: 'BookMarked',
  color: 'blue',
  fields: [t('Author'), { label: 'Link', kind: 'url' }, date('Date'), long('Key points')],
}

const idea: TypePreset = {
  key: 'idea',
  name: 'Idea',
  pluralName: 'Ideas',
  icon: 'Lightbulb',
  color: 'violet',
  fields: [long('Details'), select('Stage', ['Spark', 'Exploring', 'Ready', 'Parked'])],
}

/* ---------- Story worlds ---------- */

const storyPresets: TypePreset[] = [
  {
    key: 'character',
    name: 'Character',
    pluralName: 'Characters',
    icon: 'User',
    color: 'violet',
    fields: [
      select('Role', ['Protagonist', 'Antagonist', 'Supporting', 'Minor']),
      t('Age'),
      t('Occupation'),
      long('Appearance'),
      long('Personality'),
      long('History'),
      long('Motivations'),
      long('Fears'),
      select('Status', ['Alive', 'Dead', 'Unknown']),
    ],
  },
  {
    key: 'location',
    name: 'Location',
    pluralName: 'Locations',
    icon: 'MapPin',
    color: 'green',
    fields: [t('Kind'), ref('Part of'), long('Description'), long('Atmosphere'), long('History')],
  },
  {
    key: 'organization',
    name: 'Organization',
    pluralName: 'Organizations',
    icon: 'Landmark',
    color: 'blue',
    fields: [t('Kind'), ref('Leader'), ref('Headquarters'), long('Purpose'), long('History')],
  },
  {
    key: 'culture',
    name: 'Culture',
    pluralName: 'Cultures',
    icon: 'Users',
    color: 'teal',
    fields: [long('Values'), long('Customs'), long('Language'), long('Art & dress')],
  },
  {
    key: 'belief',
    name: 'Religion / Belief',
    pluralName: 'Religions & Beliefs',
    icon: 'Sparkles',
    color: 'amber',
    fields: [long('Core beliefs'), long('Practices'), long('Followers'), long('History')],
  },
  {
    key: 'species',
    name: 'Species',
    pluralName: 'Species',
    icon: 'PawPrint',
    color: 'orange',
    fields: [long('Appearance'), t('Lifespan'), long('Abilities'), long('Habitat')],
  },
  {
    key: 'event',
    name: 'Event',
    pluralName: 'Events',
    icon: 'CalendarClock',
    color: 'rose',
    fields: [date('When'), ref('Where'), long('What happened'), long('Consequences')],
  },
  {
    key: 'object',
    name: 'Object',
    pluralName: 'Objects',
    icon: 'Gem',
    color: 'amber',
    fields: [ref('Owner'), long('Description'), long('Powers or purpose'), long('History')],
  },
  {
    key: 'rule',
    name: 'Rule / System',
    pluralName: 'Rules & Systems',
    icon: 'Atom',
    color: 'teal',
    fields: [
      long('How it works'),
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
    fields: [
      select('Status', ['Not started', 'In progress', 'On hold', 'Done']),
      date('Due'),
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
    fields: [
      { label: 'Done', kind: 'checkbox' },
      date('Due'),
      select('Priority', ['Low', 'Medium', 'High']),
      ref('Project'),
      long('Details'),
    ],
  },
  {
    key: 'person',
    name: 'Person',
    pluralName: 'People',
    icon: 'User',
    color: 'blue',
    fields: [t('Role'), t('Contact'), long('Notes')],
  },
  {
    key: 'place',
    name: 'Place',
    pluralName: 'Places',
    icon: 'MapPin',
    color: 'teal',
    fields: [t('Address'), long('Notes')],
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
    fields: [long('Summary'), long('Open questions')],
  },
  {
    key: 'person',
    name: 'Person',
    pluralName: 'People',
    icon: 'User',
    color: 'rose',
    fields: [t('Known for'), long('Notes')],
  },
]

export const PRESETS: Record<SpaceKind, TypePreset[]> = {
  story: storyPresets,
  planning: planningPresets,
  research: researchPresets,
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
