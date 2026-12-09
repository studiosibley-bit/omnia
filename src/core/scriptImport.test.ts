import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import { fromFountain } from './documentExport'
import { sceneDocuments } from './manuscript'
import * as ops from './ops'
import { currentPlan, scenesInOrder } from './plans'
import { createImportedScript, scriptNames, splitScript } from './scriptImport'
import { knownNames } from './storyImport'
import { testSpace, typeByKey } from './testing'
import { storySetup } from './writing'

const fountain = fromFountain(
  [
    'Title: Cain and Abel',
    'Credit: written by',
    'Author: A. Writer',
    '',
    'FADE IN:',
    '',
    'EXT. EAST OF EDEN - DAWN',
    '',
    'Abel holds a lamb. Cain watches.',
    '',
    'CAIN',
    'Yours burns brighter.',
    '',
    'ABEL',
    '(gently)',
    'It isn’t a contest.',
    '',
    'EXT. EAST OF EDEN - FIELD - DAY',
    '',
    'CAIN',
    'Walk with me.',
    '',
    'VOICE (O.S.)',
    'Where is your brother?',
    '',
    '.CUT TO BLACK',
    '',
    'INT. CAIN’S TENT - NIGHT',
    '',
    'Cain alone.',
  ].join('\n'),
)
const file = { content: fountain.content, titlePage: fountain.titlePage }

describe('splitScript', () => {
  it('makes a scene of every scene heading, opening lines and all', () => {
    const s = splitScript([file])!
    expect(s.scenes.map((x) => x.title)).toEqual([
      'EXT. EAST OF EDEN - DAWN',
      'EXT. EAST OF EDEN - FIELD - DAY',
      'INT. CAIN’S TENT - NIGHT',
    ])
    // "FADE IN:" stays at the top of the first scene.
    expect(s.scenes[0]!.content.content![0]!.type).not.toBe('sceneHeading')
    expect(s.titlePage).toMatchObject({ title: 'Cain and Abel', authors: 'A. Writer' })
    expect(s.pages).toBe(1)
  })

  it('says no to prose', () => {
    const prose = { content: { type: 'doc', content: [{ type: 'paragraph' }] } }
    expect(splitScript([prose])).toBeNull()
  })
})

describe('scriptNames', () => {
  it('finds everyone with a line, and the places in the headings', () => {
    const names = scriptNames(splitScript([file])!)
    expect(names.map((n) => [n.name, n.kind, n.count])).toEqual([
      ['Cain', 'character', 2],
      ['Abel', 'character', 1],
      ['Voice', 'skip', 1], // not anyone in particular
      ['East of Eden', 'place', 2],
      ['Cain’s Tent', 'place', 1],
    ])
    expect(names[0]!.chapters).toEqual({ 1: 1, 2: 1 })
  })

  it('links names already in the world, by first name too', () => {
    const t = testSpace('story')
    let doc = t.doc
    const r = ops.createEntity(
      doc,
      { typeId: typeByKey(doc, 'character').id, title: 'Cain of Eden' },
      t.ctx,
    )
    doc = applyPatches(doc, r.patches)
    const names = scriptNames(splitScript([file])!, knownNames(doc))
    expect(names[0]).toMatchObject({ name: 'Cain of Eden', existingId: r.entity.id })
  })
})

describe('createImportedScript', () => {
  it('makes the story: scenes with their script, characters, places, cast', () => {
    const t = testSpace('story')
    let doc = t.doc
    const script = splitScript([file])!
    const names = scriptNames(script, knownNames(doc))
    const r = createImportedScript(
      doc,
      { title: 'Cain and Abel', kind: 'film', script, names },
      t.ctx,
    )
    doc = applyPatches(doc, r.patches)
    expect(r.made).toEqual({ characters: 2, places: 2, scenes: 3 })

    const story = doc.projects[r.projectId]!
    expect(story.kind).toBe('film')
    const plan = currentPlan(doc, r.projectId)!
    const refs = scenesInOrder(plan.outline)
    const title = (id: string) => doc.entities[id]!.title
    expect(refs.map((x) => x.scene.text)).toEqual(script.scenes.map((s) => s.title))
    expect(refs[0]!.scene.cast!.map(title).sort()).toEqual(['Abel', 'Cain'])
    expect(title(refs[0]!.scene.placeId!)).toBe('East of Eden')
    expect(title(refs[1]!.scene.placeId!)).toBe('East of Eden')
    // Named in the action only, Cain is still in the last scene.
    expect(refs[2]!.scene.cast!.map(title)).toEqual(['Cain'])

    const docs = sceneDocuments(doc)
    const first = docs.get(refs[0]!.scene.id)!
    expect(first.kind).toBe('screenplay')
    expect(first.content!.content!.some((n) => n.type === 'dialogue')).toBe(true)
    expect(storySetup(doc, story)).toMatchObject({
      sceneNumbers: true,
      titlePage: { title: 'Cain and Abel', authors: 'A. Writer' },
    })
  })
})
