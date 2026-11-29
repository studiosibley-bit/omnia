/**
 * Real calendar dates, typed naturally: "today", "tomorrow", "fri",
 * "next week", "in 3 days", "14 March", "Mar 14 2027", "2027-03-14".
 *
 * Dates are whole days (no times). A "day number" counts days since
 * 1970-01-01, so comparing and sorting is simple arithmetic and immune to
 * time zones and daylight saving.
 */

const DAY_MS = 86_400_000

export function dayNumber(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
}

export function dayToDate(day: number): Date {
  const u = new Date(day * DAY_MS)
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())
}

export function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export function isoToDay(iso: string): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return Math.floor(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / DAY_MS)
}

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function weekdayIndex(word: string): number {
  const w = word.toLowerCase().replace(/\.$/, '')
  if (w.length < 3) return -1
  return WEEKDAYS.findIndex(
    (d) =>
      w.startsWith(d) &&
      ('sunday monday tuesday wednesday thursday friday saturday tues thur thurs weds'.includes(
        w,
      ) ||
        w.length === 3),
  )
}

function monthIndex(word: string): number {
  const w = word.toLowerCase().replace(/\.$/, '')
  if (w.length < 3) return -1
  return MONTHS.findIndex((m) => w.startsWith(m))
}

function dayOf(y: number, m: number, d: number): number | null {
  const date = new Date(Date.UTC(y, m, d))
  if (date.getUTCMonth() !== m || date.getUTCDate() !== d) return null // e.g. 31 Feb
  return Math.floor(date.getTime() / DAY_MS)
}

/**
 * Understand a typed date. Returns the day, or null if it isn't one.
 * `monthFirst` decides "3/4" (true: March 4, US) vs (false: 3 April).
 */
export function parseRealDate(
  text: string,
  now: Date = new Date(),
  monthFirst = typeof navigator !== 'undefined' && /^en-US/i.test(navigator.language),
): number | null {
  const t = text.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ')
  if (!t) return null
  const today = dayNumber(now)
  const year = now.getFullYear()

  if (t === 'today' || t === 'tonight' || t === 'tod') return today
  if (t === 'tomorrow' || t === 'tmrw' || t === 'tmr') return today + 1
  if (t === 'yesterday') return today - 1
  if (t === 'next week') return today + 7
  if (t === 'this weekend' || t === 'weekend') return today + ((6 - now.getDay() + 7) % 7)

  let m = t.match(/^in (\d{1,3}) (day|days|week|weeks|month|months)$/)
  if (m) {
    const n = +m[1]!
    if (m[2]!.startsWith('day')) return today + n
    if (m[2]!.startsWith('week')) return today + n * 7
    return dayOf(year, now.getMonth() + n, Math.min(now.getDate(), 28)) ?? null
  }
  if (t === 'next month') return dayOf(year, now.getMonth() + 1, Math.min(now.getDate(), 28))

  // Weekdays: "fri" → the coming Friday (today if it's Friday); "next fri" → the one after today.
  m = t.match(/^(next |this )?([a-z]+)$/)
  if (m) {
    const wd = weekdayIndex(m[2]!)
    if (wd >= 0) {
      let diff = (wd - now.getDay() + 7) % 7
      if (m[1] === 'next ' && diff === 0) diff = 7
      return today + diff
    }
  }

  // ISO: 2027-03-14
  m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return dayOf(+m[1]!, +m[2]! - 1, +m[3]!)

  // Numeric: 14/3, 14/3/2027, 3/14/27
  m = t.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/)
  if (m) {
    const a = +m[1]!
    const b = +m[2]!
    const [mo, d] = monthFirst ? [a, b] : [b, a]
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : year
    const day = dayOf(y, mo - 1, d)
    if (day === null) return null
    return !m[3] && day < today ? dayOf(y + 1, mo - 1, d) : day
  }

  // Month names: "14 march", "march 14", "mar 14 2027", "14th of march"
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?(?: of)? ([a-z.]+)(?: (\d{4}))?$/) ?? null
  let d: number | undefined
  let mo = -1
  let y: number | undefined
  if (m) {
    d = +m[1]!
    mo = monthIndex(m[2]!)
    y = m[3] ? +m[3] : undefined
  } else {
    const n = t.match(/^([a-z.]+) (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/)
    if (n) {
      mo = monthIndex(n[1]!)
      d = +n[2]!
      y = n[3] ? +n[3] : undefined
    }
  }
  if (mo >= 0 && d) {
    const day = dayOf(y ?? year, mo, d)
    if (day === null) return null
    // No year given and it's already passed: they mean next year.
    return y === undefined && day < today ? dayOf(year + 1, mo, d) : day
  }
  return null
}

/** "Today", "Tomorrow", "Fri", "4 Dec", "4 Dec 2027" — how a due date reads in lists. */
export function relativeDay(day: number, now: Date = new Date(), locale?: string): string {
  const today = dayNumber(now)
  const diff = day - today
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const date = dayToDate(day)
  if (diff > 1 && diff < 7) return date.toLocaleDateString(locale, { weekday: 'short' })
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  })
}

/** The date written out in full, for storing as the field's label. */
export function longDay(day: number, locale?: string): string {
  return dayToDate(day).toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * "Call Mum tomorrow" → { title: "Call Mum", due: <tomorrow> }.
 * Only a date phrase at the very end counts (optionally after "on", "by",
 * "due"), so a title like "Plan Friday party" isn't mangled.
 */
export function parseTaskInput(
  text: string,
  now: Date = new Date(),
): { title: string; due: number | null } {
  const words = text.trim().split(/\s+/)
  for (let take = Math.min(4, words.length - 1); take >= 1; take--) {
    const phrase = words.slice(-take).join(' ')
    const due = parseRealDate(phrase, now, false)
    if (due === null) continue
    let rest = words.slice(0, -take)
    if (rest.length > 1 && /^(on|by|due)$/i.test(rest[rest.length - 1]!)) rest = rest.slice(0, -1)
    const title = rest.join(' ')
    if (title) return { title, due }
  }
  return { title: text.trim(), due: null }
}
