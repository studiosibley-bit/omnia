import { describe, expect, it } from 'vitest'
import { fromFdx, looksLocked, toFdx } from './fdx'
import type { RichContent } from './model/types'

const SAMPLE = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
    <Paragraph Number="1" Type="Scene Heading">
      <SceneProperties Length="1/8" Page="1" Title=""/>
      <Text>INT. LAMP ROOM - NIGHT</Text>
    </Paragraph>
    <Paragraph Type="Action">
      <Text>Mara climbs. </Text><Text Style="Bold+Underline">Fast.</Text><Text> Tom &amp; Jo watch.</Text>
    </Paragraph>
    <DualDialogue>
      <Paragraph Type="Character"><Text>MARA</Text></Paragraph>
      <Paragraph Type="Dialogue"><Text>Now!</Text></Paragraph>
      <Paragraph Type="Character"><Text>TOM</Text></Paragraph>
      <Paragraph Type="Dialogue"><Text>Wait&#8230;</Text></Paragraph>
    </DualDialogue>
    <Paragraph Type="Parenthetical"><Text>(quietly)</Text></Paragraph>
    <Paragraph Type="Transition"><Text>CUT TO:</Text></Paragraph>
    <Paragraph Number="1A" Type="Scene Heading" StartsNewPage="Yes"><Text>EXT. CLIFF - DAWN</Text></Paragraph>
    <Paragraph Type="General"><Text>Line one
Line two</Text></Paragraph>
    <Paragraph Type="Lyrics"><Text>La la</Text></Paragraph>
  </Content>
  <TitlePage>
    <Content>
      <Paragraph Alignment="Center"><Text>THE NIGHT</Text></Paragraph>
      <Paragraph Alignment="Center"><Text>CROSSING</Text></Paragraph>
      <Paragraph Alignment="Center"><Text></Text></Paragraph>
      <Paragraph Alignment="Center"><Text>Written by</Text></Paragraph>
      <Paragraph Alignment="Center"><Text>Jo Bloggs</Text></Paragraph>
      <Paragraph Alignment="Center"><Text>Based on the story by Ann Lee</Text></Paragraph>
      <Paragraph Alignment="Left"><Text>jo@example.com</Text></Paragraph>
      <Paragraph Alignment="Right"><Text>Second draft</Text></Paragraph>
    </Content>
  </TitlePage>
</FinalDraft>`

const kinds = (c: RichContent) => (c.content ?? []).map((n) => n.type)
const textOf = (n: RichContent) => (n.content ?? []).map((t) => t.text).join('')

describe('Final Draft files (D126)', () => {
  const got = fromFdx(SAMPLE)

  it('reads each paragraph as its script element', () => {
    expect(kinds(got.content)).toEqual([
      'sceneHeading',
      'action',
      'character',
      'dialogue',
      'character',
      'dialogue',
      'parenthetical',
      'transition',
      'pageBreak',
      'sceneHeading',
      'action',
      'action',
      'action',
    ])
    const lines = got.content.content!
    expect(textOf(lines[1]!)).toBe('Mara climbs. Fast. Tom & Jo watch.')
    expect(lines[1]!.content![1]).toEqual({
      type: 'text',
      text: 'Fast.',
      marks: [{ type: 'bold' }, { type: 'underline' }],
    })
    expect(textOf(lines[5]!)).toBe('Wait…')
    expect(textOf(lines[10]!)).toBe('Line one')
    expect(textOf(lines[11]!)).toBe('Line two')
  })

  it('keeps scene numbers, and locks them when they show a production script', () => {
    const heads = got.content.content!.filter((n) => n.type === 'sceneHeading')
    expect(heads.map((n) => n.attrs?.number)).toEqual(['1', '1A'])
    expect(got.settings).toMatchObject({ sceneNumbers: true, numbersLocked: true })
    expect(looksLocked({ type: 'doc', content: heads.slice(0, 1) })).toBe(false)
  })

  it('reads the title page', () => {
    expect(got.titlePage).toEqual({
      title: 'THE NIGHT CROSSING',
      credit: 'Written by',
      authors: 'Jo Bloggs',
      source: 'Based on the story by Ann Lee',
      contact: 'jo@example.com',
      draft: 'Second draft',
    })
    expect(got.title).toBe('THE NIGHT CROSSING')
  })

  it('writes what it reads', () => {
    const xml = toFdx(got.content, got.titlePage, 'The Night Crossing', got.settings)
    expect(xml).toContain('<Paragraph Type="Scene Heading" Number="1A" StartsNewPage="Yes">')
    expect(xml).toContain('<Text Style="Bold+Underline">Fast.</Text>')
    expect(xml).toContain('Tom &amp; Jo')
    const back = fromFdx(xml)
    expect(kinds(back.content)).toEqual(kinds(got.content))
    expect(back.content.content!.map(textOf)).toEqual(got.content.content!.map(textOf))
    expect(back.titlePage).toEqual(got.titlePage)
    expect(back.settings.numbersLocked).toBe(true)
  })

  it('leaves numbers off when they aren’t shown', () => {
    expect(toFdx(got.content, {}, 'T', {})).not.toContain('Number=')
  })

  it('says so when a file isn’t Final Draft', () => {
    expect(() => fromFdx('<html></html>')).toThrow(/Final Draft/)
  })
})

describe('a Final Draft story import (D126)', async () => {
  const { splitScript } = await import('./scriptImport')
  it('splits into scenes with their numbers kept', () => {
    const got = fromFdx(SAMPLE)
    const split = splitScript([{ content: got.content, titlePage: got.titlePage }])!
    expect(split.scenes.map((s) => s.title)).toEqual([
      'INT. LAMP ROOM - NIGHT',
      'EXT. CLIFF - DAWN',
    ])
    const numbers = split.scenes.flatMap((s) =>
      (s.content.content ?? [])
        .filter((n) => n.type === 'sceneHeading')
        .map((n) => n.attrs?.number),
    )
    expect(numbers).toEqual(['1', '1A'])
  })
})
