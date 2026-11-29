import { describe, expect, it } from 'vitest'
import { applyPatches, emptyDoc, liveEntities } from './doc'
import { ancestors, referrersByKey } from './fields'
import { connectionsOf, mentionedIn } from './graph'
import { sequentialIds } from './ids'
import { liveMaps, nodesOf, relationshipsOnMap } from './maps'
import { clueStatus, currentPlan, scenesInOrder, scenesWithEntity } from './plans'
import { buildSampleWorld } from './sample'

describe('sample world', () => {
  it('builds a connected world that shows off every tool', () => {
    let t = 1000
    const { space, patches } = buildSampleWorld({ now: () => (t += 1), newId: sequentialIds('s') })
    const doc = applyPatches(emptyDoc(space), patches)
    const byTitle = (title: string) => liveEntities(doc).find((e) => e.title === title)!

    expect(liveEntities(doc)).toHaveLength(13)
    expect(ancestors(doc, byTitle('The Gullet Light').id).map((e) => e.title)).toEqual([
      'The Tidelands',
      'Saltmere',
    ])
    expect(mentionedIn(doc, byTitle('Maren Ashvale').id).map((e) => e.title)).toContain(
      'Chapter one ideas',
    )
    const roster = connectionsOf(doc, byTitle('The Order of the Lamp').id).filter(
      (c) => c.link.kind === 'member of',
    )
    expect(roster).toHaveLength(2)
    expect(referrersByKey(doc, byTitle('Saltmere').id, 'partOf').map((e) => e.title)).toEqual([
      'The Gullet Light',
    ])
    expect(Object.values(doc.projects)).toHaveLength(1)
    // A story map with entries on it; Maren and Vell's rivalry shows as a line.
    const [map] = liveMaps(doc)
    expect(map?.style).toBe('branches')
    const cards = nodesOf(doc, map!.id)
    expect(cards.filter((n) => n.entityId)).toHaveLength(3)
    expect(relationshipsOnMap(doc, cards).map((r) => r.link.kind)).toContain('rival')
    // The story has a plan to explore: scenes, a thread, clues and an arc.
    const plan = currentPlan(doc, Object.values(doc.projects)[0]!.id)!
    expect(scenesInOrder(plan.outline)).toHaveLength(5)
    expect(clueStatus(plan).map((c) => c.state)).toEqual(['paid off', 'open'])
    expect(scenesWithEntity(doc, byTitle('Maren Ashvale').id).length).toBeGreaterThanOrEqual(3)
    // Every link points at something real.
    for (const l of Object.values(doc.links)) {
      expect(doc.entities[l.fromId]).toBeDefined()
      expect(doc.entities[l.toId]).toBeDefined()
    }
  })
})
