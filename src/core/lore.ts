/**
 * Lore: the guided questions that help you build a believable world without
 * facing a blank page. One Lore entry has a kind (Culture, Religion…); its
 * kind decides which questions are offered. Answers are stored as ordinary
 * long-text fields labelled with the question's short label, so nothing
 * unanswered is ever stored, and you can always add questions of your own.
 */

export const LORE_KINDS = [
  'Culture',
  'Religion or belief',
  'Species',
  'Magic or technology',
  'Artifact',
  'History or legend',
  'Other',
] as const
export type LoreKind = (typeof LORE_KINDS)[number]

export interface LorePrompt {
  /** Short label — also the label of the answer field. */
  label: string
  /** The question as shown to the writer. */
  question: string
}

const p = (label: string, question: string): LorePrompt => ({ label, question })

export const LORE_PROMPTS: Record<LoreKind, LorePrompt[]> = {
  Culture: [
    p('Values', 'What do they value most — and what do they look down on?'),
    p('Daily life', 'What does an ordinary day look like?'),
    p('Food', 'What do they eat, and what would they never eat?'),
    p('Manners', 'How do people greet each other? What counts as rude?'),
    p('Celebrations', 'What do they celebrate, and how?'),
    p('Coming of age', 'When is someone considered an adult, and how is it marked?'),
    p('Language', 'How do they speak? Any sayings, names or curses?'),
    p('Art & dress', 'What do they wear, make and sing?'),
    p('Outsiders', 'How do they treat strangers?'),
    p('Conflict', 'What do they argue about among themselves?'),
  ],
  'Religion or belief': [
    p('Core belief', 'What do followers believe about the world?'),
    p('Gods or powers', 'Who or what do they worship or fear?'),
    p('Rituals', 'What do believers do — daily, weekly, once in a lifetime?'),
    p('Holy days', 'Which days or seasons are sacred?'),
    p('Leaders', 'Who leads the faithful, and how are they chosen?'),
    p('Afterlife', 'What happens when you die?'),
    p('Taboos', 'What is forbidden?'),
    p('Divisions', 'What do believers disagree about? Any heresies?'),
    p('Followers', 'Who believes, and why?'),
  ],
  Species: [
    p('Appearance', 'What do they look like? What do others notice first?'),
    p('Lifespan', 'How long do they live, and how do they age?'),
    p('Senses & abilities', 'What can they do that others can’t?'),
    p('Weaknesses', 'What harms them or holds them back?'),
    p('Habitat', 'Where do they live?'),
    p('Diet', 'What do they eat?'),
    p('Society', 'Do they live alone, in families, in great nations?'),
    p('Reputation', 'How do other peoples see them — and is it fair?'),
  ],
  'Magic or technology': [
    p('How it works', 'In plain words, how does it work?'),
    p('Who can use it', 'Who can use it, and who can’t?'),
    p('Cost', 'What does it cost the user? Nothing should be free.'),
    p('Limits', 'What can it never do?'),
    p('Exceptions', 'Are there rare exceptions to the rules?'),
    p('Learning', 'How is it learned or built?'),
    p('Society', 'How does society treat it — and the people who use it?'),
  ],
  Artifact: [
    p('Appearance', 'What does it look like?'),
    p('Purpose', 'What does it do?'),
    p('Origin', 'Who made it, and why?'),
    p('Keepers', 'Who has held it, and how did it pass between them?'),
    p('Now', 'Where is it now, and who wants it?'),
    p('Legends', 'What do people say about it that isn’t quite true?'),
  ],
  'History or legend': [
    p('What happened', 'What happened, in a few sentences?'),
    p('When', 'When did it happen?'),
    p('Who', 'Who was involved?'),
    p('Memory', 'How is it remembered today?'),
    p('Truth', 'What really happened, versus what people believe?'),
    p('Consequences', 'What is different because of it?'),
  ],
  Other: [
    p('What it is', 'What is it, in a sentence or two?'),
    p('Why it matters', 'Why does it matter to the story?'),
  ],
}

/** The question for an answer field, if it's one of the kind's prompts. */
export function promptFor(kind: string | undefined, label: string): LorePrompt | undefined {
  const list = LORE_PROMPTS[(kind as LoreKind) ?? 'Other'] ?? []
  return list.find((x) => x.label.toLowerCase() === label.toLowerCase())
}
