/**
 * Story structures offered when a plan is started (D34). Each lays out acts
 * and beats with a one-line hint; everything is ordinary, editable plan lines.
 * Hints are our own plain-language summaries of well-known shapes.
 */
import type { StructureKey } from './model/types'

export interface StructureBeat {
  title: string
  hint: string
}

export interface StructureAct {
  title: string
  hint: string
  beats: StructureBeat[]
}

export interface Structure {
  key: StructureKey
  name: string
  description: string
  acts: StructureAct[]
}

const b = (title: string, hint: string): StructureBeat => ({ title, hint })

export const STRUCTURES: Structure[] = [
  {
    key: 'three-act',
    name: 'Three acts',
    description: 'Beginning, middle and end. The classic shape, and a good default.',
    acts: [
      {
        title: 'Act 1 — Setup',
        hint: 'Who, where, and what they want',
        beats: [
          b('Opening', 'Show the hero’s ordinary world and what’s missing'),
          b('Inciting incident', 'Something knocks their life off course'),
          b('Turning point', 'They commit — there’s no going back'),
        ],
      },
      {
        title: 'Act 2 — Confrontation',
        hint: 'Obstacles grow; the stakes rise',
        beats: [
          b('Rising trouble', 'Each try makes things harder'),
          b('Midpoint', 'A big reveal or reversal changes the game'),
          b('Lowest point', 'All seems lost'),
        ],
      },
      {
        title: 'Act 3 — Resolution',
        hint: 'The final push, and what it costs',
        beats: [
          b('Climax', 'The decisive confrontation'),
          b('Resolution', 'The new normal; what changed'),
        ],
      },
    ],
  },
  {
    key: 'heros-journey',
    name: 'Hero’s Journey',
    description: 'A hero leaves home, is tested, and returns changed. Great for adventure.',
    acts: [
      {
        title: 'Departure',
        hint: 'Leaving the known world',
        beats: [
          b('Ordinary world', 'Life before the adventure'),
          b('Call to adventure', 'A problem or invitation appears'),
          b('Refusal', 'Fear or doubt holds them back'),
          b('Meeting the mentor', 'Someone gives advice, a gift or courage'),
          b('Crossing the threshold', 'They step into the unknown'),
        ],
      },
      {
        title: 'Initiation',
        hint: 'Tests in a strange world',
        beats: [
          b('Tests, allies, enemies', 'Learning the rules of the new world'),
          b('The approach', 'Preparing for the greatest danger'),
          b('The ordeal', 'Facing death or their deepest fear'),
          b('The reward', 'What they win by surviving'),
        ],
      },
      {
        title: 'Return',
        hint: 'Bringing it home',
        beats: [
          b('The road back', 'Consequences follow them'),
          b('Resurrection', 'A final test proves they’ve changed'),
          b('Return with the elixir', 'Home again, with something to share'),
        ],
      },
    ],
  },
  {
    key: 'save-the-cat',
    name: 'Save the Cat (15 beats)',
    description: 'A detailed beat-by-beat map. Popular for novels and screenplays.',
    acts: [
      {
        title: 'Act 1',
        hint: 'The world before, and the push into change',
        beats: [
          b('Opening image', 'A snapshot of the hero before'),
          b('Theme stated', 'Someone hints at the lesson to come'),
          b('Set-up', 'Their world, flaws and what’s at stake'),
          b('Catalyst', 'The event that changes everything'),
          b('Debate', 'Should they go? What will it cost?'),
        ],
      },
      {
        title: 'Act 2',
        hint: 'The new world, the midpoint, the fall',
        beats: [
          b('Break into two', 'They choose to act'),
          b('B story', 'A new relationship carries the theme'),
          b('Fun and games', 'The promise of the premise'),
          b('Midpoint', 'A false victory or false defeat'),
          b('Bad guys close in', 'Pressure from outside and inside'),
          b('All is lost', 'The worst moment'),
          b('Dark night of the soul', 'Despair, then a realisation'),
        ],
      },
      {
        title: 'Act 3',
        hint: 'Putting the lesson to work',
        beats: [
          b('Break into three', 'A new plan, using what they learned'),
          b('Finale', 'The plan, the twist, the win'),
          b('Final image', 'A mirror of the opening — changed'),
        ],
      },
    ],
  },
  {
    key: 'five-act',
    name: 'Five acts',
    description: 'Rise, peak and fall in five movements. Suits drama and tragedy.',
    acts: [
      {
        title: 'Act 1 — Exposition',
        hint: 'The world, the people, the tension under the surface',
        beats: [b('Opening', 'Who we follow and what’s at stake')],
      },
      {
        title: 'Act 2 — Rising action',
        hint: 'Complications pile up',
        beats: [b('Complication', 'A choice or event makes it harder')],
      },
      {
        title: 'Act 3 — Climax',
        hint: 'The turning point at the centre of the story',
        beats: [b('Turning point', 'Everything changes direction')],
      },
      {
        title: 'Act 4 — Falling action',
        hint: 'Consequences unwind',
        beats: [b('Reversal', 'What the turning point set in motion')],
      },
      {
        title: 'Act 5 — Resolution',
        hint: 'How it ends, and what it meant',
        beats: [b('Ending', 'The final outcome')],
      },
    ],
  },
  {
    key: 'seven-point',
    name: 'Seven-point',
    description: 'Plan backwards from the ending: seven key moments that mirror each other.',
    acts: [
      {
        title: 'Beginning',
        hint: 'Where the hero starts',
        beats: [
          b('Hook', 'Their starting state — the opposite of the ending'),
          b('Plot turn 1', 'Something sets the story moving'),
          b('Pinch 1', 'Pressure: the opposition shows its strength'),
        ],
      },
      {
        title: 'Middle',
        hint: 'From reacting to acting',
        beats: [b('Midpoint', 'They stop reacting and start acting')],
      },
      {
        title: 'End',
        hint: 'Earning the ending',
        beats: [
          b('Pinch 2', 'Everything goes wrong'),
          b('Plot turn 2', 'They find the last piece they need'),
          b('Resolution', 'The ending the hook promised'),
        ],
      },
    ],
  },
  {
    key: 'kishotenketsu',
    name: 'Kishōtenketsu',
    description: 'Four parts built on a twist rather than a conflict. Quiet, surprising stories.',
    acts: [
      { title: 'Ki — Introduction', hint: 'Meet the people and the place', beats: [] },
      { title: 'Shō — Development', hint: 'Deepen what we know; no big conflict yet', beats: [] },
      { title: 'Ten — Twist', hint: 'Something unexpected changes how we see it all', beats: [] },
      {
        title: 'Ketsu — Reconciliation',
        hint: 'The pieces come together in a new light',
        beats: [],
      },
    ],
  },
  {
    key: 'blank',
    name: 'Blank',
    description: 'Start with an empty page and build your own shape.',
    acts: [],
  },
]

export function findStructure(key: StructureKey): Structure {
  return STRUCTURES.find((s) => s.key === key) ?? STRUCTURES[STRUCTURES.length - 1]!
}
