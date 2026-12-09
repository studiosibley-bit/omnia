import { describe, expect, it } from 'vitest'
import { breakdown, breakdownCsv, formatEighths } from './breakdown'
import { fromFountain } from './documentExport'
import type { Entity } from './model/types'
import { scriptLines, type ScriptLine } from './screenplay'

const entity = (id: string, title: string, aliases?: string[]): Entity =>
  ({ id, title, aliases, typeId: 't', spaceId: 's', fields: {} }) as unknown as Entity

const people = [
  entity('mara', 'Mara Calloway'),
  entity('wren', 'Wren Calloway', ['Little Wren']),
  entity('hope', 'Hope Ashby'),
]
const places = [entity('rock', 'Cinder Rock'), entity('light', 'Cinder Light')]
const lines = (src: string) => scriptLines(fromFountain(src).content)

const script = lines(
  [
    'EXT. CINDER ROCK - NIGHT',
    '',
    'Fog climbs the lighthouse.',
    '',
    'INT. CINDER LIGHT - LAMP ROOM - CONTINUOUS',
    '',
    'MARA CALLOWAY (38) trims a wick. Her daughter WREN (7) sleeps. We hope she stays asleep.',
    '',
    'VOICE (O.S.)',
    'Mara.',
    '',
    'MARA',
    '(whispering)',
    'That’s not possible.',
    '',
    'MARA',
    'Go back to sleep.',
    '',
    'EXT. THE GREY - LATER',
    '',
    'Nothing but fog.',
    '',
    'EXT. THE GREY - SHALLOWS - DAWN',
    '',
    'Still fog.',
  ].join('\n'),
)

describe('breakdown', () => {
  const b = breakdown([{ lines: script }], { people, places })

  it('numbers the scenes and splits their headings', () => {
    expect(b.scenes.map((s) => [s.number, s.inOut, s.place, s.time])).toEqual([
      [1, 'EXT.', 'CINDER ROCK', 'NIGHT'],
      [2, 'INT.', 'CINDER LIGHT - LAMP ROOM', 'CONTINUOUS'],
      [3, 'EXT.', 'THE GREY', 'LATER'],
      [4, 'EXT.', 'THE GREY - SHALLOWS', 'DAWN'],
    ])
    expect(b.scenes.map((s) => s.placeId)).toEqual(['rock', 'light', undefined, undefined])
  })

  it('finds who speaks and who is only there', () => {
    const s2 = b.scenes[1]!
    expect(s2.speaking).toEqual([{ name: 'VOICE' }, { name: 'Mara Calloway', entityId: 'mara' }])
    // Wren is named in the action; "hope" in lower case isn't Hope Ashby.
    expect(s2.silent).toEqual([{ name: 'Wren Calloway', entityId: 'wren' }])
  })

  it('turns it round by character and place', () => {
    const mara = b.cast.find((c) => c.entityId === 'mara')!
    expect(mara.scenes).toEqual([2])
    expect(mara.speeches).toBe(2)
    expect(b.cast.find((c) => c.name === 'VOICE')!.speeches).toBe(1)
    // The Grey isn't in the world, so its two headings count as one place.
    expect(b.places.map((p) => p.name)).toEqual(['THE GREY', 'Cinder Light', 'Cinder Rock'])
    expect(b.places[0]!.times).toEqual(['LATER', 'DAWN'])
  })

  it('measures scenes in eighths of a page', () => {
    expect(b.scenes.every((s) => s.eighths >= 1)).toBe(true)
    expect(b.eighths).toBe(b.scenes.reduce((t, s) => t + s.eighths, 0))
    expect(formatEighths(3)).toBe('3/8')
    expect(formatEighths(8)).toBe('1')
    expect(formatEighths(11)).toBe('1 3/8')
  })

  it('adds what the plan says, and names unheaded planned scenes', () => {
    const planned: ScriptLine[] = [{ type: 'action', text: 'Wren lights the lamps.' }]
    const p = breakdown(
      [{ lines: planned, title: 'Lamps at dusk', cast: ['mara'], placeId: 'light' }],
      { people, places },
    )
    expect(p.scenes).toHaveLength(1)
    expect(p.scenes[0]!.heading).toBe('Lamps at dusk')
    expect(p.scenes[0]!.placeId).toBe('light')
    expect(p.scenes[0]!.silent.map((x) => x.entityId)).toEqual(['wren', 'mara'])
  })

  it('leaves a first name two people share alone', () => {
    const twins = [entity('a', 'Sam Reed'), entity('b', 'Sam Hart')]
    const t = breakdown([{ lines: lines('INT. ROOM - DAY\n\nSAM\nHello.') }], {
      people: twins,
      places: [],
    })
    expect(t.scenes[0]!.speaking).toEqual([{ name: 'SAM' }])
  })

  it('writes a spreadsheet', () => {
    const csv = breakdownCsv(b).split('\n')
    expect(csv[0]).toBe('Scene,Int/Ext,Place,Time,Pages,Speaking,Also there,Heading')
    expect(csv[2]).toContain('VOICE; Mara Calloway')
    expect(csv[2]).toContain('INT. CINDER LIGHT - LAMP ROOM - CONTINUOUS')
    expect(breakdownCsv(b, 'cast').split('\n')[1]).toMatch(/^Mara Calloway,2,1,2,/)
    expect(breakdownCsv(b, 'places').split('\n')[0]).toBe(
      'Place,Int/Ext,Times,Scenes,Number of scenes,Pages',
    )
  })
})
