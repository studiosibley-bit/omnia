import { describe, expect, it } from 'vitest'
import { cleanUrl, serviceOf } from './songs'

describe('song links (D59)', () => {
  it('names where a link plays', () => {
    expect(serviceOf('https://www.youtube.com/watch?v=x')).toBe('YouTube')
    expect(serviceOf('https://youtu.be/x')).toBe('YouTube')
    expect(serviceOf('https://open.spotify.com/track/1')).toBe('Spotify')
    expect(serviceOf('https://music.apple.com/x')).toBe('Apple Music')
    expect(serviceOf(undefined)).toBeNull()
  })
  it('keeps only real web links, adding https:// when left off', () => {
    expect(cleanUrl('open.spotify.com/track/1')).toBe('https://open.spotify.com/track/1')
    expect(cleanUrl('not a link')).toBeUndefined()
    expect(cleanUrl('javascript:alert(1)')).toBeUndefined()
    expect(cleanUrl('')).toBeUndefined()
  })
})
