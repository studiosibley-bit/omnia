/** Playlist helpers (D59). */

/** "YouTube", "Spotify"… from a link, to show where it plays. */
export function serviceOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (/youtu\.?be/.test(host)) return 'YouTube'
    if (host.includes('spotify')) return 'Spotify'
    if (host.includes('music.apple')) return 'Apple Music'
    if (host.includes('soundcloud')) return 'SoundCloud'
    if (host.includes('bandcamp')) return 'Bandcamp'
    if (host.includes('amazon')) return 'Amazon Music'
    return host
  } catch {
    return null
  }
}

/** A link is kept only if it's a real web address. */
export function cleanUrl(raw: string): string | undefined {
  const t = raw.trim()
  if (!t) return undefined
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`
  try {
    const u = new URL(withScheme)
    return u.hostname.includes('.') ? u.toString() : undefined
  } catch {
    return undefined
  }
}
