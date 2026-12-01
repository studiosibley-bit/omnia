/**
 * Encouragements (D59): a short line to keep going — one a day on the
 * overview, and one after a writing sprint. Built-in lines, optional Bible
 * verses (King James Version, public domain), and your own favourites.
 * A preference kept on this computer, like the colour theme.
 */

export interface Encouragement {
  id: string
  text: string
  /** Who said it, or the verse reference. */
  source?: string
  verse?: boolean
}

export const BUILT_IN: Encouragement[] = [
  { id: 'b1', text: 'Write the messy version first. You can’t edit a blank page.' },
  { id: 'b2', text: 'A little every day adds up to a whole book.' },
  { id: 'b3', text: 'Your story matters — only you can tell it the way you will.' },
  { id: 'b4', text: 'Today, just get it down. You can make it beautiful later.' },
  { id: 'b5', text: 'Every writer you admire once wrote a first chapter they didn’t like.' },
  { id: 'b6', text: 'One scene at a time. That’s how every story gets finished.' },
  { id: 'b7', text: 'Be kind to your draft. It’s doing its best.' },
  { id: 'b8', text: 'The words you write today didn’t exist yesterday.' },
]

export const VERSES: Encouragement[] = [
  {
    id: 'v1',
    text: 'Write the vision, and make it plain upon tables, that he may run that readeth it.',
    source: 'Habakkuk 2:2',
    verse: true,
  },
  {
    id: 'v2',
    text: 'Commit thy works unto the LORD, and thy thoughts shall be established.',
    source: 'Proverbs 16:3',
    verse: true,
  },
  {
    id: 'v3',
    text: 'I can do all things through Christ which strengtheneth me.',
    source: 'Philippians 4:13',
    verse: true,
  },
  {
    id: 'v4',
    text: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.',
    source: 'Galatians 6:9',
    verse: true,
  },
  {
    id: 'v5',
    text: 'Whatsoever thy hand findeth to do, do it with thy might.',
    source: 'Ecclesiastes 9:10',
    verse: true,
  },
]

export interface EncouragementPrefs {
  show: boolean
  builtIn: boolean
  verses: boolean
  own: Encouragement[]
}

export const DEFAULT_PREFS: EncouragementPrefs = {
  show: true,
  builtIn: true,
  verses: false,
  own: [],
}

const KEY = 'studio.encouragements'

export function loadEncouragementPrefs(
  storage: Pick<Storage, 'getItem'> | undefined,
): EncouragementPrefs {
  try {
    const raw = storage?.getItem(KEY)
    if (!raw) return DEFAULT_PREFS
    const v = JSON.parse(raw) as Partial<EncouragementPrefs>
    return {
      show: v.show !== false,
      builtIn: v.builtIn !== false,
      verses: v.verses === true,
      own: Array.isArray(v.own)
        ? v.own.filter((e) => e && typeof e.text === 'string' && typeof e.id === 'string')
        : [],
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function saveEncouragementPrefs(
  storage: Pick<Storage, 'setItem'> | undefined,
  prefs: EncouragementPrefs,
) {
  try {
    storage?.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // ignore
  }
}

/** Everything that can be shown, given the choices. Your own come first. */
export function encouragementPool(p: EncouragementPrefs): Encouragement[] {
  return [...p.own, ...(p.builtIn ? BUILT_IN : []), ...(p.verses ? VERSES : [])]
}

/** One for the day (the same all day), moved along by `offset` ("another one"). */
export function encouragementFor(
  p: EncouragementPrefs,
  day: number,
  offset = 0,
): Encouragement | null {
  const pool = encouragementPool(p)
  if (!p.show || pool.length === 0) return null
  return pool[(((day + offset) % pool.length) + pool.length) % pool.length]!
}

/** Days since 1970 in local time — a new encouragement each morning. */
export const today = (now = new Date()) =>
  Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000)
