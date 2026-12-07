/** Importing a finished story (D102). */
import { describe, expect, it } from 'vitest'
import { applyPatches } from './doc'
import type { RichContent } from './model/types'
import { createEntity } from './ops'
import { currentPlan } from './plans'
import { createImportedStory, findNames, knownNames, splitStory } from './storyImport'
import { testSpace, typeByKey } from './testing'

const p = (text: string): RichContent => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
})
const h = (text: string, level = 1): RichContent => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
})
const docOf = (...blocks: RichContent[]): RichContent => ({ type: 'doc', content: blocks })

const novel = docOf(
  p('The Salt Road'),
  p('by A. Writer'),
  h('Chapter One'),
  h('The Bell', 2),
  p('Mara Quill walked down to Port Ember before dawn. The harbour was quiet.'),
  p('“Is it ringing again?” Mara asked. Bram shook his head.'),
  p('“Not yet,” said Bram. He looked out toward the Drowned Bell.'),
  p('* * *'),
  p('Later, Mara climbed the stairs of the Lamplighters’ Hall. Mara’s lamp was old and out.'),
  p('Old Fenn waited in Port Ember with the boats. “You’re late,” said Fenn.'),
  h('Chapter Two'),
  p('When the tide turned, Bram rowed out to the Drowned Bell alone.'),
  p('“Mara will be furious,” Bram whispered. In Port Ember the lamps went out one by one.'),
  p('Then Mara Quill saw the light. Fenn saw it too.'),
)

describe('splitting a story', () => {
  it('finds chapters and the title page, and keeps scene breaks inside the chapter', () => {
    const s = splitStory([{ name: 'The Salt Road.docx', content: novel }])
    expect(s.found).toBe(true)
    expect(s.chapters.map((c) => c.title)).toEqual(['Chapter One: The Bell', 'Chapter Two'])
    expect(s.notes[0]).toMatch(/title page/)
    // The scene break stays in the chapter's words, just as written.
    expect(JSON.stringify(s.chapters[0]!.content)).toContain('* * *')
    expect(s.chapters[0]!.text).toContain('Old Fenn waited')
  })

  it('takes a big title above the chapters as the title page', () => {
    const s = splitStory([
      {
        name: 'x.md',
        content: docOf(
          h('The Salt Road'),
          h('Chapter One', 2),
          p('Mara ran.'),
          h('Chapter Two', 2),
          p('Bram rowed.'),
        ),
      },
    ])
    expect(s.chapters.map((c) => c.title)).toEqual(['Chapter One', 'Chapter Two'])
    expect(s.notes[0]).toMatch(/title page/)
  })

  it('finds chapters named with words, or written as short bold lines', () => {
    const bold = (text: string): RichContent => ({
      type: 'paragraph',
      content: [{ type: 'text', text, marks: [{ type: 'bold' }] }],
    })
    const a = splitStory([
      { name: 'a.txt', content: docOf(p('One'), p('She left.'), p('Two'), p('She came back.')) },
    ])
    expect(a.chapters.map((c) => c.title)).toEqual(['One', 'Two'])
    const b = splitStory([
      {
        name: 'b.docx',
        content: docOf(
          bold('The Leaving'),
          p('She left, and the door shut behind her.'),
          p('She did not look back. **Not once.**'),
          bold('The Return'),
          p('She came back in spring.'),
        ),
      },
    ])
    expect(b.chapters.map((c) => c.title)).toEqual(['The Leaving', 'The Return'])
  })

  it('reads a file with no chapters as one chapter', () => {
    const s = splitStory([
      {
        name: 'Short.txt',
        content: docOf(p('One morning she left.'), p('***'), p('By night she was home.')),
      },
    ])
    expect(s.found).toBe(false)
    expect(s.chapters.map((c) => c.title)).toEqual(['Short'])
  })

  it('takes one file per chapter, and leaves part headings out', () => {
    const s = splitStory([
      { name: '01 Arrival.docx', content: docOf(p('Part One'), p('They came by sea.')) },
      { name: '02 Storm.docx', content: docOf(p('The storm broke.')) },
    ])
    expect(s.chapters.map((c) => c.title)).toEqual(['01 Arrival', '02 Storm'])
    expect(s.notes.join(' ')).toMatch(/Part One/)
  })
})

describe('finding names', () => {
  const texts = () => splitStory([{ name: 'x', content: novel }]).chapters.map((c) => c.text)

  it('finds people and places, and folds short names into full ones', () => {
    const names = findNames(texts())
    const by = (n: string) => names.find((x) => x.name === n)
    expect(by('Mara Quill')).toMatchObject({ kind: 'character' })
    expect(by('Mara Quill')!.also).toContain('Mara')
    expect(by('Bram')!.kind).toBe('character')
    expect(by('Fenn')!.kind).toBe('character')
    expect(by('Port Ember')!.kind).toBe('place')
    expect(by('Drowned Bell')!.kind).toBe('place')
    // Ordinary words at the start of sentences aren't names.
    for (const word of ['The', 'Later', 'When', 'Then', 'Not', 'Is'])
      expect(by(word), word).toBeUndefined()
  })

  it('skips “I’d”, “I’ll” and “And”, and keeps names that mostly start sentences', () => {
    const names = findNames([
      '“I’d rather not,” she said. “I’ll go.” And then she left. And I’m tired. I’ve had enough.',
      'Theo walked home. Theo ate. Theo slept. And Theo woke at noon. I’d forgotten him.',
      '“I’ll come,” Theo said. I’d say yes. And so on, and so forth.',
    ]).map((n) => n.name)
    expect(names).toContain('Theo')
    for (const word of ['I’d', "I'd", 'I’ll', "I'll", 'And', 'I’m', "I'm", 'I’ve', "I've", 'I'])
      expect(names, word).not.toContain(word)
  })

  it('reads actions as people, skips shouting, abbreviations and “the Council”', () => {
    const names = findNames([
      'Nell nodded. The Council met at noon. Nell feared the Council. “NO!” he shouted. They watched TV.',
      'Nell smiled. Nell turned away. The Council had spoken; the Council was final. “NO,” said Kit.',
      'Kit grinned. They watched TV again. The English rain did not trouble the Council.',
    ])
    const by = (n: string) => names.find((x) => x.name === n)
    expect(by('Nell')!.kind).toBe('character')
    expect(by('Kit')!.kind).toBe('character')
    expect(by('Council')!.kind).toBe('skip')
    for (const word of ['NO', 'TV', 'English']) expect(by(word), word).toBeUndefined()
  })

  it('matches names already in the world', () => {
    const { doc, ctx } = testSpace()
    const r = createEntity(doc, { typeId: typeByKey(doc, 'character').id, title: 'Bram' }, ctx)
    const names = findNames(texts(), knownNames(applyPatches(doc, r.patches)))
    expect(names.find((n) => n.name === 'Bram')!.existingId).toBe(r.entity.id)
  })
})

describe('making the imported story', () => {
  it('makes the story, its chapters, and the marked characters and places — nothing else', () => {
    const { doc, ctx } = testSpace()
    const story = splitStory([{ name: 'The Salt Road.docx', content: novel }])
    const names = findNames(story.chapters.map((c) => c.text)).map((n) =>
      n.name === 'Fenn' ? { ...n, kind: 'skip' as const } : n,
    )
    const r = createImportedStory(doc, { title: 'The Salt Road', kind: 'novel', story, names }, ctx)
    const after = applyPatches(doc, r.patches)
    expect(after.projects[r.projectId]!.title).toBe('The Salt Road')
    const plan = currentPlan(after, r.projectId)!
    expect(plan.outline.nodes.map((n) => [n.kind, n.text, n.children.length])).toEqual([
      ['chapter', 'Chapter One: The Bell', 0],
      ['chapter', 'Chapter Two', 0],
    ])
    // No scenes, and nobody placed anywhere.
    expect(plan.outline.nodes.every((n) => !n.cast && !n.placeId)).toBe(true)
    const titles = (key: string) =>
      Object.values(after.entities)
        .filter((e) => e.typeId === typeByKey(after, key).id)
        .map((e) => e.title)
    expect(titles('character')).toEqual(expect.arrayContaining(['Mara Quill', 'Bram']))
    expect(titles('character')).not.toContain('Fenn')
    // Short forms it was found by become other names (D104).
    const mara = Object.values(after.entities).find((e) => e.title === 'Mara Quill')!
    expect(mara.aliases).toContain('Mara')
    expect(titles('location')).toEqual(expect.arrayContaining(['Port Ember', 'Drowned Bell']))
    expect(Object.values(after.links)).toHaveLength(0)
    const docs = Object.values(after.documents).filter((d) => d.projectId === r.projectId)
    expect(docs.map((d) => d.title)).toEqual(['Chapter One: The Bell', 'Chapter Two'])
    expect(docs.every((d) => plan.outline.nodes.some((n) => n.id === d.planNodeId))).toBe(true)
    expect(JSON.stringify(docs[0]!.content)).toContain('Is it ringing again?')
    expect(r.made).toEqual({ characters: 2, places: 2, chapters: 2 })
  })
})
