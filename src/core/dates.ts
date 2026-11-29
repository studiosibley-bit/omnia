import type { FictionalDate } from './model/types'

/**
 * Turn a typed date into a timeline-sortable value. Until custom calendars land
 * (Stage 4), the sort key is the first number in the text — usually the year —
 * so "412 AE", "Spring of 412" and "3rd of Frostmoon, 412" all sort as 412.
 * A leading minus or "BC"/"BCE"/"before" makes it negative.
 */
export function parseFictionalDate(label: string): FictionalDate {
  const text = label.trim()
  const numbers = [...text.matchAll(/-?\d[\d,]*/g)].map((m) => m[0].replace(/,/g, ''))
  // Prefer a number that looks like a year (3+ digits), else the first number.
  const pick = numbers.find((n) => n.replace('-', '').length >= 3) ?? numbers[0]
  let sort = pick ? Number(pick) : 0
  if (sort > 0 && /\b(bc|bce|before)\b/i.test(text)) sort = -sort
  return { label: text, sort: Number.isFinite(sort) ? sort : 0 }
}
