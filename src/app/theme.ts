/**
 * Theme preference: "system" follows the OS, or the user can pin light/dark.
 * New installs start in dark — the primary, most-designed theme.
 * The choice is applied as <html data-theme="..."> (see styles/tokens.css).
 */

export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'studio.theme'
export const DEFAULT_THEME: ThemePreference = 'dark'

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function loadThemePreference(
  storage: Pick<Storage, 'getItem'> | undefined,
): ThemePreference {
  try {
    const value = storage?.getItem(STORAGE_KEY)
    return isThemePreference(value) ? value : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME // storage can be unavailable; never crash over a preference
  }
}

export function saveThemePreference(
  storage: Pick<Storage, 'setItem'> | undefined,
  pref: ThemePreference,
): void {
  try {
    storage?.setItem(STORAGE_KEY, pref)
  } catch {
    // ignore — the theme still applies for this session
  }
}

export function applyThemePreference(root: HTMLElement, pref: ThemePreference): void {
  if (pref === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', pref)
}

/** The theme actually on screen, given the preference and the OS setting. */
export function resolveTheme(pref: ThemePreference, systemPrefersDark: boolean): 'light' | 'dark' {
  if (pref === 'system') return systemPrefersDark ? 'dark' : 'light'
  return pref
}
