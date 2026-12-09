/**
 * Word files, before the Word reader sees them (D122).
 *
 * `tidyDocx` mends files written by apps other than Word that put a run's
 * formatting (or anything else) inside its text, which the reader can't handle
 * ("Not implemented"). Screenwriting apps export Word files like that.
 *
 * `scriptFromDocx` reads a screenplay saved as a Word file: when its paragraphs
 * carry script styles (Scene Heading or Slugline, Action, Character, Dialogue…,
 * as Final Draft, WriterDuet and others name them), it comes in as a
 * screenplay with its title page, not as plain paragraphs.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import type { RichContent, TitlePage } from './model/types'
import { elementInfo, isTransitionText, type ScriptElement } from './screenplay'

const PARTS = /^word\/(document|footnotes|endnotes|header\d*|footer\d*|comments)\.xml$/

const TEXT_ELEMENT = /<(w:t|w:instrText|w:delText)(\s[^>]*)?>([\s\S]*?)<\/\1>/g

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** One part's XML, with every text element holding only text. */
export function tidyWordXml(xml: string): string {
  return xml.replace(
    TEXT_ELEMENT,
    (whole, tag: string, attrs: string | undefined, inner: string) => {
      if (!inner.includes('<')) return whole
      // Formatting belongs before the text, in the run.
      let before = ''
      const rest = inner.replace(/<w:rPr\b[^>]*\/>|<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/g, (rPr) => {
        if (!before) before = rPr
        return ''
      })
      const text = rest
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<\?[\s\S]*?\?>/g, '')
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => escapeXml(c))
        .replace(/<[^>]*>/g, '')
      // An empty run's formatting does nothing; leave it out rather than misplace it.
      const keep = before && !/^<w:rPr\b[^>]*(\/>|>\s*<\/w:rPr>)$/.test(before) ? before : ''
      return `${keep}<${tag}${attrs ?? ''}>${text}</${tag}>`
    },
  )
}

/** The Word file with its text tidied; the same bytes if nothing needed it. */
export function tidyDocx(bytes: Uint8Array): Uint8Array {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    return bytes // not a zip: let the reader say so
  }
  let changed = false
  for (const name of Object.keys(files)) {
    if (!PARTS.test(name)) continue
    const xml = strFromU8(files[name]!)
    const tidy = tidyWordXml(xml)
    if (tidy !== xml) {
      files[name] = strToU8(tidy)
      changed = true
    }
  }
  return changed ? zipSync(files) : bytes
}

/* ---------------- Screenplays saved as Word files ---------------- */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')

/** Style names (or ids) screenwriting apps use, by script element. */
const SCRIPT_STYLES: Record<string, ScriptElement> = {}
const name = (el: ScriptElement, ...names: string[]) => {
  for (const n of names) SCRIPT_STYLES[norm(n)] = el
}
name('sceneHeading', 'Scene Heading', 'Slugline', 'Scene', 'Sluglines', 'Master Scene')
name('action', 'Action', 'Description', 'Scene Description')
name('character', 'Character', 'Character Name', 'EditDialogName', 'Dialog Name', 'Cue')
name('dialogue', 'Dialogue', 'Dialog', 'EditDialogContent', 'Lyrics', 'EditDialogLyric')
name('parenthetical', 'Parenthetical', 'Parens', 'Paren', 'EditDialogParen', 'Wryly')
name('transition', 'Transition')
name('shot', 'Shot')
name('actHeading', 'New Act', 'Act', 'End Act', 'EndAct', 'Act Break', 'Teaser', 'Cold Open')

const TITLE_STYLES: Record<string, keyof TitlePage> = {
  title: 'title',
  author: 'authors',
  authors: 'authors',
  writtenby: 'authors',
  credit: 'credit',
  source: 'source',
  basedon: 'source',
  draft: 'draft',
  draftdate: 'draft',
  revision: 'draft',
  contact: 'contact',
  address: 'contact',
  phone: 'contact',
  email: 'contact',
  copyright: 'contact',
  agent: 'contact',
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')

interface Para {
  style: string
  runs: RichContent[]
  text: string
}

const on = (rPr: string, tag: string) =>
  new RegExp(`<w:${tag}(\\s[^>]*)?/?>`).test(rPr) &&
  !new RegExp(`<w:${tag}\\s+w:val="(false|0|none)"`).test(rPr)

function paragraphs(xml: string, styleNames: Map<string, string>): Para[] {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? xml
  const out: Para[] = []
  for (const m of body.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const p = m[1]!
    const id = /<w:pStyle\s+w:val="([^"]*)"/.exec(p)?.[1] ?? ''
    const runs: RichContent[] = []
    for (const r of p.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
      const run = r[1]!
      const rPr = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/.exec(run)?.[1] ?? ''
      const marks = [
        ...(on(rPr, 'b') ? [{ type: 'bold' }] : []),
        ...(on(rPr, 'i') ? [{ type: 'italic' }] : []),
        ...(on(rPr, 'u') ? [{ type: 'underline' }] : []),
      ]
      let text = ''
      for (const piece of run.matchAll(
        /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/?>/g,
      ))
        text += piece[1] !== undefined ? unescapeXml(piece[1]) : ' '
      if (!text) continue
      const last = runs.at(-1)
      if (last && JSON.stringify(last.marks ?? []) === JSON.stringify(marks))
        last.text = (last.text ?? '') + text
      else runs.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text })
    }
    const text = runs.map((r) => r.text).join('')
    out.push({ style: styleNames.get(id) ?? id, runs, text })
  }
  return out
}

/** Word styles' ids to their names ("EditDialogName" → "Character"). */
function styleNamesOf(stylesXml: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of stylesXml.matchAll(
    /<w:style\b[^>]*w:styleId="([^"]*)"[^>]*>([\s\S]*?)<\/w:style>/g,
  )) {
    const n = /<w:name\s+w:val="([^"]*)"/.exec(m[2]!)?.[1]
    if (n) out.set(m[1]!, n)
  }
  return out
}

const elementOf = (style: string) => SCRIPT_STYLES[norm(style)]

/**
 * A screenplay saved as a Word file, as script content and its title page;
 * null when the file isn't one (fewer than two scene headings or speeches
 * marked by style).
 */
export function scriptFromDocx(
  bytes: Uint8Array,
): { content: RichContent; titlePage: TitlePage } | null {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (f) => f.name === 'word/document.xml' || f.name === 'word/styles.xml',
    })
  } catch {
    return null
  }
  const doc = files['word/document.xml']
  if (!doc) return null
  const styles = styleNamesOf(files['word/styles.xml'] ? strFromU8(files['word/styles.xml']) : '')
  const paras = paragraphs(tidyWordXml(strFromU8(doc)), styles)
  // Some apps mark "CUT TO FLASHBACK." as a scene heading; it's a transition.
  const kinds = paras.map((p) => {
    const k = elementOf(p.style)
    return k === 'sceneHeading' && isTransitionText(p.text) ? 'transition' : k
  })
  const headings = kinds.filter((k) => k === 'sceneHeading').length
  const cues = kinds.filter((k) => k === 'character').length
  if (headings < 2 && !(cues >= 2 && kinds.includes('dialogue'))) return null

  const titlePage: TitlePage = {}
  const nodes: RichContent[] = []
  const first = kinds.findIndex(Boolean)
  paras.forEach((p, i) => {
    const text = p.text.trim()
    if (!text) return
    if (i < first) {
      // Before the script starts: the title page.
      const field = TITLE_STYLES[norm(p.style)] ?? (/\bby$/i.test(text) ? 'credit' : undefined)
      // Placeholders left as typed ("Address", "Phone") aren't contact details.
      if (!field || norm(text) === norm(p.style)) return
      titlePage[field] = titlePage[field] ? `${titlePage[field]}\n${text}` : text
      return
    }
    const type: ScriptElement = kinds[i] ?? 'action'
    const caps = elementInfo(type)?.caps
    const runs = caps ? p.runs.map((r) => ({ ...r, text: (r.text ?? '').toUpperCase() })) : p.runs
    // Trim the paragraph's ends, as the editor would.
    const content = runs
      .map((r, k) => {
        let t = r.text ?? ''
        if (k === 0) t = t.replace(/^\s+/, '')
        if (k === runs.length - 1) t = t.replace(/\s+$/, '')
        return { ...r, text: t }
      })
      .filter((r) => r.text)
    nodes.push(content.length ? { type, content } : { type })
  })
  if (!nodes.length) return null
  return { content: { type: 'doc', content: nodes }, titlePage }
}
