/**
 * Which map a list page opens on (D43, D44). The same workspace — directory,
 * map that re-centres on what you pick, details — serves three kinds of list:
 *  - Characters (story worlds): people, coloured by relationship.
 *  - Topics (research & notes): topics, sources and notes.
 *  - Projects (planning): projects, people, ideas and notes. Tasks stay off
 *    the map; a project's tasks show in its details.
 */
import { entityTypesInOrder, type SpaceDoc } from '../../core/doc'
import type { EntityType, ID } from '../../core/model/types'
import {
  IDEA_CATEGORIES,
  ideaCategory,
  RELATION_CATEGORIES,
  relationCategory,
} from '../../core/relations'

export interface LineCategory {
  key: string
  label: string
  color: string
}

export interface Scheme {
  kind: 'cast' | 'ideas'
  /** The list page the workspace replaces. */
  home: EntityType
  /** Types whose entries are on the map and in the directory. */
  memberTypes: EntityType[]
  categories: LineCategory[]
  categoryOf: (kind: string) => string
  /** @mentions between members are drawn as lines too. */
  mentions: boolean
  /** Planning: a project's tasks are listed in its details (not on the map). */
  tasksType: EntityType | null
  words: {
    map: string
    focus: string
    ties: string
    tie: string
    tieTitle: string
    open: string
    noTies: string
    /** Planning: a project with tasks but nothing else connected (D96). */
    onlyTasks?: string
    noNetwork: string
    empty: string
  }
}

export function schemeFor(doc: SpaceDoc, type: EntityType): Scheme | null {
  const kind = doc.space.kind ?? 'story'
  if (type.presetKey === 'character') {
    return {
      kind: 'cast',
      home: type,
      memberTypes: [type],
      categories: RELATION_CATEGORIES,
      categoryOf: relationCategory,
      mentions: false,
      tasksType: null,
      words: {
        map: 'Relationship map',
        focus: 'Character focus',
        ties: 'Relationships',
        tie: 'relationship',
        tieTitle: 'Relationship',
        open: 'Open full profile',
        noTies: 'No relationships yet. Add one on the right — or switch to the full network.',
        noNetwork: 'No relationships between characters yet.',
        empty: 'Add a character to start building your cast.',
      },
    }
  }
  const research = kind === 'research' && type.presetKey === 'topic'
  const planning = kind === 'planning' && type.presetKey === 'project'
  if (!research && !planning) return null
  const all = entityTypesInOrder(doc)
  const tasksType = planning ? (all.find((t) => t.presetKey === 'task') ?? null) : null
  // The home type first, then the rest in sidebar order; tasks stay off the map.
  const memberTypes = [type, ...all.filter((t) => t.id !== type.id && t.id !== tasksType?.id)]
  return {
    kind: 'ideas',
    home: type,
    memberTypes,
    categories: IDEA_CATEGORIES,
    categoryOf: ideaCategory,
    mentions: true,
    tasksType,
    words: {
      map: 'Connections map',
      focus: `${type.name} focus`,
      ties: 'Connections',
      tie: 'connection',
      tieTitle: 'Connection',
      open: 'Open full page',
      noTies: 'Nothing connected yet. Add a connection on the right, or @mention it in some text.',
      onlyTasks: planning
        ? 'Only tasks so far — they’re listed on the right. People, ideas and notes connected to it, or to one of its tasks, show here.'
        : undefined,
      noNetwork: 'Nothing is connected yet.',
      empty: `Add a ${type.name.toLowerCase()} to start your map.`,
    },
  }
}

export const memberIds = (scheme: Scheme): ReadonlySet<ID> =>
  new Set(scheme.memberTypes.map((t) => t.id))
