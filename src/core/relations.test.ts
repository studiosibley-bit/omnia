import { describe, expect, it } from 'vitest'
import {
  isMutualKind,
  RELATION_SUGGESTIONS,
  relationCategory,
  relationGroup,
  roleOfOther,
  roleToLink,
} from './relations'

describe('relationship words', () => {
  it('say what the other person is, from either side', () => {
    // Stored: Ben — parent of → Ana.
    expect(roleOfOther('parent of', 'in')).toBe('parent') // on Ana's page, Ben is her parent
    expect(roleOfOther('parent of', 'out')).toBe('child') // on Ben's page, Ana is his child
    expect(roleOfOther('works for', 'out')).toBe('boss')
    expect(roleOfOther('works for', 'in')).toBe('employee')
    // Words we don't know the other side of still read correctly.
    expect(roleOfOther('pastor of', 'in')).toBe('pastor')
    expect(roleOfOther('pastor of', 'out', 'Ben Sibley')).toBe('Ben is their pastor')
    expect(roleOfOther('lives at', 'in')).toBe('lives at')
    expect(roleOfOther('lives at', 'out', 'Maren Ashvale')).toBe('Maren lives at')
    expect(roleOfOther('sister of', 'out', 'Maren', false)).toBe('sister')
    expect(roleOfOther('meets at', 'out', 'The Order of the Lamp')).toBe('Order meets at')
    expect(roleOfOther('sibling', 'in')).toBe('sibling')
    expect(roleOfOther('Coworker', 'out')).toBe('coworker')
  })

  it('group people into family, friends and work', () => {
    expect(relationGroup('spouse')).toBe('family')
    expect(relationGroup('neighbour')).toBe('friends')
    expect(relationGroup('boss of')).toBe('work')
    expect(relationGroup('rival')).toBe('other')
  })

  it('know which read the same both ways', () => {
    expect(isMutualKind('friend')).toBe(true)
    expect(isMutualKind('coworker')).toBe(true)
    expect(isMutualKind('parent of')).toBe(false)
  })
})

describe('“Ben is Ana’s …”', () => {
  it('stores the role as a link from Ben to Ana that reads right on both pages', () => {
    expect(roleToLink('doctor')).toEqual({ kind: 'doctor of', directed: true })
    expect(roleOfOther('doctor of', 'in')).toBe('doctor') // on Ana's page
    expect(roleOfOther('doctor of', 'out')).toBe('patient') // on Ben's page
    expect(roleToLink('employee')).toEqual({ kind: 'works for', directed: true })
    expect(roleOfOther('works for', 'in')).toBe('employee')
    expect(roleOfOther('works for', 'out')).toBe('boss')
    expect(roleToLink('Sibling')).toEqual({ kind: 'sibling', directed: false })
    expect(roleToLink('pastor')).toEqual({ kind: 'pastor of', directed: true })
  })
})

describe('relationship categories (map colours)', () => {
  it('sort relationships into colour families by their words', () => {
    expect(relationCategory('sibling')).toBe('family')
    expect(relationCategory('sister of')).toBe('family')
    expect(relationCategory('best friend')).toBe('friendship')
    expect(relationCategory('spouse')).toBe('romance')
    expect(relationCategory('rival')).toBe('rivalry')
    expect(relationCategory('mentor of')).toBe('mentorship')
    expect(relationCategory('member of')).toBe('professional')
    expect(relationCategory('lives at')).toBe('other')
  })
})

describe('connection suggestions per space kind', () => {
  it('offers idea words in research and planning, not story ones', () => {
    expect(RELATION_SUGGESTIONS.research).toContain('example of')
    expect(RELATION_SUGGESTIONS.research).not.toContain('rival')
    expect(RELATION_SUGGESTIONS.planning).toContain('depends on')
    expect(RELATION_SUGGESTIONS.planning).not.toContain('mentor of')
    expect(isMutualKind('see also')).toBe(true)
  })
})
