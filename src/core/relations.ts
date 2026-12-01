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
  'see also',
  'contrasts with',
  'same as',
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

/** Kinds offered when connecting things, by kind of entry or space. */
export const RELATION_SUGGESTIONS: Record<'person' | 'story' | 'research' | 'planning', string[]> =
  {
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
    // Research & notes: how ideas and sources connect.
    research: [
      'related to',
      'part of',
      'example of',
      'see also',
      'source for',
      'supports',
      'contradicts',
      'contrasts with',
      'leads to',
      'caused by',
      'based on',
      'same as',
    ],
    // Planning: how projects, tasks and ideas connect.
    planning: [
      'related to',
      'part of',
      'depends on',
      'blocks',
      'follow-up to',
      'for',
      'idea for',
      'same as',
    ],
  }

/** The wording the "add a connection" dialog uses, by kind of space. */
export const CONNECTION_WORDS: Record<
  'story' | 'research' | 'planning',
  { title: string; question: string; example: string }
> = {
  story: {
    title: 'relationship',
    question: 'how are they related?',
    example: 'sister, rival, mentor of',
  },
  research: {
    title: 'connection',
    question: 'how are they connected?',
    example: 'part of, source for',
  },
  planning: {
    title: 'connection',
    question: 'how are they connected?',
    example: 'part of, depends on',
  },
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

/* ------------------------------------------------------------------ */
/* Connection categories for research & planning maps (D44)           */
/* ------------------------------------------------------------------ */

export type IdeaCategory =
  'structure' | 'evidence' | 'cause' | 'work' | 'related' | 'mentions' | 'other'

export const IDEA_CATEGORIES: Array<{ key: IdeaCategory; label: string; color: string }> = [
  { key: 'structure', label: 'Part of', color: 'violet' },
  { key: 'evidence', label: 'Evidence & sources', color: 'blue' },
  { key: 'cause', label: 'Cause & order', color: 'orange' },
  { key: 'work', label: 'Work', color: 'green' },
  { key: 'related', label: 'Related', color: 'teal' },
  { key: 'mentions', label: 'Mentions', color: 'amber' },
  { key: 'other', label: 'Other', color: 'rose' },
]

const IDEA_WORDS: Array<[IdeaCategory, RegExp]> = [
  ['mentions', /^mentions$/],
  [
    'structure',
    /\b(part of|member of|contains|within|inside|belongs|sub-?topic|chapter of|section of)\b/,
  ],
  [
    'evidence',
    /\b(supports?|contradicts?|source|cites?|based on|evidence|proves?|quotes?|refutes?|reference|according)\b/,
  ],
  [
    'cause',
    /\b(leads? to|caused? by|causes|depends? on|blocks?|follow-?up|before|after|results? in|because)\b/,
  ],
  ['work', /\b(for|assigned|owner|owns|project|task|works?|helps?|responsible)\b/],
  ['related', /\b(related|see also|same as|contrasts?|example|similar|like|compare|versus|vs)\b/],
]

/** Which colour family a research/planning connection belongs to. */
export function ideaCategory(kind: string): IdeaCategory {
  const k = kind.trim().toLowerCase()
  for (const [cat, re] of IDEA_WORDS) if (re.test(k)) return cat
  // People's relationships (parent of, friend…) in a planning space.
  if (relationCategory(k) !== 'other' || PERSON_ROLES.some((r) => k.startsWith(r))) return 'related'
  return 'other'
}

/** How a research/planning connection reads from the other end. */
const IDEA_INVERSE: Record<string, string> = {
  'part of': 'contains',
  'member of': 'has member',
  supports: 'supported by',
  contradicts: 'contradicted by',
  'source for': 'source',
  'based on': 'basis for',
  'leads to': 'comes from',
  'caused by': 'causes',
  'depends on': 'needed by',
  blocks: 'blocked by',
  'follow-up to': 'followed by',
  'example of': 'has example',
  'idea for': 'has idea',
  for: 'has',
  involves: 'involved in',
}

/**
 * What the other entry is to this one, for research & planning maps (shown
 * after its name). 'in' = other → this, so the kind describes the other as is
 * ("Zebras · part of" on Zoo Animals). 'out' = this → other, so it's turned
 * around ("Zoo Animals · contains" on Zebras).
 */
export function ideaRoleOfOther(kind: string, direction: 'in' | 'out', directed = true): string {
  const k = kind.trim().toLowerCase()
  if (!directed || isMutualKind(k) || direction === 'in') return k
  // A word we don't know the other side of ("helping out") reads as typed.
  return IDEA_INVERSE[k] ?? k
}

/**
 * The right wording for a connection row: people and story worlds read as
 * roles ("mentor", "Ben is their doctor"); research and planning entries as
 * connections ("part of", "contains").
 */
export function connectionRole(
  kind: string,
  direction: 'in' | 'out',
  selfName: string,
  directed: boolean,
  asIdeas: boolean,
): string {
  return asIdeas
    ? ideaRoleOfOther(kind, direction, directed)
    : roleOfOther(kind, direction, selfName, directed)
}

/* ------------------------------------------------------------------ */
/* Hierarchy: "part of" between two of the same kind (D44)            */
/* ------------------------------------------------------------------ */

/** "Part of" between two entries of the same kind makes one the parent. */
export const isHierarchy = (kind: string, sameType: boolean) =>
  sameType && kind.trim().toLowerCase() === 'part of'

/**
 * What the other entry is in the hierarchy, from this one's side:
 * 'in' (other → part of → this) = a "sub-topic"; 'out' = the "parent topic".
 */
export function hierarchyRole(direction: 'in' | 'out', typeName: string): string {
  const t = typeName.trim().toLowerCase()
  return direction === 'in' ? `sub-${t}` : `parent ${t}`
}

/**
 * The label on a hierarchy line: "sub-topic of", or "parent topic of" when
 * it's read from the parent's side (the parent is the one selected).
 */
export const hierarchyLabel = (typeName: string, fromParent = false) =>
  fromParent
    ? `parent ${typeName.trim().toLowerCase()} of`
    : `sub-${typeName.trim().toLowerCase()} of`
