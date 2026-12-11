/**
 * Final Draft files (.fdx, D126): the screenwriting industry's usual file. An .fdx is XML:
 * the script is a list of `<Paragraph Type="Scene Heading">` (Action, Character,
 * Parenthetical, Dialogue, Transition, Shot, New Act…), each holding `<Text>` runs with
 * their style (Bold+Italic+Underline). Scene headings carry their number (`Number="12A"`),
 * and the title page is its own list of paragraphs.
 *
 * Read with plain text matching (no browser needed), so it works everywhere the app does.
 */
import type { RichContent, TitlePage, WritingSettings } from './model/types'
import { isScriptElement, type ScriptElement } from './screenplay'
import { sceneLabels, storedNumber } from './production'

/* ---------- Reading ---------- */

const TYPES: Record<string, ScriptElement> = {
  'scene heading': 'sceneHeading',
  action: 'action',
  general: 'action',
  'cast list': 'action',
  character: 'character',
  parenthetical: 'parenthetical',
  dialogue: 'dialogue',
  transition: 'transition',
  shot: 'shot',
  'new act': 'actHeading',
  'end of act': 'actHeading',
  'act break': 'actHeading',
  'cold opening': 'actHeading',
  'end of teaser': 'actHeading',
  teaser: 'actHeading',
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))
    out[m[1]!] = decode(m[2] ?? m[3] ?? '')
  return out
}

interface FdxParagraph {
  type: string
  attrs: Record<string, string>
  runs: RichContent[]
  text: string
}

/** The paragraphs of one `<Content>` block, in order (inside dual dialogue too). */
function paragraphs(xml: string): FdxParagraph[] {
  const out: FdxParagraph[] = []
  for (const m of xml.matchAll(/<Paragraph\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Paragraph>)/g)) {
    const a = attrs(m[1] ?? '')
    const runs: RichContent[] = []
    for (const t of (m[2] ?? '').matchAll(/<Text\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Text>)/g)) {
      const text = decode(t[2] ?? '').replace(/\r\n?/g, '\n')
      if (!text) continue
      const style = (attrs(t[1] ?? '').Style ?? '').toLowerCase().split('+')
      const marks = (['bold', 'italic', 'underline'] as const)
        .filter((k) => style.includes(k))
        .map((type) => ({ type }))
      const prev = runs[runs.length - 1]
      if (prev && JSON.stringify(prev.marks ?? []) === JSON.stringify(marks))
        prev.text = (prev.text ?? '') + text
      else runs.push({ type: 'text', text, ...(marks.length ? { marks } : {}) })
    }
    out.push({
      type: (a.Type ?? '').trim().toLowerCase(),
      attrs: a,
      runs,
      text: runs.map((r) => r.text ?? '').join(''),
    })
  }
  return out
}

/** Read the title page's paragraphs: title, credit, writers, source, contact, draft. */
function readTitlePage(ps: FdxParagraph[]): TitlePage {
  const lines = ps.map((p) => ({
    text: p.text.trim(),
    align: (p.attrs.Alignment ?? '').toLowerCase(),
  }))
  const t: TitlePage = {}
  const centred = lines.filter((l) => l.text && l.align === 'center')
  const credit = centred.findIndex((l) => /\bby\b|^by$/i.test(l.text) && l.text.length < 40)
  if (credit >= 0) {
    t.credit = centred[credit]!.text
    const before = centred.slice(0, credit).map((l) => l.text)
    if (before.length) t.title = before.join(' ')
    const after = centred.slice(credit + 1).map((l) => l.text)
    const source = after.findIndex((s) => /^(based on|adapted from|from the)\b/i.test(s))
    const writers = source >= 0 ? after.slice(0, source) : after
    if (writers.length) t.authors = writers.join('\n')
    if (source >= 0) t.source = after.slice(source).join('\n')
  } else if (centred.length) {
    t.title = centred[0]!.text
  }
  const left = lines.filter((l) => l.text && (l.align === 'left' || l.align === ''))
  if (left.length) t.contact = left.map((l) => l.text).join('\n')
  const right = lines.filter((l) => l.text && l.align === 'right')
  if (right.length) t.draft = right.map((l) => l.text).join('\n')
  if (t.title) t.title = t.title.replace(/\s+/g, ' ')
  return t
}

/** Whether these numbers look like a locked script's (letters, gaps or out of order). */
export function looksLocked(content: RichContent | null | undefined): boolean {
  const nums = (content?.content ?? []).filter((n) => n.type === 'sceneHeading').map(storedNumber)
  if (!nums.some(Boolean)) return false
  return nums.some((n, i) => n !== String(i + 1))
}

/** A Final Draft file as a script. */
export function fromFdx(xml: string): {
  content: RichContent
  titlePage: TitlePage
  title: string
  settings: WritingSettings
} {
  const source = xml.replace(/^﻿/, '')
  if (!/<FinalDraft\b/i.test(source)) throw new Error('That isn’t a Final Draft (.fdx) file.')
  const titleXml = /<TitlePage\b[\s\S]*?<\/TitlePage>/i.exec(source)?.[0] ?? ''
  const body = source.replace(/<TitlePage\b[\s\S]*?<\/TitlePage>/gi, '')
  const contentXml = /<Content\b[^>]*>([\s\S]*?)<\/Content>/i.exec(body)?.[1] ?? ''
  const nodes: RichContent[] = []
  for (const p of paragraphs(contentXml)) {
    if (p.attrs.StartsNewPage === 'Yes' && nodes.length) nodes.push({ type: 'pageBreak' })
    const type = TYPES[p.type] ?? 'action'
    const runs = p.runs
      .map((r) => ({ ...r, text: (r.text ?? '').replace(/\t/g, ' ') }))
      .filter((r) => r.text)
    // Line breaks inside a paragraph become separate lines of the same element.
    const split: RichContent[][] = [[]]
    for (const r of runs) {
      const parts = r.text.split('\n')
      parts.forEach((part, k) => {
        if (k > 0) split.push([])
        if (part) split[split.length - 1]!.push({ ...r, text: part })
      })
    }
    split.forEach((line, k) => {
      if (!line.length && runs.length) return
      const number = type === 'sceneHeading' && k === 0 ? p.attrs.Number?.trim() : ''
      nodes.push({
        type,
        ...(number ? { attrs: { number } } : {}),
        ...(line.length ? { content: line } : {}),
      })
    })
  }
  while (nodes.length && nodes[nodes.length - 1]!.type === 'pageBreak') nodes.pop()
  const content: RichContent = { type: 'doc', content: nodes.length ? nodes : [{ type: 'action' }] }
  const titlePage = readTitlePage(paragraphs(titleXml))
  const numbered = nodes.some((n) => storedNumber(n))
  return {
    content,
    titlePage,
    title: titlePage.title ?? '',
    settings: {
      ...(Object.keys(titlePage).length ? { titlePage } : {}),
      ...(numbered ? { sceneNumbers: true } : {}),
      ...(looksLocked(content) ? { numbersLocked: true } : {}),
    },
  }
}

/* ---------- Writing ---------- */

const NAMES: Record<ScriptElement, string> = {
  sceneHeading: 'Scene Heading',
  action: 'Action',
  character: 'Character',
  parenthetical: 'Parenthetical',
  dialogue: 'Dialogue',
  transition: 'Transition',
  shot: 'Shot',
  actHeading: 'New Act',
}

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Characters XML can't hold at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')

function texts(n: RichContent): string {
  const out: string[] = []
  const walk = (c: RichContent) => {
    if (c.type === 'text') {
      const style = (['bold', 'italic', 'underline'] as const)
        .filter((m) => c.marks?.some((x) => x.type === m))
        .map((m) => m[0]!.toUpperCase() + m.slice(1))
        .join('+')
      out.push(`<Text${style ? ` Style="${style}"` : ''}>${esc(c.text ?? '')}</Text>`)
    } else if (c.type === 'hardBreak') out.push('<Text>\n</Text>')
    else c.content?.forEach(walk)
  }
  walk(n)
  return out.join('') || '<Text></Text>'
}

const para = (type: string, body: string, extra = '') =>
  `    <Paragraph Type="${type}"${extra}>\n      ${body}\n    </Paragraph>`

function titleParagraphs(t: TitlePage): string {
  const centre = (text: string, before = 0) =>
    para(
      'Action',
      `<Text>${esc(text)}</Text>`,
      ` Alignment="Center"${before ? ` SpaceBefore="${before * 12}"` : ''}`,
    )
  const out: string[] = []
  out.push(centre((t.title || 'Untitled').toUpperCase(), 16))
  out.push(centre(t.credit || 'Written by', 1))
  for (const a of (t.authors || '').split('\n')) out.push(centre(a, 1))
  if (t.source) for (const s of t.source.split('\n')) out.push(centre(s, 2))
  const contact = (t.contact ?? '').split('\n').filter((c) => c.trim())
  contact.forEach((c, i) =>
    out.push(
      para(
        'Action',
        `<Text>${esc(c)}</Text>`,
        ` Alignment="Left"${i === 0 ? ' SpaceBefore="168"' : ''}`,
      ),
    ),
  )
  if (t.draft)
    out.push(
      para(
        'Action',
        `<Text>${esc(t.draft)}</Text>`,
        ` Alignment="Right"${contact.length ? '' : ' SpaceBefore="168"'}`,
      ),
    )
  return out.join('\n')
}

/** A script as a Final Draft file, with its title page and (when shown) scene numbers. */
export function toFdx(
  content: RichContent | null | undefined,
  titlePage: TitlePage = {},
  title = '',
  s: WritingSettings = {},
): string {
  const nodes = content?.content ?? []
  const numbers = s.sceneNumbers ? sceneLabels(content, !!s.numbersLocked) : []
  const out: string[] = []
  let newPage = false
  nodes.forEach((n, i) => {
    if (n.type === 'pageBreak') {
      newPage = true
      return
    }
    const type = isScriptElement(n.type) ? n.type : 'action'
    const number = type === 'sceneHeading' && numbers[i] ? ` Number="${esc(numbers[i]!)}"` : ''
    out.push(para(NAMES[type], texts(n), `${number}${newPage ? ' StartsNewPage="Yes"' : ''}`))
    newPage = false
  })
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${out.join('\n')}
  </Content>
  <TitlePage>
    <Content>
${titleParagraphs({ title, ...titlePage })}
    </Content>
  </TitlePage>
</FinalDraft>
`
}
