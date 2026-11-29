/**
 * Ready-made fields offered by "Add a field", per kind of entry (D37).
 * People think "add a birthday", not "add a date field" — so the dialog offers
 * named fields that already know what kind of value they hold.
 */
import type { FieldKind } from './model/types'

export interface FieldSuggestion {
  label: string
  kind: FieldKind
  hint: string
}

const s = (label: string, kind: FieldKind, hint: string): FieldSuggestion => ({ label, kind, hint })

const NOTES = s('Notes', 'longText', 'Anything worth remembering')
const LINK = s('Link', 'url', 'A website or email address')

const BY_TYPE: Record<string, FieldSuggestion[]> = {
  person: [
    s('Phone', 'text', 'A number to call or text'),
    s('Email', 'url', 'Opens your email app'),
    s('Birthday', 'date', 'So you never miss it'),
    s('Job', 'text', 'What they do, and where'),
    s('Address', 'longText', 'Where they live'),
    s('Website', 'url', 'Their site or profile'),
    s('How we met', 'longText', 'The story of it'),
    s('Likes', 'longText', 'Gift ideas, favourite things'),
    NOTES,
  ],
  character: [
    s('Age', 'text', 'How old they are'),
    s('Occupation', 'text', 'What they do'),
    s('Appearance', 'longText', 'How they look and carry themselves'),
    s('Personality', 'longText', 'How they come across'),
    s('Goals', 'longText', 'What they want'),
    s('Fears', 'longText', 'What they dread'),
    s('Secrets', 'longText', 'What they hide'),
    s('Voice', 'longText', 'How they speak — words they’d use'),
    s('History', 'longText', 'Where they come from'),
  ],
  location: [
    s('Atmosphere', 'longText', 'What it feels like to be there'),
    s('History', 'longText', 'What happened here'),
    s('Who lives here', 'longText', 'People, creatures, factions'),
    s('Climate', 'text', 'Weather and seasons'),
    s('Dangers', 'longText', 'What to watch out for'),
    s('Secrets', 'longText', 'What few people know'),
  ],
  organization: [
    s('Goals', 'longText', 'What the group wants'),
    s('Founded', 'date', 'When it began'),
    s('Symbol', 'text', 'Their sign, colours or motto'),
    s('Rules', 'outline', 'What members must do'),
    s('History', 'longText', 'How they came to be'),
    s('Secrets', 'longText', 'What they hide'),
  ],
  event: [
    s('Cause', 'longText', 'Why it happened'),
    s('Consequences', 'longText', 'What it changed'),
    s('Who was there', 'longText', 'People involved'),
  ],
  task: [s('Where', 'text', 'A place or address'), LINK, NOTES],
  project: [
    s('Goal', 'longText', 'What “done” looks like'),
    s('Deadline', 'date', 'When it needs to be finished'),
    s('Budget', 'text', 'How much to spend'),
    LINK,
    NOTES,
  ],
  idea: [
    s('Why', 'longText', 'What makes it worth doing'),
    s('Next step', 'text', 'The smallest way to start'),
    LINK,
  ],
  source: [
    s('Author', 'text', 'Who made it'),
    s('Year', 'text', 'When it was published'),
    s('Publisher', 'text', 'Who published it'),
    LINK,
    NOTES,
  ],
  topic: [
    s('Key facts', 'outline', 'The essentials, as bullets'),
    s('Open questions', 'longText', 'What you still want to know'),
    LINK,
  ],
}

const GENERAL = [
  NOTES,
  LINK,
  s('Date', 'date', 'A day that matters'),
  s('Bullets', 'outline', 'Points, like Notes'),
]

/**
 * Fields to offer for this kind of entry — always the full list, including
 * ones it already has (a person can have two phone numbers).
 */
export function fieldSuggestions(presetKey: string | undefined): FieldSuggestion[] {
  const list = [...(BY_TYPE[presetKey ?? ''] ?? []), ...GENERAL]
  const seen = new Set<string>()
  return list.filter((f) => {
    const k = f.label.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** "Something else": the few kinds of value a person actually thinks in. */
export const SIMPLE_KINDS: Array<{ kind: FieldKind; label: string }> = [
  { kind: 'text', label: 'Words' },
  { kind: 'longText', label: 'Paragraph' },
  { kind: 'date', label: 'Date' },
  { kind: 'url', label: 'Link' },
]
