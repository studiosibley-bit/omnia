/**
 * Born and died, in story time (D119, writer review P3-2): "Wren, 17" beside a
 * scene, and a warning when someone is in a scene before they're born or after
 * they've died.
 *
 * Dates are free text, like a scene's time ("Year 395", "Spring 412 AE"). An age
 * needs a year on both sides: the first number of three digits or more, as the
 * timeline uses to sort dates (D51). A scene set on "Day 3" gets no age rather than
 * a wrong one. In the same year, before/after is only judged when both are written
 * the same way ("Year 412, day 3" against "Year 412, day 9").
 */
import type { Entity, FictionalDate, FieldValue } from './model/types'
import { compareKeys, timeKey } from './storyTime'

const BORN = /^(born|birth|date of birth|birthday)$/i
const DIED = /^(died|death|date of death)$/i

/** The year in a story date, or null if it has none (no number of 3+ digits). */
export function yearOf(label: string | null | undefined): number | null {
  const text = (label ?? '').trim()
  const m = /(?<![\d-])(-?)(\d{3,})/.exec(text.replace(/(\d),(\d{3})/g, '$1$2'))
  if (!m) return null
  let year = Number(m[2])
  if (m[1] === '-' || /\b(bc|bce|before)\b/i.test(text)) year = -year
  return year
}

const labelOf = (v: FieldValue | undefined): string | null => {
  if (typeof v === 'string') return v.trim() || null
  if (v && typeof v === 'object' && 'label' in v) return (v as FictionalDate).label.trim() || null
  return null
}

/** A character's birth and death dates as written, from Born and Died (or fields so named). */
export function lifeDates(e: Entity): { born: string | null; died: string | null } {
  const find = (key: 'born' | 'died', label: RegExp) =>
    labelOf(
      (e.fields.find((f) => f.key === key) ?? e.fields.find((f) => label.test(f.label.trim())))
        ?.value,
    )
  return { born: find('born', BORN), died: find('died', DIED) }
}

/** Is `a` before (-1), after (1), or not clearly either (0) of `b`? */
function order(a: string, b: string): -1 | 0 | 1 {
  const ya = yearOf(a)
  const yb = yearOf(b)
  if (ya === null || yb === null) return 0
  if (ya !== yb) return ya < yb ? -1 : 1
  const ka = timeKey(a)
  const kb = timeKey(b)
  if (!ka || !kb || ka.length !== kb.length) return 0
  const c = compareKeys(ka, kb)
  return c < 0 ? -1 : c > 0 ? 1 : 0
}

/** How old someone is at a story time, or null if that can't be told (or they're not alive). */
export function ageAt(e: Entity, when: string | null | undefined): number | null {
  const { born, died } = lifeDates(e)
  const y = yearOf(when)
  const b = yearOf(born)
  if (y === null || b === null || y < b) return null
  if (died && when && order(when, died) > 0) return null
  return y - b
}

/** Whether someone can be in a scene at this time: not born yet, or already dead. */
export function lifeProblem(
  e: Entity,
  when: string | null | undefined,
): { kind: 'unborn' | 'dead'; date: string } | null {
  if (!when) return null
  const { born, died } = lifeDates(e)
  if (born && order(when, born) < 0) return { kind: 'unborn', date: born }
  if (died && order(when, died) > 0) return { kind: 'dead', date: died }
  return null
}
