import { describe, expect, it } from 'vitest'
import { matchScore } from './match'

describe('matchScore', () => {
  it('ranks exact, prefix, word-start and substring matches in that order', () => {
    const scores = ['Saltmere', 'Saltmere Docks', 'Old Saltmere', 'Basalt Cliffs'].map((t) =>
      matchScore(t, 'saltmere'),
    )
    expect(scores[0]).toBeGreaterThan(scores[1]!)
    expect(scores[1]).toBeGreaterThan(scores[2]!)
    expect(matchScore('Basalt Cliffs', 'salt')).toBeGreaterThan(0)
    expect(matchScore('Old Saltmere', 'salt')).toBeGreaterThan(matchScore('Basalt Cliffs', 'salt'))
  })

  it('does not fuzzy-match scattered letters', () => {
    expect(matchScore('Maren Ashvale', 'salt')).toBe(0)
  })

  it('ignores case and accents and falls back to keywords', () => {
    expect(matchScore('Ilsé', 'ilse')).toBeGreaterThan(0)
    expect(matchScore('Maren', 'keep', ['keeper'])).toBe(0.3)
    expect(matchScore('Maren', '')).toBe(1)
  })
})
