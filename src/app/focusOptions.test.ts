/** Focus mode's aids are remembered on this computer (D105). */
import { describe, expect, it } from 'vitest'
import { DEFAULT_FOCUS, loadFocusOptions, saveFocusOptions } from './preferences'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size
    },
  }
}

describe('Focus options', () => {
  it('start with typewriter on and dimming off', () => {
    expect(loadFocusOptions(memory())).toEqual(DEFAULT_FOCUS)
    expect(DEFAULT_FOCUS).toEqual({ typewriter: true, dim: false })
  })

  it('are remembered, and odd stored values fall back to the defaults', () => {
    const s = memory()
    saveFocusOptions(s, { typewriter: false, dim: true })
    expect(loadFocusOptions(s)).toEqual({ typewriter: false, dim: true })
    s.setItem('studio.focusOptions', '{"dim":"yes"}')
    expect(loadFocusOptions(s)).toEqual(DEFAULT_FOCUS)
    s.setItem('studio.focusOptions', 'not json')
    expect(loadFocusOptions(s)).toEqual(DEFAULT_FOCUS)
  })
})
