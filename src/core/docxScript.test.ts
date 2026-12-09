import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { scriptFromDocx, tidyDocx, tidyWordXml } from './docxScript'

/** A Word file the way some screenwriting apps write it: formatting inside the text. */
function wordFile(paras: Array<[string, string]>, styles: Array<[string, string]> = []) {
  const body = paras
    .map(
      ([style, text]) =>
        `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve"><w:rPr></w:rPr>${text}</w:t></w:r></w:p>`,
    )
    .join('')
  const stylesXml = `<w:styles>${styles
    .map(
      ([id, name]) =>
        `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/></w:style>`,
    )
    .join('')}</w:styles>`
  return zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(`<w:document><w:body>${body}</w:body></w:document>`),
    'word/styles.xml': strToU8(stylesXml),
  })
}

describe('tidyWordXml', () => {
  it('moves formatting out of the text, keeping what matters', () => {
    expect(tidyWordXml('<w:r><w:t xml:space="preserve"><w:rPr></w:rPr>Hello</w:t></w:r>')).toBe(
      '<w:r><w:t xml:space="preserve">Hello</w:t></w:r>',
    )
    expect(tidyWordXml('<w:r><w:t><w:rPr><w:b/></w:rPr>Bold</w:t></w:r>')).toBe(
      '<w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r>',
    )
  })

  it('drops comments and odd tags, and unwraps CDATA', () => {
    expect(tidyWordXml('<w:t>a<!--x-->b<?pi?>c<w:br/>d<![CDATA[<e>]]></w:t>')).toBe(
      '<w:t>abcd&lt;e&gt;</w:t>',
    )
  })

  it('leaves ordinary text alone', () => {
    const xml = '<w:r><w:rPr><w:i/></w:rPr><w:t>a &amp; b</w:t></w:r><w:tab/>'
    expect(tidyWordXml(xml)).toBe(xml)
  })
})

describe('tidyDocx', () => {
  it('rewrites only the parts that need it', () => {
    const file = wordFile([['Text', 'Hi']])
    const tidy = tidyDocx(file)
    expect(strFromU8(unzipSync(tidy)['word/document.xml']!)).not.toContain(
      '<w:t xml:space="preserve"><w:rPr>',
    )
    const clean = tidyDocx(tidy)
    expect(clean).toBe(tidy)
    expect(tidyDocx(new Uint8Array([1, 2, 3]))).toEqual(new Uint8Array([1, 2, 3]))
  })
})

describe('scriptFromDocx', () => {
  const styles: Array<[string, string]> = [
    ['Slugline', 'Scene'],
    ['EditDialogName', 'Character'],
    ['EditDialogContent', 'Dialogue'],
    ['EditDialogParen', 'Parens'],
  ]
  const script = wordFile(
    [
      ['Text', ''],
      ['Title', 'Cain &amp; Abel'],
      ['Text', 'written by'],
      ['Author', 'A. Writer'],
      ['Address', 'Address'],
      ['Phone', '555 0100'],
      ['Slugline', 'EXT. EAST OF EDEN - dawn'],
      ['Action', 'Abel holds a lamb.'],
      ['EditDialogName', 'Cain'],
      ['EditDialogParen', '(quietly)'],
      ['EditDialogContent', 'Am I my brother’s keeper?'],
      ['Slugline', 'CUT TO FLASHBACK.'],
      ['Slugline', 'INT. TENT - NIGHT'],
      ['Text', 'A note in plain text.'],
    ],
    styles,
  )

  it('reads a screenplay by its styles, with its title page', () => {
    const got = scriptFromDocx(script)!
    expect(got.titlePage).toEqual({
      title: 'Cain & Abel',
      credit: 'written by',
      authors: 'A. Writer',
      contact: '555 0100', // "Address" was a placeholder, left out
    })
    expect(got.content.content!.map((n) => [n.type, n.content?.[0]?.text])).toEqual([
      ['sceneHeading', 'EXT. EAST OF EDEN - DAWN'],
      ['action', 'Abel holds a lamb.'],
      ['character', 'CAIN'],
      ['parenthetical', '(quietly)'],
      ['dialogue', 'Am I my brother’s keeper?'],
      ['transition', 'CUT TO FLASHBACK.'],
      ['sceneHeading', 'INT. TENT - NIGHT'],
      ['action', 'A note in plain text.'],
    ])
  })

  it('knows the names Final Draft uses', () => {
    const fd = wordFile([
      ['SceneHeading', 'INT. ROOM - DAY'],
      ['Character', 'ANA'],
      ['Dialogue', 'Hello.'],
      ['SceneHeading', 'EXT. ROAD - NIGHT'],
    ])
    expect(scriptFromDocx(fd)!.content.content!.map((n) => n.type)).toEqual([
      'sceneHeading',
      'character',
      'dialogue',
      'sceneHeading',
    ])
  })

  it('leaves an ordinary document alone', () => {
    const essay = wordFile([
      ['Heading1', 'Chapter One'],
      ['Normal', 'It was a dark night.'],
      ['Normal', 'The end.'],
    ])
    expect(scriptFromDocx(essay)).toBeNull()
  })
})
