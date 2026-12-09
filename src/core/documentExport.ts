/**
 * Exports and imports for single documents (D73): plain text, Markdown,
 * Fountain (screenplays), and the HTML that prints to PDF. Word files are
 * made in the browser (features/writing/exchange), from the same settings.
 *
 * Every export follows the document's page setup (D71): paper, orientation,
 * margins, font, size, spacing, header, footer and page numbers. Screenplays
 * keep screenplay format: Courier 12, industry margins and indents, the
 * 55-line page, (CONT'D), page numbers top right from page 2, and the title
 * page.
 */
import type { RichContent, TitlePage, WritingDoc, WritingSettings } from './model/types'
import { fontStack, marginsOf, pageSize } from './pageSetup'
import { toHtml, toMarkdown, toPlainText } from './richText'
import {
  continuedCues,
  isScriptElement,
  paginate,
  scriptLines,
  type ScriptElement,
  type ScriptLine,
} from './screenplay'
import { isScript, settingsOf } from './writing'
import { changedLines, revisionLabel, sceneLabels } from './production'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Safe file name from a title. */
export function fileName(title: string, ext: string): string {
  const base =
    (title || 'Untitled')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Untitled'
  return `${base.slice(0, 120)}.${ext}`
}

/* ------------------------------------------------------------------ */
/* Text and Markdown                                                    */
/* ------------------------------------------------------------------ */

export function exportText(d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>): string {
  if (isScript(d.kind))
    return toFountain(d.content, settingsOf(d).titlePage, d.title, settingsOf(d))
  return `${toPlainText(d.content).replace(/\n{3,}/g, '\n\n')}\n`
}

export function exportMarkdown(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
): string {
  if (isScript(d.kind))
    return toFountain(d.content, settingsOf(d).titlePage, d.title, settingsOf(d))
  return `${toMarkdown(d.content)}\n`
}

/* ------------------------------------------------------------------ */
/* Fountain                                                             */
/* ------------------------------------------------------------------ */

/** A line's words with **bold**, *italic* and _underline_ as Fountain writes them. */
function fountainInline(n: RichContent): string {
  return (n.content ?? [])
    .map((c) => {
      if (c.type === 'hardBreak') return '\n'
      if (c.type !== 'text') return fountainInline(c)
      let t = (c.text ?? '').replace(/([*_\\])/g, '\\$1')
      const has = (m: string) => c.marks?.some((x) => x.type === m)
      if (has('underline')) t = `_${t}_`
      if (has('italic')) t = `*${t}*`
      if (has('bold')) t = `**${t}**`
      return t
    })
    .join('')
}

const HEADING = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)[ .]/i
const isCaps = (s: string) => /\p{L}/u.test(s) && s === s.toUpperCase()

export function toFountain(
  content: RichContent | null | undefined,
  titlePage?: TitlePage,
  title?: string,
  /** Scene numbers go on headings as #12A# when they're shown (D125). */
  s: WritingSettings = {},
): string {
  const out: string[] = []
  const numbers = s.sceneNumbers ? sceneLabels(content, !!s.numbersLocked) : []
  const t = { title: title, ...titlePage }
  const head: Array<[string, string | undefined]> = [
    ['Title', t.title],
    ['Credit', t.credit],
    ['Author', t.authors],
    ['Source', t.source],
    ['Draft date', t.draft],
    ['Contact', t.contact],
  ]
  const lines = head.filter(([, v]) => v?.trim())
  if (lines.length) {
    for (const [k, v] of lines) {
      const parts = v!.trim().split(/\n+/)
      if (parts.length === 1) out.push(`${k}: ${parts[0]}`)
      else out.push(`${k}:`, ...parts.map((p) => `    ${p}`))
    }
    out.push('')
  }
  let prev: ScriptElement | 'pageBreak' | null = null
  for (const [i, n] of (content?.content ?? []).entries()) {
    const type = n.type
    const text = fountainInline(n).trim()
    if (type === 'pageBreak') {
      out.push('', '===')
      prev = 'pageBreak'
      continue
    }
    if (!isScriptElement(type)) {
      if (text) out.push('', text)
      prev = 'action'
      continue
    }
    if (!text) continue
    const inSpeech = type === 'dialogue' || type === 'parenthetical'
    // Speech follows its cue directly; everything else gets a blank line before it.
    if (!(inSpeech && (prev === 'character' || prev === 'dialogue' || prev === 'parenthetical')))
      out.push('')
    switch (type) {
      case 'sceneHeading':
        out.push(
          (HEADING.test(text) ? text.toUpperCase() : `.${text.toUpperCase()}`) +
            (numbers[i] ? ` #${numbers[i]}#` : ''),
        )
        break
      case 'actHeading':
        out.push(`# ${text}`)
        break
      case 'character':
        out.push(isCaps(text) ? text : `@${text}`)
        break
      case 'parenthetical':
        out.push(/^\(.*\)$/.test(text) ? text : `(${text.replace(/^\(|\)$/g, '')})`)
        break
      case 'dialogue':
        out.push(text)
        break
      case 'transition':
        out.push(isCaps(text) && /TO:$/.test(text) ? text : `> ${text.toUpperCase()}`)
        break
      case 'shot':
        out.push(text.toUpperCase())
        break
      default:
        // Action in capitals would read as a character cue: force it.
        out.push(isCaps(text) && text.length < 40 ? `!${text}` : text)
    }
    prev = type
  }
  return `${out
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\n{3,}/g, '\n\n')}\n`
}

/** Fountain's emphasis → marks. */
function fountainRuns(text: string): RichContent[] {
  const runs: RichContent[] = []
  // Tokens: ***x***, **x**, *x*, _x_ (not escaped).
  const re = /(\*\*\*|\*\*|\*|_)(?=\S)([\s\S]*?\S)\1/g
  const push = (t: string, marks: string[]) => {
    const clean = t.replace(/\\([*_\\])/g, '$1')
    if (!clean) return
    runs.push({
      type: 'text',
      text: clean,
      ...(marks.length ? { marks: marks.map((m) => ({ type: m })) } : {}),
    })
  }
  const walk = (s: string, marks: string[]) => {
    let last = 0
    for (const m of s.matchAll(re)) {
      if (m.index! > 0 && s[m.index! - 1] === '\\') continue
      push(s.slice(last, m.index), marks)
      const add =
        m[1] === '***'
          ? ['bold', 'italic']
          : m[1] === '**'
            ? ['bold']
            : m[1] === '*'
              ? ['italic']
              : ['underline']
      walk(m[2]!, [...marks, ...add.filter((a) => !marks.includes(a))])
      last = m.index! + m[0].length
    }
    push(s.slice(last), marks)
  }
  walk(text, [])
  return runs
}

const el = (type: ScriptElement, text: string): RichContent => {
  const content = fountainRuns(text)
  return content.length ? { type, content } : { type }
}

/** A Fountain screenplay → script content and its title page. */
export function fromFountain(source: string): {
  content: RichContent
  titlePage: TitlePage
  title: string
} {
  let text = source.replace(/\r\n?/g, '\n').replace(/^﻿/, '')
  // Boneyard (/* */) and notes ([[ ]]) aren't part of the script.
  text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\[\[[\s\S]*?\]\]/g, '')
  const lines = text.split('\n')
  const titlePage: TitlePage = {}
  let i = 0
  // The title page: "Key: value" lines at the very top, up to the first blank line.
  if (/^[A-Za-z][A-Za-z ]*:/.test(lines[0] ?? '')) {
    let key = ''
    const put = (k: string, v: string) => {
      const map: Record<string, keyof TitlePage> = {
        title: 'title',
        credit: 'credit',
        author: 'authors',
        authors: 'authors',
        source: 'source',
        'draft date': 'draft',
        contact: 'contact',
      }
      const field = map[k.toLowerCase()]
      if (!field || !v.trim()) return
      titlePage[field] = titlePage[field] ? `${titlePage[field]}\n${v.trim()}` : v.trim()
    }
    for (; i < lines.length && lines[i]!.trim() !== ''; i++) {
      const l = lines[i]!
      const m = /^([A-Za-z][A-Za-z ]*):\s*(.*)$/.exec(l)
      if (m && !/^\s/.test(l)) {
        key = m[1]!
        put(key, m[2]!)
      } else put(key, l)
    }
  }
  const nodes: RichContent[] = []
  let speech = false
  // A page break (===) counts as a blank line before what follows it.
  const blankBefore = (k: number) => k === 0 || /^(={3,})?$/.test(lines[k - 1]!.trim())
  const blankAfter = (k: number) => k + 1 >= lines.length || lines[k + 1]!.trim() === ''
  let action: string[] = []
  const flush = () => {
    if (action.length) nodes.push(el('action', action.join(' ')))
    action = []
  }
  for (; i < lines.length; i++) {
    const raw = lines[i]!
    const line = raw.trim()
    if (!line) {
      flush()
      speech = false
      continue
    }
    if (speech) {
      nodes.push(el(/^\(.*\)$/.test(line) ? 'parenthetical' : 'dialogue', line))
      continue
    }
    if (/^={3,}$/.test(line)) {
      flush()
      nodes.push({ type: 'pageBreak' })
      continue
    }
    if (/^=(?!=)/.test(line)) continue // synopsis
    if (/^#+\s*/.test(line)) {
      flush()
      nodes.push(el('actHeading', line.replace(/^#+\s*/, '')))
      continue
    }
    const sceneNumber = /\s*#[\w.-]+#\s*$/
    if ((/^\.(?!\.)/.test(line) || HEADING.test(line)) && blankBefore(i)) {
      flush()
      // A scene number (#12A#) is kept on the heading, as a locked script stores it (D125).
      const num = sceneNumber.exec(line)?.[0].trim().slice(1, -1)
      const h = el('sceneHeading', line.replace(/^\./, '').replace(sceneNumber, '').toUpperCase())
      nodes.push(num ? { ...h, attrs: { number: num } } : h)
      continue
    }
    if (/^>.*<$/.test(line)) {
      action.push(line.slice(1, -1).trim())
      continue
    }
    if (/^>/.test(line) || (isCaps(line) && /TO:$/.test(line) && blankBefore(i) && blankAfter(i))) {
      flush()
      nodes.push(el('transition', line.replace(/^>\s*/, '')))
      continue
    }
    if (/^!/.test(line)) {
      action.push(line.slice(1))
      continue
    }
    const forcedCue = /^@/.test(line)
    if (
      (forcedCue || (isCaps(line.replace(/\(.*?\)/g, '')) && !/^[\d\W]+$/.test(line))) &&
      blankBefore(i) &&
      !blankAfter(i)
    ) {
      flush()
      nodes.push(el('character', line.replace(/^@/, '').replace(/\s*\^$/, '')))
      speech = true
      continue
    }
    action.push(line.replace(/^~/, ''))
  }
  flush()
  if (!nodes.length) nodes.push({ type: 'sceneHeading' })
  return {
    content: { type: 'doc', content: nodes },
    titlePage,
    title: (titlePage.title ?? '').split('\n')[0]!.replace(/[*_]/g, '').trim(),
  }
}

/* ------------------------------------------------------------------ */
/* Printing (PDF)                                                       */
/* ------------------------------------------------------------------ */

const cssString = (s: string) =>
  `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`

/** A whole HTML page that prints the document as set up (save it as PDF from the print dialog). */
export function printHtml(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
  opts: { imageSrc?: (id: string) => string | undefined } = {},
): string {
  return isScript(d.kind) ? printScript(d) : printProse(d, opts)
}

function page(s: WritingSettings) {
  const size = pageSize(s)
  const m = marginsOf(s)
  return { size, m }
}

function printProse(
  d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>,
  opts: { imageSrc?: (id: string) => string | undefined },
): string {
  const s = settingsOf(d)
  const { size, m } = page(s)
  const lead = s.lineHeight ?? 1.6
  const para = s.indent ? 0 : (s.paragraphSpacing ?? 0.6)
  const foot = [s.footer?.trim(), s.pageNumbers ? 'PAGE' : ''].filter(Boolean)
  const footContent = foot
    .map((p) => (p === 'PAGE' ? 'counter(page)' : cssString(p!)))
    .join(' "  ·  " ')
  const box = `font-family:${fontStack(s.font)};font-size:9pt;color:#555;`
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(d.title || 'Untitled')}</title>
<style>
@page {
  size: ${size.width}in ${size.height}in;
  margin: ${m.top}in ${m.right}in ${m.bottom}in ${m.left}in;
  ${s.header?.trim() ? `@top-center { content: ${cssString(s.header.trim())}; ${box} }` : ''}
  ${footContent ? `@bottom-center { content: ${footContent}; ${box} }` : ''}
}
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { font-family: ${fontStack(s.font)}; font-size: ${s.size ?? 12}pt; line-height: ${lead}; overflow-wrap: break-word; }
p { margin: 0 0 ${para * lead}em; orphans: 2; widows: 2; }
${s.indent ? 'p + p { text-indent: 0.5in; } li p, td p, th p { text-indent: 0 !important; }' : ''}
h1, h2, h3, h4 { line-height: 1.25; margin: 1.4em 0 0.5em; break-after: avoid; }
h1 { font-size: 2em; } h2 { font-size: 1.5em; } h3 { font-size: 1.2em; }
h4 { font-size: 1em; text-transform: uppercase; letter-spacing: 0.06em; }
body > :first-child { margin-top: 0; }
blockquote { margin: 1em 0 1em 2em; font-style: italic; }
ul, ol { margin: 0 0 ${Math.max(para, 0.4) * lead}em; padding-left: 1.6em; }
li > p { margin: 0 0 0.25em; }
hr { border: 0; margin: 1.5em 0; text-align: center; }
hr::after { content: "*   *   *"; }
table { border-collapse: collapse; width: 100%; margin: 0 0 1em; break-inside: avoid; }
td, th { border: 1px solid #999; padding: 4px 6px; vertical-align: top; text-align: left; }
.picture { break-inside: avoid; text-indent: 0 !important; }
img { max-width: 100%; }
a { color: inherit; }
ol.footnotes { font-size: 0.85em; line-height: 1.4; }
ol.footnotes li { margin-bottom: 0.3em; }
sup { line-height: 0; }
</style></head><body>
${toHtml(d.content, opts)}
</body></html>
`
}

/** Element layout on the page, in inches from the left margin (6in of text). */
const SCRIPT_CSS: Record<ScriptElement, string> = {
  sceneHeading: 'text-transform:uppercase;',
  action: '',
  shot: 'text-transform:uppercase;',
  character: 'margin-left:2.2in;text-transform:uppercase;',
  parenthetical: 'margin-left:1.6in;width:2.4in;',
  dialogue: 'margin-left:1in;width:3.5in;',
  transition: 'text-align:right;text-transform:uppercase;',
  actHeading: 'text-align:center;text-transform:uppercase;text-decoration:underline;',
}
const BEFORE: Record<ScriptElement, number> = {
  sceneHeading: 2,
  action: 1,
  shot: 1,
  character: 1,
  parenthetical: 0,
  dialogue: 0,
  transition: 1,
  actHeading: 2,
}

function inlineHtml(n: RichContent): string {
  return (n.content ?? [])
    .map((c) => {
      if (c.type === 'hardBreak') return '<br>'
      if (c.type !== 'text') return inlineHtml(c)
      let t = esc(c.text ?? '')
      for (const m of c.marks ?? []) {
        if (m.type === 'bold') t = `<b>${t}</b>`
        else if (m.type === 'italic') t = `<i>${t}</i>`
        else if (m.type === 'underline') t = `<u>${t}</u>`
      }
      return t
    })
    .join('')
}

/** A script's pages: its lines split by the industry rule (and page breaks you put in). */
export interface ScriptPageLine {
  node: RichContent
  line: ScriptLine
  contd: boolean
  /** The scene number, on a heading when numbers are shown (D125). */
  number: string | null
  /** Changed in the current revision: an asterisk in the margin (D125). */
  changed: boolean
}

export function scriptPages(
  content: RichContent | null | undefined,
  s: WritingSettings = {},
): ScriptPageLine[][] {
  const nodes = content?.content ?? []
  const lines = scriptLines(content)
  const contd = continuedCues(lines)
  const numbers = s.sceneNumbers ? sceneLabels(content, !!s.numbersLocked) : []
  const changed = changedLines(content, s.revision?.level ?? 0)
  const pages: ScriptPageLine[][] = []
  // Pieces between page breaks you inserted, each paginated by the rule.
  let start = 0
  const pieces: Array<[number, number]> = []
  nodes.forEach((n, i) => {
    if (n.type === 'pageBreak') {
      pieces.push([start, i])
      start = i + 1
    }
  })
  pieces.push([start, nodes.length])
  for (const [a, b] of pieces) {
    const idx: number[] = []
    for (let i = a; i < b; i++)
      if (lines[i]!.text.trim() || nodes[i]!.type !== 'pageBreak') idx.push(i)
    const kept = idx.filter((i) => lines[i]!.text.trim())
    if (!kept.length) continue
    const breaks = paginate(kept.map((i) => lines[i]!))
    let from = 0
    for (const at of [...breaks, kept.length]) {
      pages.push(
        kept.slice(from, at).map((i) => ({
          node: nodes[i]!,
          line: lines[i]!,
          contd: contd.has(i),
          number: numbers[i] ?? null,
          changed: changed.has(i),
        })),
      )
      from = at
    }
  }
  return pages
}

function printScript(d: Pick<WritingDoc, 'kind' | 'content' | 'settings' | 'title'>): string {
  const s = settingsOf(d)
  const a4 = s.page === 'a4'
  const W = a4 ? 8.27 : 8.5
  const H = a4 ? 11.69 : 11
  const t: TitlePage = { title: d.title, credit: 'Written by', ...s.titlePage }
  const pages = scriptPages(d.content, s)
  const rev = s.revision?.level ? revisionLabel(s.revision) : ''
  const titlePage = `<section class="page title">
  <div class="tp-main">
    <p class="tp-title">${esc((t.title || 'Untitled').toUpperCase())}</p>
    <p>${esc(t.credit || 'Written by')}</p>
    <p>${esc(t.authors || '')}</p>
    ${t.source ? `<p class="tp-source">${esc(t.source)}</p>` : ''}
  </div>
  <div class="tp-foot"><p>${esc(t.contact || '').replace(/\n/g, '<br>')}</p><p>${esc(t.draft || '').replace(/\n/g, '<br>')}</p></div>
</section>`
  const body = pages
    .map((lines, p) => {
      const rows = lines
        .map(({ node, contd, number, changed }, k) => {
          const type = isScriptElement(node.type) ? node.type : 'action'
          const gap = k === 0 ? 0 : BEFORE[type]
          // Scene numbers in both margins and a revision's asterisk (D125), set against the page.
          const side =
            (number ? `<span class="sn-l">${esc(number)}</span>` : '') +
            (number || changed
              ? `<span class="sn-r">${esc([number, changed ? '*' : ''].filter(Boolean).join(' '))}</span>`
              : '')
          const html = side + inlineHtml(node) + (contd ? ' (CONT’D)' : '')
          return `<p style="${SCRIPT_CSS[type]}margin-top:${gap * 12}pt">${html || '&nbsp;'}</p>`
        })
        .join('\n')
      const num = p > 0 && s.pageNumbers !== false ? `<span class="num">${p + 1}.</span>` : ''
      const head = rev ? `<span class="rev">${esc(rev)}</span>` : ''
      return `<section class="page">${head}${num}${rows}</section>`
    })
    .join('\n')
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(d.title || 'Untitled')}</title>
<style>
@page { size: ${W}in ${H}in; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { font-family: "Courier Prime", "Courier New", Courier, monospace; font-size: 12pt; line-height: 12pt; }
.page { position: relative; box-sizing: border-box; width: ${W}in; height: ${H}in; padding: 1in 1in 1in 1.5in; overflow: hidden; break-after: page; }
.page:last-child { break-after: auto; }
.page p { margin: 0; white-space: pre-wrap; overflow-wrap: break-word; }
.num { position: absolute; top: 0.5in; right: 1in; }
.rev { position: absolute; top: 0.5in; left: 1.5in; }
.sn-l { position: absolute; left: 0.85in; }
.sn-r { position: absolute; left: 7.6in; white-space: nowrap; }
.title { display: flex; flex-direction: column; justify-content: space-between; padding-top: 3.5in; }
.tp-main { text-align: center; }
.tp-main p { margin: 0 0 12pt; }
.tp-title { text-decoration: underline; }
.tp-source { margin-top: 24pt !important; }
.tp-foot { display: flex; justify-content: space-between; gap: 1in; }
</style></head><body>
${titlePage}
${body}
</body></html>
`
}
