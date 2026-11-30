/**
 * The words for relationships (D37): which read the same both ways, how each
 * reads from the other side, and how people's relationships group together.
 *
 * Stored links say "Ben — parent of → Ana". On Ana's page Ben is her "parent";
 * on Ben's page Ana is his "child". Mutual kinds (sibling, friend…) read the
 * same from both sides.
 */

const MUTUAL = new Set([
  'family',
  'sibling',
  'siblings',
  'partner',
  'spouse',
  'cousin',
  'friend',
  'friends',
  'best friend',
  'neighbour',
  'neighbor',
  'coworker',
  'colleague',
  'classmate',
  'rival',
  'rivals',
  'enemy',
  'enemies',
  'ally',
  'allies',
  'related to',
])

/** Relationships that read the same from both sides. */
export function isMutualKind(kind: string): boolean {
  return MUTUAL.has(kind.trim().toLowerCase())
}

/**
 * For a one-way kind: what the *other* person is, seen from each end.
 *   kind "parent of": the one it points to is the "child"; the one it comes from is the "parent".
 */
const ROLES: Record<string, { target: string; source: string }> = {
  'parent of': { target: 'child', source: 'parent' },
  'child of': { target: 'parent', source: 'child' },
  'grandparent of': { target: 'grandchild', source: 'grandparent' },
  'grandchild of': { target: 'grandparent', source: 'grandchild' },
  'aunt or uncle of': { target: 'niece or nephew', source: 'aunt or uncle' },
  'boss of': { target: 'employee', source: 'boss' },
  'works for': { target: 'boss', source: 'employee' },
  'teacher of': { target: 'student', source: 'teacher' },
  'student of': { target: 'teacher', source: 'student' },
  'mentor of': { target: 'mentee', source: 'mentor' },
  'doctor of': { target: 'patient', source: 'doctor' },
  'client of': { target: 'provider', source: 'client' },
  'member of': { target: 'group', source: 'member' },
  'leader of': { target: 'led group', source: 'leader' },
}

/**
 * What the other entry is to this one, in plain words.
 * `direction` is from this entry's side: 'out' = this entry → other.
 */
export function roleOfOther(
  kind: string,
  direction: 'in' | 'out',
  selfName = 'This',
  directed = true,
): string {
  const k = kind.trim().toLowerCase()
  const stem = k.replace(/ of$/, '')
  // Two-way links read the same from both sides ("sister of" → "sister").
  if (isMutualKind(k) || !directed) return stem
  const role = ROLES[k]
  if (role) return direction === 'out' ? role.target : role.source
  // A word we don't know the other side of: say it plainly, from this side.
  //   "Ben — pastor of → Ana":  Ana's page "pastor";  Ben's page "Ben is their pastor"
  //   "Maren — lives at → Light": Light's page "lives at"; Maren's page "Maren lives at"
  // A short name: "Maren Ashvale" → "Maren", "The Order of the Lamp" → "Order".
  const words = selfName.trim().split(/\s+/)
  const self = (/^(the|a|an)$/i.test(words[0] ?? '') ? words[1] : words[0]) || 'This'
  if (direction === 'in') return k.endsWith(' of') ? stem : k
  return k.endsWith(' of') ? `${self} is their ${stem}` : `${self} ${k}`
}

/** Roles offered when connecting people: "Ben is Ana's …". */
export const PERSON_ROLES = [
  'parent',
  'child',
  'sibling',
  'partner',
  'spouse',
  'grandparent',
  'grandchild',
  'cousin',
  'friend',
  'neighbour',
  'coworker',
  'boss',
  'employee',
  'teacher',
  'student',
  'doctor',
  'client',
]

/**
 * "Ben is Ana's <role>" → the link to store, from Ben to Ana. Mutual roles
 * (sibling, friend…) read the same both ways; others become "<role> of".
 */
export function roleToLink(role: string): { kind: string; directed: boolean } {
  const r = role.trim().toLowerCase()
  if (isMutualKind(r)) return { kind: r, directed: false }
  if (r === 'employee') return { kind: 'works for', directed: true }
  if (r === 'works for' || r.endsWith(' of')) return { kind: r, directed: true }
  return { kind: `${r} of`, directed: true }
}

export type RelationGroup = 'family' | 'friends' | 'work' | 'other'

const GROUPS: Record<Exclude<RelationGroup, 'other'>, string[]> = {
  family: [
    'family',
    'parent of',
    'child of',
    'sibling',
    'siblings',
    'partner',
    'spouse',
    'grandparent of',
    'grandchild of',
    'cousin',
    'aunt or uncle of',
  ],
  friends: ['friend', 'friends', 'best friend', 'neighbour', 'neighbor', 'classmate'],
  work: [
    'coworker',
    'colleague',
    'boss of',
    'works for',
    'client of',
    'teacher of',
    'student of',
    'mentor of',
    'doctor of',
  ],
}

export function relationGroup(kind: string): RelationGroup {
  const k = kind.trim().toLowerCase()
  for (const [group, kinds] of Object.entries(GROUPS)) {
    if (kinds.includes(k)) return group as RelationGroup
  }
  return 'other'
}

export const GROUP_LABELS: Record<RelationGroup, string> = {
  family: 'Family',
  friends: 'Friends',
  work: 'Work',
  other: 'Other',
}

/** Kinds offered when connecting someone, by kind of entry. */
export const RELATION_SUGGESTIONS: Record<'person' | 'story', string[]> = {
  person: [
    'family',
    'parent of',
    'child of',
    'sibling',
    'partner',
    'spouse',
    'grandparent of',
    'cousin',
    'friend',
    'neighbour',
    'coworker',
    'boss of',
    'works for',
    'client of',
    'teacher of',
  ],
  story: [
    'friend',
    'family',
    'sibling',
    'parent of',
    'child of',
    'partner',
    'rival',
    'enemy',
    'ally',
    'mentor of',
    'member of',
    'leader of',
    'works for',
  ],
}

/* ------------------------------------------------------------------ */
/* Relationship categories for the map (D43): each has a colour        */
/* ------------------------------------------------------------------ */

export type RelationCategory =
  'family' | 'friendship' | 'romance' | 'rivalry' | 'professional' | 'mentorship' | 'other'

export const RELATION_CATEGORIES: Array<{ key: RelationCategory; label: string; color: string }> = [
  { key: 'family', label: 'Family', color: 'blue' },
  { key: 'friendship', label: 'Friendship', color: 'green' },
  { key: 'romance', label: 'Romantic', color: 'rose' },
  { key: 'rivalry', label: 'Rivalry', color: 'orange' },
  { key: 'professional', label: 'Professional', color: 'violet' },
  { key: 'mentorship', label: 'Mentorship', color: 'amber' },
  { key: 'other', label: 'Other', color: 'teal' },
]

const CATEGORY_WORDS: Array<[RelationCategory, RegExp]> = [
  [
    'romance',
    /\b(partner|spouse|husband|wife|lover|love|crush|romance|romantic|dating|betrothed|fianc|ex)\b/,
  ],
  ['rivalry', /\b(rival|enemy|enemies|foe|nemesis|feud|hates?)\b/],
  ['mentorship', /\b(mentor|mentee|teacher|student|apprentice|master|pupil|tutor)/],
  [
    'family',
    /\b(family|parent|child|sibling|sister|brother|mother|father|son|daughter|cousin|aunt|uncle|grand|niece|nephew)/,
  ],
  ['friendship', /\b(friend|friends|neighbou?r|ally|allies|classmate|companion)/],
  [
    'professional',
    /\b(boss|works?|employ|cowork|colleague|client|member|leader|captain|serves|partner in|crew|guild|order)/,
  ],
]

/** Which colour family a relationship belongs to, from its words. */
export function relationCategory(kind: string): RelationCategory {
  const k = kind.trim().toLowerCase()
  for (const [cat, re] of CATEGORY_WORDS) if (re.test(k)) return cat
  return 'other'
}

export const RELATION_STATUSES = ['Active', 'Strained', 'Over', 'Unknown']
