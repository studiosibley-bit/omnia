/**
 * How a book is laid out when it leaves the app (D115, writer's review P2-6):
 * a look (standard manuscript format, a reading copy, or the story's own page
 * setup), front matter (a title page, a dedication) and how chapters are
 * headed. `manuscriptDocument` uses these; the choices are kept on the story.
 */
import type {
  BookExport,
  BookLook,
  ChapterStyle,
  RichContent,
  WritingSettings,
} from './model/types'

export type { BookExport, BookLook, ChapterStyle }

export const DEFAULT_BOOK_EXPORT: BookExport = {
  look: 'standard',
  titlePage: true,
  chapterStyle: 'title',
  sceneTitles: false,
}

export const LOOKS: ReadonlyArray<{ value: BookLook; label: string; about: string }> = [
  {
    value: 'standard',
    label: 'Standard manuscript',
    about:
      'For agents, editors and competitions: Times 12, double-spaced, 1-inch margins, your surname, title and page number at the top, and # between scenes.',
  },
  {
    value: 'reading',
    label: 'Reading copy',
    about: 'A comfortable book page (A5) to read on screen or print for yourself.',
  },
  {
    value: 'own',
    label: 'My page setup',
    about: 'The paper, font and spacing set in this story’s Page setup.',
  },
]

export const CHAPTER_STYLES: ReadonlyArray<{ value: ChapterStyle; label: string }> = [
  { value: 'title', label: 'As written ("The Harbour")' },
  { value: 'number', label: 'Numbered ("Chapter One")' },
  { value: 'both', label: 'Both ("Chapter One", then "The Harbour")' },
]

/** The last word of a name: "Jane Q. Smith" → "Smith". */
export function surname(author: string | undefined): string {
  const words = (author ?? '').trim().split(/\s+/).filter(Boolean)
  return words.at(-1) ?? ''
}

/** The page setup a look stands for. */
export function lookSettings(
  look: BookLook,
  own: WritingSettings,
  title: string,
  author?: string,
): WritingSettings {
  if (look === 'standard') {
    const short = title.trim().toUpperCase()
    const head = [surname(author), short.length > 32 ? `${short.slice(0, 30).trim()}…` : short]
      .filter(Boolean)
      .join(' / ')
    return {
      font: 'times',
      size: 12,
      lineHeight: 2,
      indent: true,
      paragraphSpacing: 0,
      page: 'letter',
      orientation: 'portrait',
      margins: { top: 1, right: 1, bottom: 1, left: 1 },
      header: head,
      headerRight: true,
      pageNumbers: true,
    }
  }
  if (look === 'reading')
    return {
      font: 'serif',
      size: 11,
      lineHeight: 1.45,
      indent: true,
      paragraphSpacing: 0,
      page: 'a5',
      orientation: 'portrait',
      margins: { top: 0.8, right: 0.7, bottom: 0.8, left: 0.7 },
      pageNumbers: true,
    }
  const { titlePage: _t, ...rest } = own
  return rest
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

/** 1 → "One", 42 → "Forty-Two"; past 99, digits. */
export function numberWord(n: number): string {
  if (n < 1 || n > 99 || !Number.isInteger(n)) return String(n)
  if (n < 20) return ONES[n]!
  const t = TENS[Math.floor(n / 10)]!
  return n % 10 ? `${t}-${ONES[n % 10]}` : t
}

/** "about 85,000 words": to the nearest 1,000 for a long work, 100 for a short one. */
export function roughWords(words: number): string {
  const step = words >= 10_000 ? 1000 : 100
  const n = Math.max(step, Math.round(words / step) * step)
  return `about ${n.toLocaleString('en-US')} words`
}

const text = (t: string): RichContent[] => (t ? [{ type: 'text', text: t }] : [])
const para = (t: string, align?: 'center' | 'right', italic = false): RichContent => ({
  type: 'paragraph',
  ...(align ? { attrs: { textAlign: align } } : {}),
  content: t ? [{ type: 'text', text: t, ...(italic ? { marks: [{ type: 'italic' }] } : {}) }] : [],
})
const blank = (n: number): RichContent[] => Array.from({ length: n }, () => para(''))

/** The pages before the story: a title page and a dedication, each on its own page. */
export function frontMatter(book: BookExport, title: string, words: number): RichContent[] {
  const out: RichContent[] = []
  const author = book.author?.trim()
  if (book.titlePage) {
    if (book.look === 'standard') {
      // Name and contact top left, the length top right, the title halfway down.
      out.push(para(roughWords(words), 'right'))
      if (author) out.push(para(author))
      for (const line of (book.contact ?? '').split('\n').map((l) => l.trim()))
        if (line) out.push(para(line))
      out.push(...blank(8))
      out.push({
        type: 'heading',
        attrs: { level: 1, textAlign: 'center' },
        content: text(title.toUpperCase()),
      })
      if (author) out.push(para(`by ${author}`, 'center'))
    } else {
      out.push(...blank(6))
      out.push({ type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: text(title) })
      if (author) out.push(para(author, 'center'))
    }
    out.push({ type: 'pageBreak' })
  }
  const dedication = book.dedication?.trim()
  if (dedication) {
    out.push(...blank(6))
    for (const line of dedication.split('\n')) out.push(para(line.trim(), 'center', true))
    out.push({ type: 'pageBreak' })
  }
  return out
}
