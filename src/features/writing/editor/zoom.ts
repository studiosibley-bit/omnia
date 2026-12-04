/**
 * Page zoom: pinching (or ⌘/Ctrl + scroll) over the pages zooms just the
 * pages, never the whole app. Shared by every document and remembered between
 * visits on this device.
 */
import { useSyncExternalStore } from 'react'

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3
const KEY = 'story-studio:page-zoom'

const clamp = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

let zoom = (() => {
  try {
    const n = Number(localStorage.getItem(KEY))
    return n ? clamp(n) : 1
  } catch {
    return 1
  }
})()
const listeners = new Set<() => void>()

export function getPageZoom() {
  return zoom
}

export function setPageZoom(next: number) {
  // Snap to 100% near it, so it's easy to get back to actual size.
  let z = clamp(next)
  if (Math.abs(z - 1) < 0.03) z = 1
  if (z === zoom) return
  zoom = z
  try {
    localStorage.setItem(KEY, String(z))
  } catch {
    /* zoom just isn't remembered */
  }
  listeners.forEach((l) => l())
}

export function usePageZoom() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getPageZoom,
    getPageZoom,
  )
}
