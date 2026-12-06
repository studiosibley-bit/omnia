/** The example spaces (D101): one for each kind of space, everything filled in. */
import type { SpaceKind } from '../model/types'
import type { OpContext } from '../ops'
import type { ExampleResult } from './kit'
import { buildPlanningExample } from './planning'
import { buildResearchExample } from './research'
import { buildStoryExample } from './story'

export type { ExampleResult, ExamplePicture } from './kit'

export const EXAMPLES: Array<{
  kind: SpaceKind
  label: string
  build: (ctx: OpContext) => ExampleResult
}> = [
  { kind: 'story', label: 'Story world (The Lantern Coast)', build: buildStoryExample },
  { kind: 'planning', label: 'Planning (The Hollis Family Reunion)', build: buildPlanningExample },
  { kind: 'research', label: 'Research (Lighthouses)', build: buildResearchExample },
]
