import { describe, expect, it } from 'vitest'
import {
  applyThemePreference,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
} from './theme'

describe('theme preference', () => {
  it('defaults to dark when nothing is stored', () => {
    expect(loadThemePreference({ getItem: () => null })).toBe('dark')
    expect(loadThemePreference(undefined)).toBe('dark')
  })

  it('round-trips a saved preference', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    }
    saveThemePreference(storage, 'dark')
    expect(loadThemePreference(storage)).toBe('dark')
  })

  it('ignores garbage values', () => {
    expect(loadThemePreference({ getItem: () => 'purple' })).toBe('dark')
  })

  it('survives storage that throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadThemePreference(throwing)).toBe('dark')
    expect(() => saveThemePreference(throwing, 'light')).not.toThrow()
  })

  it('applies and clears the data-theme attribute', () => {
    const el = document.createElement('html')
    applyThemePreference(el, 'dark')
    expect(el.dataset.theme).toBe('dark')
    applyThemePreference(el, 'system')
    expect(el.hasAttribute('data-theme')).toBe(false)
  })

  it('resolves system preference', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
