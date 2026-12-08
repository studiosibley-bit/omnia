/**
 * Preferences kept on this computer (audit P1, D81), like the colour theme:
 *  - the app's text size, for easier reading;
 *  - defaults for new documents (font, size, paper, view).
 * Nothing in your spaces changes when these do.
 */
import type { PaperSize, WritingKind, WritingSettings } from '../core/model/types'
import { isScript } from '../core/writing'

/* ---------- App text size ---------- */

export type TextSize = 'standard' | 'larger' | 'largest'

export const TEXT_SIZES: Array<{ value: TextSize; label: string; scale: number }> = [
  { value: 'standard', label: 'Standard', scale: 1 },
  { value: 'larger', label: 'Larger', scale: 1.125 },
  { value: 'largest', label: 'Largest', scale: 1.25 },
]

const TEXT_KEY = 'studio.textSize'

export function loadTextSize(storage: Storage | undefined): TextSize {
  try {
    const v = storage?.getItem(TEXT_KEY)
    return TEXT_SIZES.some((t) => t.value === v) ? (v as TextSize) : 'standard'
  } catch {
    return 'standard'
  }
}

export function saveTextSize(storage: Storage | undefined, size: TextSize) {
  try {
    storage?.setItem(TEXT_KEY, size)
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}

/** Everything sized in rem (text, spacing) grows with the root size. */
export function applyTextSize(root: HTMLElement, size: TextSize) {
  const scale = TEXT_SIZES.find((t) => t.value === size)?.scale ?? 1
  root.style.fontSize = scale === 1 ? '' : `${scale * 100}%`
}

/* ---------- Defaults for new documents ---------- */

export interface DocumentDefaults {
  font?: string
  /** Points. */
  size?: number
  page?: Exclude<PaperSize, 'custom'>
  view?: 'continuous' | 'page'
}

const DOC_KEY = 'studio.documentDefaults'

export function loadDocumentDefaults(storage: Storage | undefined): DocumentDefaults {
  try {
    const v = JSON.parse(storage?.getItem(DOC_KEY) ?? '{}') as unknown
    return v && typeof v === 'object' ? (v as DocumentDefaults) : {}
  } catch {
    return {}
  }
}

export function saveDocumentDefaults(storage: Storage | undefined, d: DocumentDefaults) {
  try {
    storage?.setItem(DOC_KEY, JSON.stringify(d))
  } catch {
    /* Not saved. */
  }
}

/**
 * The page setup a new document of this kind starts with: your defaults on
 * top of the kind's own. Scripts keep their standard font and size.
 */
export function startingSetup(kind: WritingKind, d: DocumentDefaults): WritingSettings {
  const s: WritingSettings = {}
  if (d.page) s.page = d.page
  if (d.view) s.view = d.view
  if (!isScript(kind)) {
    if (d.font) s.font = d.font
    if (d.size) s.size = d.size
  }
  return s
}

export function browserStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

/* ---------- Focus mode (D105) ---------- */

export interface FocusOptions {
  /** Keep the line you're on in the middle of the screen. */
  typewriter: boolean
  /** Fade every paragraph but the one you're in. */
  dim: boolean
}

const FOCUS_KEY = 'studio.focusOptions'
export const DEFAULT_FOCUS: FocusOptions = { typewriter: true, dim: false }

export function loadFocusOptions(storage: Storage | undefined): FocusOptions {
  try {
    const v = JSON.parse(storage?.getItem(FOCUS_KEY) ?? '{}') as Partial<FocusOptions> | null
    return {
      typewriter: typeof v?.typewriter === 'boolean' ? v.typewriter : DEFAULT_FOCUS.typewriter,
      dim: typeof v?.dim === 'boolean' ? v.dim : DEFAULT_FOCUS.dim,
    }
  } catch {
    return DEFAULT_FOCUS
  }
}

export function saveFocusOptions(storage: Storage | undefined, o: FocusOptions) {
  try {
    storage?.setItem(FOCUS_KEY, JSON.stringify(o))
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}

/* ---------- Smart punctuation (D107) ---------- */

const SMART_KEY = 'studio.smartPunctuation'

/** Curly quotes, em dashes and "…" as you type. On unless turned off. */
export function loadSmartPunctuation(storage: Storage | undefined): boolean {
  try {
    return storage?.getItem(SMART_KEY) !== 'off'
  } catch {
    return true
  }
}

export function saveSmartPunctuation(storage: Storage | undefined, on: boolean) {
  try {
    if (on) storage?.removeItem(SMART_KEY)
    else storage?.setItem(SMART_KEY, 'off')
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}

/* ---------- Sidebar (D108) ---------- */

const SIDEBAR_KEY = 'studio.sidebarHidden'

/** Is the main sidebar tucked away (⌘\)? Shown unless hidden. */
export function loadSidebarHidden(storage: Storage | undefined): boolean {
  try {
    return storage?.getItem(SIDEBAR_KEY) === 'yes'
  } catch {
    return false
  }
}

export function saveSidebarHidden(storage: Storage | undefined, hidden: boolean) {
  try {
    if (hidden) storage?.setItem(SIDEBAR_KEY, 'yes')
    else storage?.removeItem(SIDEBAR_KEY)
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}

const MANUSCRIPT_KEY = 'studio.manuscriptWrite'

/** Does the Manuscript tab open for writing straight through (D110)? Reading, unless chosen. */
export function loadManuscriptWrite(storage: Storage | undefined): boolean {
  try {
    return storage?.getItem(MANUSCRIPT_KEY) === 'yes'
  } catch {
    return false
  }
}

export function saveManuscriptWrite(storage: Storage | undefined, write: boolean) {
  try {
    if (write) storage?.setItem(MANUSCRIPT_KEY, 'yes')
    else storage?.removeItem(MANUSCRIPT_KEY)
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}

const STORY_HEAD_KEY = 'studio.storyHeaderFolded'

/** The story header folded to one line on the Overview too (D113). */
export function loadStoryHeadFolded(storage: Storage | undefined): boolean {
  try {
    return storage?.getItem(STORY_HEAD_KEY) === 'yes'
  } catch {
    return false
  }
}

export function saveStoryHeadFolded(storage: Storage | undefined, folded: boolean) {
  try {
    if (folded) storage?.setItem(STORY_HEAD_KEY, 'yes')
    else storage?.removeItem(STORY_HEAD_KEY)
  } catch {
    /* Not saved; it still applies until the app is closed. */
  }
}
