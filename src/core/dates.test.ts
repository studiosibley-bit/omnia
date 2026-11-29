import { describe, expect, it } from 'vitest'
import { parseFictionalDate } from './dates'

describe('parseFictionalDate', () => {
  it.each([
    ['412 AE', 412],
    ['3rd of Frostmoon, 412 AE', 412],
    ['Spring, 1,204', 1204],
    ['44 BC', -44],
    ['-300', -300],
    ['The Long Night', 0],
    ['', 0],
  ])('%s → %d', (label, sort) => {
    expect(parseFictionalDate(label)).toEqual({ label: label.trim(), sort })
  })
})
