import { describe, expect, it } from 'vitest'
import {
  BUILT_IN,
  DEFAULT_PREFS,
  encouragementFor,
  encouragementPool,
  loadEncouragementPrefs,
  VERSES,
} from './encouragement'

describe('encouragements (D59)', () => {
  it('shows your own first, then the built-in lines, and verses only if chosen', () => {
    const own = [{ id: 'o1', text: 'Keep going, Mom!' }]
    expect(encouragementPool({ ...DEFAULT_PREFS, own })).toHaveLength(1 + BUILT_IN.length)
    expect(encouragementPool({ ...DEFAULT_PREFS, verses: true })).toHaveLength(
      BUILT_IN.length + VERSES.length,
    )
    expect(encouragementPool({ ...DEFAULT_PREFS, builtIn: false, own })).toEqual(own)
  })
  it('is the same all day, moves on with “another”, and can be turned off', () => {
    const a = encouragementFor(DEFAULT_PREFS, 100)
    expect(encouragementFor(DEFAULT_PREFS, 100)).toEqual(a)
    expect(encouragementFor(DEFAULT_PREFS, 100, 1)).not.toEqual(a)
    expect(encouragementFor({ ...DEFAULT_PREFS, show: false }, 100)).toBeNull()
    expect(encouragementFor({ ...DEFAULT_PREFS, builtIn: false }, 100)).toBeNull()
  })
  it('survives a broken saved setting', () => {
    expect(loadEncouragementPrefs({ getItem: () => '{oops' })).toEqual(DEFAULT_PREFS)
  })
})
