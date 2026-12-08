import { describe, expect, it } from 'vitest'
import { mentionToken } from '../core/mentions'
import { preview } from '../core/outline'
import {
  applyTextSize,
  loadDocumentDefaults,
  loadTextSize,
  saveDocumentDefaults,
  saveTextSize,
  startingSetup,
} from './preferences'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

describe('preferences (P1, D81)', () => {
  it('remembers the app text size and applies it to the page', () => {
    const s = memoryStorage()
    expect(loadTextSize(s)).toBe('standard')
    saveTextSize(s, 'larger')
    expect(loadTextSize(s)).toBe('larger')
    const root = document.createElement('html')
    applyTextSize(root, 'largest')
    expect(root.style.fontSize).toBe('125%')
    applyTextSize(root, 'standard')
    expect(root.style.fontSize).toBe('')
  })

  it('starts new documents from your defaults, but scripts keep their font and size', () => {
    const s = memoryStorage()
    saveDocumentDefaults(s, { font: 'garamond', size: 14, page: 'a4', view: 'page' })
    const d = loadDocumentDefaults(s)
    expect(startingSetup('novel', d)).toEqual({
      font: 'garamond',
      size: 14,
      page: 'a4',
      view: 'page',
    })
    expect(startingSetup('screenplay', d)).toEqual({ page: 'a4', view: 'page' })
    expect(startingSetup('novel', {})).toEqual({})
  })

  it('previews notes without the @ of mentions (P7)', () => {
    const text = `Ask ${mentionToken('e1', 'Nell')} about it`
    expect(preview({ nodes: [{ id: 'n', text, children: [] }] } as never)).toBe('Ask Nell about it')
  })
})

describe('sidebar hidden (D108)', () => {
  it('is shown unless hidden, and remembers', async () => {
    const { loadSidebarHidden, saveSidebarHidden } = await import('./preferences')
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as unknown as Storage
    expect(loadSidebarHidden(storage)).toBe(false)
    saveSidebarHidden(storage, true)
    expect(loadSidebarHidden(storage)).toBe(true)
    saveSidebarHidden(storage, false)
    expect(loadSidebarHidden(storage)).toBe(false)
    expect(loadSidebarHidden(undefined)).toBe(false)
  })
})

describe('manuscript write mode (D110)', () => {
  it('reads unless writing was chosen, and remembers', async () => {
    const { loadManuscriptWrite, saveManuscriptWrite } = await import('./preferences')
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as unknown as Storage
    expect(loadManuscriptWrite(storage)).toBe(false)
    saveManuscriptWrite(storage, true)
    expect(loadManuscriptWrite(storage)).toBe(true)
    saveManuscriptWrite(storage, false)
    expect(loadManuscriptWrite(storage)).toBe(false)
  })
})
