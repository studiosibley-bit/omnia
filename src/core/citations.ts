/**
 * Citing a source in writing (audit L6): a footnote that names the source
 * and remembers which Source entry it is, so the source knows where it's used.
 */
import type { Entity, Field } from './model/types'

const text = (f: Field | undefined): string => {
  const v = f?.value
  if (typeof v === 'string') return v.trim()
  if (v && typeof v === 'object' && !Array.isArray(v) && 'label' in v)
    return String((v as { label?: unknown }).label ?? '').trim()
  return ''
}

const field = (e: Entity, key: string, label: string) =>
  e.fields.find((f) => f.key === key) ?? e.fields.find((f) => f.label === label)

/** "Author, Title (Date)." — whatever of those the source has. */
export function citationOf(source: Pick<Entity, 'title' | 'fields'>): string {
  const e = source as Entity
  const author = text(field(e, 'author', 'Author'))
  const date = text(field(e, 'date', 'Date'))
  const title = source.title.trim() || 'Untitled source'
  const main = [author, title].filter(Boolean).join(', ')
  return `${main}${date ? ` (${date})` : ''}.`
}
