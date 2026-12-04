import { describe, expect, it } from 'vitest'
import type { RichContent } from './model/types'
import { toPlainText } from './richText'
import {
  continuedCues,
  detectElement,
  NEXT_ON_ENTER,
  pageCount,
  paginate,
  parseHeading,
  placesOf,
  scenesOf,
  scriptLines,
  speakerName,
  speakersOf,
  suggest,
  toProseContent,
  toScriptContent,
  wrapLines,
  type ScriptLine,
} from './screenplay'

const L = (type: ScriptLine['type'], text: string): ScriptLine => ({ type, text })

describe('screenplay elements (D70)', () => {
  it('knows what comes next, and what a typed line really is', () => {
    expect(NEXT_ON_ENTER.character).toBe('dialogue')
    expect(NEXT_ON_ENTER.sceneHeading).toBe('action')
    expect(NEXT_ON_ENTER.dialogue).toBe('action')
    expect(detectElement('action', 'INT. LIGHTHOUSE - NIGHT')).toBe('sceneHeading')
    expect(detectElement('action', 'ext. beach - day')).toBe('sceneHeading')
    expect(detectElement('action', 'CUT TO:')).toBe('transition')
    expect(detectElement('action', 'She walks in.')).toBeNull()
    expect(detectElement('dialogue', 'INT. no')).toBeNull()
    expect(speakerName('Maren (V.O.)')).toBe('MAREN')
  })

  it('wraps lines like Courier on the page', () => {
    expect(wrapLines('', 35)).toBe(1)
    expect(wrapLines('short line', 35)).toBe(1)
    expect(wrapLines('word '.repeat(20).trim(), 35)).toBe(3) // 99 characters at 35 a line
  })

  it('breaks pages without stranding a scene heading or splitting a speech', () => {
    const lines: ScriptLine[] = []
    for (let i = 0; i < 26; i++) lines.push(L('action', 'Something happens.'))
    // 26 actions with a blank line between = 51 lines; a heading needs itself plus what follows.
    lines.push(L('sceneHeading', 'INT. ROOM - DAY'), L('action', 'More.'))
    const breaks = paginate(lines)
    expect(breaks).toEqual([26]) // the heading moves to page 2 rather than sit alone at the foot
    expect(pageCount(lines)).toBe(2)

    const talk: ScriptLine[] = []
    for (let i = 0; i < 25; i++) talk.push(L('action', 'Waiting.'))
    talk.push(L('character', 'MAREN'), L('dialogue', 'line '.repeat(40).trim()))
    expect(paginate(talk)).toEqual([25]) // the whole speech goes over together
    expect(pageCount([])).toBe(0)
  })

  it('adds (CONT’D) when the same speaker continues after action, in the same scene', () => {
    const lines = [
      L('sceneHeading', 'INT. KITCHEN - DAY'),
      L('character', 'MAREN'),
      L('dialogue', 'Hello.'),
      L('action', 'She turns.'),
      L('character', 'Maren'),
      L('dialogue', 'Anyone?'),
      L('character', 'JONAH'),
      L('dialogue', 'Here.'),
      L('sceneHeading', 'EXT. YARD - DAY'),
      L('character', 'JONAH'),
      L('dialogue', 'Outside now.'),
    ]
    expect([...continuedCues(lines)]).toEqual([4])
  })

  it('lists scenes, speakers and places, and suggests as you type', () => {
    const lines = [
      L('sceneHeading', 'INT. LIGHTHOUSE - NIGHT'),
      L('character', 'MAREN'),
      L('dialogue', 'Hi'),
      L('sceneHeading', 'EXT. LIGHTHOUSE - DAY'),
      L('character', 'MAREN (O.S.)'),
      L('character', 'JONAH'),
    ]
    expect(scenesOf(lines).map((s) => [s.number, s.heading])).toEqual([
      [1, 'INT. LIGHTHOUSE - NIGHT'],
      [2, 'EXT. LIGHTHOUSE - DAY'],
    ])
    expect(speakersOf(lines)).toEqual([
      { name: 'MAREN', speeches: 2 },
      { name: 'JONAH', speeches: 1 },
    ])
    expect(parseHeading('int. the old mill — dusk')).toEqual({
      prefix: 'INT.',
      place: 'THE OLD MILL',
      time: 'DUSK',
    })
    expect(placesOf(lines)).toEqual(['LIGHTHOUSE'])
    expect(suggest('sceneHeading', 'E', lines)).toEqual(['EXT. '])
    expect(suggest('sceneHeading', 'INT. LI', lines)).toEqual(['INT. LIGHTHOUSE'])
    expect(suggest('sceneHeading', 'INT. LIGHTHOUSE - N', lines)).toEqual([
      'INT. LIGHTHOUSE - NIGHT',
    ])
    expect(suggest('character', 'J', lines, ['Jasper'])).toEqual(['JONAH', 'JASPER'])
    expect(suggest('character', 'MAREN (', lines)).toContain('MAREN (V.O.)')
    // A full name gets no suggestions (so Enter moves on to dialogue); extensions wait for "(".
    expect(suggest('character', 'MAREN', lines)).toEqual([])
    expect(suggest('character', 'MA', lines)).toEqual(['MAREN'])
    expect(suggest('transition', 'SM', lines)).toEqual(['SMASH CUT TO:'])
  })

  it('turns prose into script lines and back', () => {
    const prose: RichContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'At the mill' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Rain.' }] },
      ],
    }
    const script = toScriptContent(prose)
    expect(scriptLines(script)).toEqual([L('sceneHeading', 'At the mill'), L('action', 'Rain.')])
    const back = toProseContent(script)
    expect(back.content!.map((n) => n.type)).toEqual(['heading', 'paragraph'])
    expect(toPlainText(back)).toBe('AT THE MILL\nRain.')
    expect(toScriptContent(null).content).toEqual([{ type: 'sceneHeading' }])
  })
})
