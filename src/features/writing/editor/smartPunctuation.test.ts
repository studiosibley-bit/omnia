import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { loadSmartPunctuation, saveSmartPunctuation } from '../../../app/preferences'
import { documentExtensions } from './extensions'
import { smartenTyped } from './smartPunctuation'

describe('smartenTyped', () => {
  it.each([
    ['', '"', '“'],
    ['She said ', '"', 'She said “'],
    ['“Hello', '"', '“Hello”'],
    ['(', '"', '(“'],
    ['“Wait—', '"', '“Wait—”'],
    ['don', "'", 'don’'],
    ['he said ', "'", 'he said ‘'],
    ['‘Hi', "'", '‘Hi’'],
    ['so -', '-', 'so —'],
    ['and then..', '.', 'and then…'],
  ])('%j + %j → %j', (before, typed, after) => {
    expect(smartenTyped(before, typed)).toBe(after)
  })

  it('leaves everything else alone', () => {
    expect(smartenTyped('a', '-')).toBeUndefined()
    expect(smartenTyped('a.', '.')).toBeUndefined()
    expect(smartenTyped('word', 's')).toBeUndefined()
  })
})

describe('the switch', () => {
  it('is on unless turned off', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as unknown as Storage
    expect(loadSmartPunctuation(storage)).toBe(true)
    saveSmartPunctuation(storage, false)
    expect(loadSmartPunctuation(storage)).toBe(false)
    saveSmartPunctuation(storage, true)
    expect(loadSmartPunctuation(storage)).toBe(true)
    expect(loadSmartPunctuation(undefined)).toBe(true)
  })
})

describe('in the editor', () => {
  let editor: Editor | undefined
  afterEach(() => {
    editor?.destroy()
    window.localStorage.removeItem('studio.smartPunctuation')
  })

  /** Type one character at a time, the way input rules see it. */
  function type(e: Editor, text: string) {
    for (const ch of text) {
      const { from, to } = e.state.selection
      const handled = e.view.someProp('handleTextInput', (f) =>
        f(e.view, from, to, ch, () => e.state.tr.insertText(ch, from, to)),
      )
      if (!handled) e.view.dispatch(e.state.tr.insertText(ch, from, to))
    }
  }

  it('curls quotes and makes dashes as you type', () => {
    editor = new Editor({ extensions: documentExtensions() })
    editor.commands.focus('end')
    type(editor, `"It's late--" she said...`)
    expect(editor.getText()).toBe('“It’s late—” she said…')
  })

  it('does nothing when turned off', () => {
    window.localStorage.setItem('studio.smartPunctuation', 'off')
    editor = new Editor({ extensions: documentExtensions() })
    editor.commands.focus('end')
    type(editor, `"It's--"`)
    expect(editor.getText()).toBe(`"It's--"`)
  })

  it('Backspace straight after puts back what you typed', () => {
    editor = new Editor({ extensions: documentExtensions() })
    editor.commands.focus('end')
    type(editor, '5"')
    expect(editor.getText()).toBe('5”')
    editor.commands.undoInputRule()
    expect(editor.getText()).toBe('5"')
  })
})
