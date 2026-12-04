import { describe, expect, it } from 'vitest'
import { plural, timeAgo } from './format'

describe('timeAgo', () => {
  const now = 1_800_000_000_000
  it('describes recent and older times', () => {
    expect(timeAgo(now - 10_000, now)).toBe('just now')
    expect(timeAgo(now - 5 * 60_000, now)).toMatch(/5 minutes ago/)
    expect(timeAgo(now - 3 * 3600_000, now)).toMatch(/3 hours ago/)
    expect(timeAgo(now - 24 * 3600_000, now)).toMatch(/yesterday/)
  })
})

describe('plural', () => {
  it('picks the right form', () => {
    expect(plural(1, 'entry', 'entries')).toBe('1 entry')
    expect(plural(3, 'entry', 'entries')).toBe('3 entries')
    expect(plural(0, 'space')).toBe('0 spaces')
  })
})

describe('withArticle', () => {
  it('picks a or an', async () => {
    const { withArticle } = await import('./format')
    expect(withArticle('event')).toBe('an event')
    expect(withArticle('idea')).toBe('an idea')
    expect(withArticle('task')).toBe('a task')
    expect(withArticle('Unicorn')).toBe('a Unicorn')
    expect(withArticle('umbrella')).toBe('an umbrella')
  })
})
