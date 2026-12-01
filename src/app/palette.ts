/**
 * Colour themes (D57) — purely visual. A theme is an accent colour and,
 * optionally, a tint for the backgrounds; it's laid over the design tokens
 * (styles/tokens.css) as a small generated stylesheet, in both light and dark
 * mode. Category colours (the colours of entry types, subplots…) never change,
 * since they mean something. Nothing in your spaces is touched: the choice is
 * kept on this device, and "Studio" puts everything back as it was.
 */

export interface Palette {
  /** Accent: buttons, links, the selected tab. */
  accent: string
  /** Hue (0–360) to tint the backgrounds with, or null for plain neutrals. */
  tintHue: number | null
  /** How strongly to tint, 0–1. */
  tintStrength: number
}

export interface Appearance {
  /** A preset's key, or 'custom'. */
  theme: string
  custom: Palette
}

export interface ThemePreset {
  key: string
  name: string
  description: string
  /** null: the app's own colours, untouched. */
  palette: Palette | null
}

export const PRESETS: ThemePreset[] = [
  { key: 'studio', name: 'Studio', description: 'The original violet', palette: null },
  {
    key: 'ocean',
    name: 'Ocean',
    description: 'Cool blues',
    palette: { accent: '#3b82f6', tintHue: 215, tintStrength: 0.55 },
  },
  {
    key: 'forest',
    name: 'Forest',
    description: 'Calm greens',
    palette: { accent: '#2f9e6b', tintHue: 150, tintStrength: 0.45 },
  },
  {
    key: 'ember',
    name: 'Ember',
    description: 'Warm orange',
    palette: { accent: '#e0703a', tintHue: 22, tintStrength: 0.4 },
  },
  {
    key: 'rose',
    name: 'Rose',
    description: 'Soft pinks',
    palette: { accent: '#d9467a', tintHue: 340, tintStrength: 0.4 },
  },
  {
    key: 'parchment',
    name: 'Parchment',
    description: 'Old paper and ink',
    palette: { accent: '#a8732a', tintHue: 38, tintStrength: 0.75 },
  },
  {
    key: 'midnight',
    name: 'Midnight',
    description: 'Deep navy',
    palette: { accent: '#7aa2ff', tintHue: 226, tintStrength: 1 },
  },
  {
    key: 'graphite',
    name: 'Graphite',
    description: 'Quiet greys',
    palette: { accent: '#8b8b98', tintHue: null, tintStrength: 0 },
  },
]

export const DEFAULT_APPEARANCE: Appearance = {
  theme: 'studio',
  custom: { accent: '#6d5ce7', tintHue: null, tintStrength: 0.5 },
}

const STORAGE_KEY = 'studio.appearance'
const STYLE_ID = 'studio-palette'

/* ---------- Colour maths ---------- */

type HSL = { h: number; s: number; l: number }

export function hexToHsl(hex: string): HSL {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1]!, 16) : 0x6d5ce7
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToHex({ h, s, l }: HSL): string {
  const sat = Math.max(0, Math.min(100, s)) / 100
  const lig = Math.max(0, Math.min(100, l)) / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

/** Move lightness until the colour reads against `bg` at `ratio` (darker or lighter). */
function readable(c: HSL, bg: string, ratio: number, darker: boolean): HSL {
  let out = { ...c }
  for (let i = 0; i < 60 && contrast(hslToHex(out), bg) < ratio; i++) {
    out = { ...out, l: out.l + (darker ? -1.5 : 1.5) }
  }
  return out
}

/* ---------- Tokens for a palette ---------- */

export type Tokens = Record<string, string>

const LIGHT_BG = '#ffffff'
const DARK_SURFACE = '#141519'

export function paletteTokens(p: Palette, mode: 'light' | 'dark'): Tokens {
  const base = hexToHsl(p.accent)
  const grey = base.s < 12
  const s = grey ? base.s : Math.max(base.s, 45)
  const t: Tokens = {}

  if (mode === 'light') {
    const accent = readable({ h: base.h, s, l: Math.min(base.l, 48) }, LIGHT_BG, 4.6, true)
    const fill = readable({ ...accent }, '#ffffff', 4.6, true)
    t['--color-accent'] = hslToHex(accent)
    t['--color-accent-hover'] = hslToHex({ ...accent, l: accent.l - 6 })
    t['--color-accent-fill'] = hslToHex(fill)
    t['--color-accent-fill-hover'] = hslToHex({ ...fill, l: fill.l - 6 })
    t['--color-accent-soft'] = hslToHex({ h: base.h, s: grey ? 4 : s * 0.75, l: 94 })
    t['--color-focus'] = hslToHex(accent)
    t['--color-selection'] = hslToHex({ h: base.h, s: grey ? 6 : s * 0.7, l: 87 })
  } else {
    const accent = readable({ h: base.h, s, l: Math.max(base.l, 70) }, DARK_SURFACE, 6, false)
    const fill = readable({ h: base.h, s: Math.min(s, 70), l: 52 }, '#ffffff', 4.5, true)
    t['--color-accent'] = hslToHex(accent)
    t['--color-accent-hover'] = hslToHex({ ...accent, l: accent.l + 6 })
    t['--color-accent-fill'] = hslToHex(fill)
    t['--color-accent-fill-hover'] = hslToHex({ ...fill, l: fill.l - 5 })
    t['--color-accent-soft'] = hslToHex({ h: base.h, s: grey ? 4 : s * 0.4, l: 17 })
    t['--color-focus'] = hslToHex(accent)
    t['--color-selection'] = hslToHex({ h: base.h, s: grey ? 6 : s * 0.35, l: 28 })
  }

  if (p.tintHue !== null && p.tintStrength > 0) {
    const h = p.tintHue
    const k = Math.max(0, Math.min(1, p.tintStrength))
    const tone = (sat: number, l: number) => hslToHex({ h, s: sat * k, l })
    if (mode === 'light') {
      t['--color-bg'] = tone(30, 95.5)
      t['--color-surface'] = tone(40, 99)
      t['--color-surface-raised'] = tone(40, 99.5)
      t['--color-surface-sunken'] = tone(24, 92)
      t['--color-surface-hover'] = tone(24, 91)
      t['--color-border'] = tone(20, 87)
      t['--color-border-strong'] = tone(16, 79)
    } else {
      t['--color-bg'] = tone(38, 5)
      t['--color-surface'] = tone(30, 9)
      t['--color-surface-raised'] = tone(26, 12)
      t['--color-surface-sunken'] = tone(32, 6)
      t['--color-surface-hover'] = tone(24, 14)
      t['--color-border'] = tone(20, 16)
      t['--color-border-strong'] = tone(16, 22)
    }
  }
  return t
}

/** The palette an appearance stands for (null: the app's own colours). */
export function paletteOf(a: Appearance): Palette | null {
  if (a.theme === 'custom') return a.custom
  return PRESETS.find((p) => p.key === a.theme)?.palette ?? null
}

const block = (selector: string, t: Tokens) =>
  `${selector} {\n${Object.entries(t)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')}\n}`

/**
 * The stylesheet for an appearance. Light first, then dark (pinned), then dark
 * (following the system) — later rules win at equal strength, and these beat
 * the base tokens.
 */
export function appearanceCss(a: Appearance): string {
  const p = paletteOf(a)
  if (!p) return ''
  return [
    block(':root[data-palette]', paletteTokens(p, 'light')),
    block(":root[data-palette][data-theme='dark']", paletteTokens(p, 'dark')),
    `@media (prefers-color-scheme: dark) {\n${block(
      ':root[data-palette]:not([data-theme])',
      paletteTokens(p, 'dark'),
    )}\n}`,
  ].join('\n')
}

export function applyAppearance(doc: Document, a: Appearance): void {
  const css = appearanceCss(a)
  let el = doc.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!css) {
    el?.remove()
    doc.documentElement.removeAttribute('data-palette')
    return
  }
  if (!el) {
    el = doc.createElement('style')
    el.id = STYLE_ID
    doc.head.appendChild(el)
  }
  el.textContent = css
  doc.documentElement.setAttribute('data-palette', a.theme)
}

function isPalette(v: unknown): v is Palette {
  const p = v as Palette
  return (
    !!p &&
    typeof p.accent === 'string' &&
    /^#[0-9a-f]{6}$/i.test(p.accent) &&
    (p.tintHue === null || typeof p.tintHue === 'number') &&
    typeof p.tintStrength === 'number'
  )
}

export function loadAppearance(storage: Pick<Storage, 'getItem'> | undefined): Appearance {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_APPEARANCE
    const v = JSON.parse(raw) as Partial<Appearance>
    const theme =
      typeof v.theme === 'string' &&
      (v.theme === 'custom' || PRESETS.some((p) => p.key === v.theme))
        ? v.theme
        : 'studio'
    return { theme, custom: isPalette(v.custom) ? v.custom : DEFAULT_APPEARANCE.custom }
  } catch {
    return DEFAULT_APPEARANCE // a broken setting never breaks the app
  }
}

export function saveAppearance(storage: Pick<Storage, 'setItem'> | undefined, a: Appearance) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(a))
  } catch {
    // ignore — it still applies for this session
  }
}
