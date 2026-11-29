/*
 * Guards for the design tokens:
 *  1. Light, dark and "system dark" define exactly the same tokens.
 *  2. The explicit dark theme and the system-dark fallback are identical.
 *  3. Key text/background pairs meet WCAG contrast in both themes.
 */
// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8')

function block(startMarker: string, from = 0): Record<string, string> {
  const start = css.indexOf(startMarker, from)
  if (start < 0) throw new Error(`Block not found: ${startMarker}`)
  const open = css.indexOf('{', start + startMarker.length - 1)
  const close = css.indexOf('}', open)
  const body = css.slice(open + 1, close)
  const vars: Record<string, string> = {}
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    vars[m[1]!] = m[2]!.trim()
  }
  return vars
}

const light = block(":root[data-theme='light'] {")
const dark = block(":root[data-theme='dark'] {")
const systemDark = block(':root:not([data-theme]) {')

describe('theme token parity', () => {
  it('defines the same tokens in light and dark', () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
  })

  it('keeps the system-dark fallback identical to the dark theme', () => {
    expect(systemDark).toEqual(dark)
  })
})

function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// [foreground, background, minimum ratio]
const pairs: Array<[string, string, number]> = [
  ['--color-text', '--color-bg', 7],
  ['--color-text', '--color-surface', 7],
  ['--color-text', '--color-surface-raised', 7],
  ['--color-text-muted', '--color-bg', 4.5],
  ['--color-text-muted', '--color-surface', 4.5],
  ['--color-text-muted', '--color-surface-sunken', 4.5],
  ['--color-text-faint', '--color-bg', 3],
  ['--color-accent', '--color-bg', 4.5],
  ['--color-accent', '--color-surface', 4.5],
  ['--color-accent', '--color-surface-raised', 4.5],
  ['--color-accent', '--color-accent-soft', 4.5], // tag text on tag background
  ['--color-text-on-accent', '--color-accent-fill', 4.5],
  ['--color-text-on-accent', '--color-accent-fill-hover', 4.5],
  ['--color-text', '--color-surface-hover', 7],
  ['--color-danger', '--color-surface', 4.5],
  ['--color-success', '--color-surface', 4.5],
  ['--color-warning', '--color-surface', 4.5],
  ['--color-info', '--color-surface', 4.5],
  ['--color-focus', '--color-bg', 3],
  // Category colours are used for icons, dots and tag text.
  ['--color-cat-violet', '--color-surface', 4.5],
  ['--color-cat-blue', '--color-surface', 4.5],
  ['--color-cat-teal', '--color-surface', 4.5],
  ['--color-cat-green', '--color-surface', 4.5],
  ['--color-cat-amber', '--color-surface', 4.5],
  ['--color-cat-orange', '--color-surface', 4.5],
  ['--color-cat-rose', '--color-surface', 4.5],
]

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme contrast', (_name, theme) => {
  it.each(pairs)('%s on %s ≥ %d:1', (fg, bg, min) => {
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(min)
  })
})
