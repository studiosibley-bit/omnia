/**
 * In the desktop app, web links open in your own browser (D100). The app's
 * window can't show other websites itself, so without this a song link or a
 * website on an entry would do nothing.
 */
import { isTauri } from '@tauri-apps/api/core'

const OUTSIDE = /^(https?:|mailto:)/i

export function openLinksInBrowser(): void {
  if (!isTauri()) return
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return
    const a = (e.target as Element | null)?.closest?.('a[href]')
    const href = a?.getAttribute('href')
    if (!a || !href || !OUTSIDE.test(href)) return
    // Clicking a link while writing places the cursor; it doesn't follow it.
    if (a.closest('[contenteditable="true"]')) return
    e.preventDefault()
    void import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(href))
  })
}
