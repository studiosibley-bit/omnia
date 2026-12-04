/**
 * Page setup (D71): paper sizes, orientation, margins and fonts, worked out
 * from a document's settings. Used by the page layout view (and exports).
 */
import type { PaperSize, WritingSettings } from './model/types'

/** Portrait sizes, in inches. */
export const PAPERS: Array<{
  key: Exclude<PaperSize, 'custom'>
  label: string
  width: number
  height: number
}> = [
  { key: 'letter', label: 'Letter (8.5 × 11 in)', width: 8.5, height: 11 },
  { key: 'a4', label: 'A4 (210 × 297 mm)', width: 8.27, height: 11.69 },
  { key: 'legal', label: 'Legal (8.5 × 14 in)', width: 8.5, height: 14 },
  { key: 'a5', label: 'A5 (148 × 210 mm)', width: 5.83, height: 8.27 },
]

/** The page in inches, turned for landscape. */
export function pageSize(s: WritingSettings): { width: number; height: number } {
  const paper = PAPERS.find((p) => p.key === (s.page ?? 'letter'))
  let width = s.page === 'custom' ? clampInches(s.pageWidth ?? 8.5) : (paper?.width ?? 8.5)
  let height = s.page === 'custom' ? clampInches(s.pageHeight ?? 11) : (paper?.height ?? 11)
  if (s.orientation === 'landscape') [width, height] = [height, width]
  return { width, height }
}

const clampInches = (n: number) => Math.min(48, Math.max(2, n))

/** Margins in inches (four sides; older documents had one for all). */
export function marginsOf(s: WritingSettings) {
  const one = s.margin ?? 1
  const m = s.margins ?? { top: one, right: one, bottom: one, left: one }
  const page = pageSize(s)
  // Never so wide that nothing fits.
  const fit = (n: number, room: number) => Math.min(Math.max(0, n), room / 2 - 0.5)
  return {
    top: fit(m.top, page.height),
    bottom: fit(m.bottom, page.height),
    left: fit(m.left, page.width),
    right: fit(m.right, page.width),
  }
}

/** Fonts a document can use as its main font. */
export const DOC_FONTS: Array<{ key: string; label: string; stack: string }> = [
  {
    key: 'serif',
    label: 'Georgia (serif)',
    stack: 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif',
  },
  { key: 'times', label: 'Times New Roman', stack: '"Times New Roman", Times, serif' },
  {
    key: 'garamond',
    label: 'Garamond',
    stack: 'Garamond, "EB Garamond", "Times New Roman", serif',
  },
  {
    key: 'palatino',
    label: 'Palatino',
    stack: '"Palatino Linotype", Palatino, "Book Antiqua", serif',
  },
  { key: 'sans', label: 'Inter (sans)', stack: '"Inter Variable", Inter, system-ui, sans-serif' },
  {
    key: 'helvetica',
    label: 'Helvetica / Arial',
    stack: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  },
  {
    key: 'courier',
    label: 'Courier (typewriter)',
    stack: '"Courier Prime", "Courier New", Courier, monospace',
  },
]

export function fontStack(font: string | undefined): string {
  return (DOC_FONTS.find((f) => f.key === font) ?? DOC_FONTS[0]!).stack
}

/** CSS pixels per inch (the screen's idea of an inch). */
export const PX_PER_INCH = 96

/** The set text sizes, in points, offered everywhere a size is chosen (any other can be typed). */
export const TEXT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72]
export const MIN_TEXT_SIZE = 4
export const MAX_TEXT_SIZE = 200

/** A typed size ("13", "10.5pt") → points, or undefined if it isn't one. Halves allowed. */
export function parseTextSize(text: string): number | undefined {
  const n = Number.parseFloat(text.replace(',', '.'))
  if (!Number.isFinite(n)) return undefined
  return Math.min(MAX_TEXT_SIZE, Math.max(MIN_TEXT_SIZE, Math.round(n * 2) / 2))
}
