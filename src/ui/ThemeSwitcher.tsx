import { useState } from 'react'
import {
  applyThemePreference,
  loadThemePreference,
  saveThemePreference,
  type ThemePreference,
} from '../app/theme'
import { Segmented } from './Segmented'

const options: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function ThemeSwitcher() {
  const [pref, setPref] = useState<ThemePreference>(() => loadThemePreference(safeStorage()))

  function choose(next: ThemePreference) {
    setPref(next)
    applyThemePreference(document.documentElement, next)
    saveThemePreference(safeStorage(), next)
  }

  return <Segmented label="Theme" options={options} value={pref} onChange={choose} />
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
