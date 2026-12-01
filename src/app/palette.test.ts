import { describe, expect, it } from 'vitest'
import {
  appearanceCss,
  applyAppearance,
  contrast,
  DEFAULT_APPEARANCE,
  hexToHsl,
  hslToHex,
  loadAppearance,
  paletteTokens,
  PRESETS,
} from './palette'

const LIGHT_TEXT = '#17171c'
const DARK_TEXT = '#ededf0'

describe('colour themes (D57)', () => {
  it('round-trips colours', () => {
    for (const hex of ['#3b82f6', '#2f9e6b', '#e0703a', '#8b8b98']) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex)
    }
  })

  const palettes = [
    ...PRESETS.filter((p) => p.palette).map((p) => [p.name, p.palette!] as const),
    ['a pale custom yellow', { accent: '#fff3a0', tintHue: 55, tintStrength: 1 }] as const,
    ['a very dark custom', { accent: '#101030', tintHue: 240, tintStrength: 1 }] as const,
  ]

  it.each(palettes)('%s stays readable in light and dark', (_name, p) => {
    const light = paletteTokens(p, 'light')
    const surfaceL = light['--color-surface'] ?? '#ffffff'
    expect(contrast(light['--color-accent']!, surfaceL)).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#ffffff', light['--color-accent-fill']!)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(LIGHT_TEXT, light['--color-bg'] ?? '#f4f4f7')).toBeGreaterThanOrEqual(7)

    const dark = paletteTokens(p, 'dark')
    const surfaceD = dark['--color-surface'] ?? '#141519'
    expect(contrast(dark['--color-accent']!, surfaceD)).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#ffffff', dark['--color-accent-fill']!)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(DARK_TEXT, dark['--color-bg'] ?? '#0b0c0e')).toBeGreaterThanOrEqual(7)
  })

  it('never changes category colours, and Studio changes nothing', () => {
    expect(appearanceCss(DEFAULT_APPEARANCE)).toBe('')
    const css = appearanceCss({ ...DEFAULT_APPEARANCE, theme: 'ocean' })
    expect(css).toContain('--color-accent')
    expect(css).not.toContain('--color-cat-')
  })

  it('applies and removes itself on the page', () => {
    applyAppearance(document, { ...DEFAULT_APPEARANCE, theme: 'forest' })
    expect(document.documentElement.getAttribute('data-palette')).toBe('forest')
    expect(document.getElementById('studio-palette')?.textContent).toContain('--color-bg')
    applyAppearance(document, DEFAULT_APPEARANCE)
    expect(document.documentElement.hasAttribute('data-palette')).toBe(false)
    expect(document.getElementById('studio-palette')).toBeNull()
  })

  it('falls back safely on a broken saved setting', () => {
    expect(loadAppearance({ getItem: () => '{not json' })).toEqual(DEFAULT_APPEARANCE)
    expect(loadAppearance({ getItem: () => JSON.stringify({ theme: 'nope' }) }).theme).toBe(
      'studio',
    )
    expect(
      loadAppearance({
        getItem: () => JSON.stringify({ theme: 'custom', custom: { accent: 'red' } }),
      }).custom,
    ).toEqual(DEFAULT_APPEARANCE.custom)
  })
})
