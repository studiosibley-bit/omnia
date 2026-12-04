import { describe, expect, it } from 'vitest'
import type { PlanNode } from './model/types'
import {
  chronology,
  compareKeys,
  gapBetween,
  pickEvent,
  sameTimeAs,
  storyTimeline,
  timeKey,
  worldEvents,
} from './storyTime'

const scene = (id: string, when?: string): PlanNode => ({
  id,
  text: id,
  kind: 'scene',
  children: [],
  ...(when !== undefined ? { when } : {}),
})
const plan = (...nodes: PlanNode[]) => ({
  outline: { nodes: [{ id: 'a1', text: 'Act 1', kind: 'act', children: nodes } as PlanNode] },
})

describe('timeKey', () => {
  it('reads the numbers left to right', () => {
    expect(timeKey('Year 412, day 3')).toEqual([412, 3])
    expect(timeKey('14:05')).toEqual([14, 5])
    expect(timeKey('3rd of Frostmoon')).toEqual([3])
  })
  it('counts times of day as part of the last number', () => {
    expect(timeKey('Day 3, evening')).toEqual([3.75])
    expect(timeKey('Morning')).toEqual([0.25])
    expect(compareKeys(timeKey('Day 3, morning')!, timeKey('Day 3, evening')!)).toBeLessThan(0)
    expect(compareKeys(timeKey('Day 3, evening')!, timeKey('Day 4')!)).toBeLessThan(0)
  })
  it('handles minus signs and BC, but not ranges', () => {
    expect(timeKey('-40')).toEqual([-40])
    expect(timeKey('300 BC')).toEqual([-300])
    expect(timeKey('1999-2000')).toEqual([1999, 2000])
  })
  it('has nothing to order by for words alone', () => {
    expect(timeKey('The night of the wedding')).toEqual([0.9])
    expect(timeKey('Long ago')).toBeNull()
    expect(timeKey('')).toBeNull()
  })
})

describe('gapBetween', () => {
  it('says how long when both are counted the same way', () => {
    expect(gapBetween('Day 3', [3], 'Day 9', [9])).toBe('6 days later')
    expect(gapBetween('Year 412', [412], 'Year 420', [420])).toBe('8 years later')
    expect(gapBetween('2018, day 1', [2018, 1], '2018, day 4, night', [2018, 4.9])).toBe(
      '3 days later',
    )
    expect(gapBetween('1998, midsummer', [1998], '2018, day 1', [2018, 1])).toBe('Time passes')
  })
  it('notes a jump it cannot name, and nothing for the next step', () => {
    expect(gapBetween('412', [412], '420', [420])).toBe('Time passes')
    expect(gapBetween('Day 3', [3], 'Day 4', [4])).toBeNull()
    expect(gapBetween('Day 3, morning', [3.25], 'Day 3, night', [3.9])).toBeNull()
  })
})

describe('storyTimeline', () => {
  it('orders scenes by story time, groups the same time, and finds flashbacks', () => {
    const p = plan(
      scene('s1', 'Day 5'),
      scene('s2', 'Day 1'), // told after Day 5: a flashback
      scene('s3', 'Day 5'), // same time as s1
      scene('s4'), // no time
      scene('s5', 'Day 12'),
      scene('s6', 'Someday'),
    )
    const t = storyTimeline(p)
    expect(t.told.map((x) => x.ref.scene.id)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6'])
    expect(t.told[1]!.goesBackBefore?.scene.id).toBe('s1')
    expect(t.told[2]!.goesBackBefore).toBeNull()
    expect(t.moments.map((m) => m.scenes.map((s) => s.ref.scene.id))).toEqual([
      ['s2'],
      ['s1', 's3'],
      ['s5'],
    ])
    expect(t.moments.map((m) => m.gap)).toEqual([null, '4 days later', '7 days later'])
    expect(t.unplaced.map((x) => x.ref.scene.id)).toEqual(['s4', 's6'])
    expect(sameTimeAs(t, p.outline.nodes[0]!.children[0]!).map((r) => r.scene.id)).toEqual(['s3'])
  })
})

describe('chronology (world events, L7)', () => {
  const ev = (id: string, when: string) => ({ id, title: id, when })
  const kinds = (items: ReturnType<typeof chronology>) =>
    items.map((i) =>
      i.kind === 'event'
        ? `event:${i.event.id}`
        : `${i.moment.scenes.map((s) => s.ref.scene.id).join('+')}[${i.events.map((e) => e.id).join(',')}]`,
    )

  it('weaves dated events between scenes, by time', () => {
    const t = storyTimeline(plan(scene('s1', 'Day 2'), scene('s2', 'Day 6')))
    expect(kinds(chronology(t, [ev('storm', 'Day 4'), ev('founding', 'Day 1')]))).toEqual([
      'event:founding',
      's1[]',
      'event:storm',
      's2[]',
    ])
  })

  it('puts an event with scenes at the same time, or with the scene that shows it', () => {
    const shows = { ...scene('s2', 'Day 9'), eventId: 'fire' }
    const t = storyTimeline(plan(scene('s1', 'Day 2'), shows))
    const out = kinds(
      chronology(t, [ev('market', 'Day 2'), ev('fire', 'Day 5'), ev('end', 'Day 20')]),
    )
    expect(out).toEqual(['s1[market]', 's2[fire]', 'event:end'])
  })

  it('leaves off events with no date to order by', () => {
    const t = storyTimeline(plan(scene('s1', 'Day 2')))
    expect(kinds(chronology(t, [ev('vague', 'Long ago'), ev('blank', '')]))).toEqual(['s1[]'])
  })
})

describe('worldEvents and pickEvent', () => {
  const doc = {
    entityTypes: {
      te: { id: 'te', presetKey: 'event' },
      tc: { id: 'tc', presetKey: 'character' },
    },
    entities: {
      e1: {
        id: 'e1',
        typeId: 'te',
        title: 'The early frost',
        fields: [{ id: 'f', key: 'date', label: 'When', value: { label: 'Day 12', sort: 12 } }],
      },
      e2: { id: 'e2', typeId: 'te', title: 'Gone', fields: [], deletedAt: 1 },
      c1: { id: 'c1', typeId: 'tc', title: 'Wren', fields: [] },
    },
  } as never
  it('lists the live events with their dates', () => {
    expect(worldEvents(doc)).toEqual([{ id: 'e1', title: 'The early frost', when: 'Day 12' }])
  })
  it("gives a scene the event's date only when it has no time", () => {
    expect(pickEvent(doc, scene('s'), 'e1')).toEqual({ eventId: 'e1', when: 'Day 12' })
    expect(pickEvent(doc, scene('s', 'Day 3'), 'e1')).toEqual({ eventId: 'e1' })
  })
})
