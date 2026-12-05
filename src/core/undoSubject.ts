/**
 * What an undo step is about (audit S3, D84): the thing it changed, by name,
 * and where to see it — so Undo can say "Undo Rename entry — Nell Harrow"
 * and, after undoing something on another page, offer to show it.
 */
import { isLive, type SpaceDoc } from './doc'
import type { HistoryEntry } from './history'
import type { ID } from './model/types'
import type { Patch } from './patch'

export interface UndoSubject {
  /** "Rename entry — Nell Harrow", or just the label when there's no single name. */
  text: string
  /** The page that shows the change, if it's still there. */
  path?: string
}

type Named = { id: ID; title?: string; deletedAt?: number }

// Which change in a step names it: the thing itself before its parts.
const ORDER: Patch['table'][] = [
  'entities',
  'documents',
  'projects',
  'plans',
  'maps',
  'entityTypes',
  'mapNodes',
  'mapItems',
  'links',
]

function primary(patches: readonly Patch[]): Patch | undefined {
  for (const table of ORDER) {
    const p = patches.find((x) => x.table === table)
    if (p) return p
  }
  return undefined
}

/** Name and place of an undo step, looked up in the space as it is now. */
export function undoSubject(entry: HistoryEntry, doc: SpaceDoc): UndoSubject {
  const base = `/space/${doc.space.id}`
  const p = primary(entry.patches)
  if (!p) return { text: entry.label }
  const record = (p.after ?? p.before) as unknown as Named & Record<string, unknown>
  let name = ''
  let path: string | undefined
  switch (p.table) {
    case 'entities': {
      const e = doc.entities[p.id]
      name = (e ?? record).title ?? ''
      if (e && isLive(e)) path = `${base}/entry/${p.id}`
      break
    }
    case 'documents': {
      const d = doc.documents[p.id]
      name = (d ?? record).title ?? ''
      if (d && isLive(d) && d.role === 'document') path = `${base}/write/${p.id}`
      break
    }
    case 'projects': {
      const story = doc.projects[p.id]
      name = (story ?? record).title ?? ''
      if (story && isLive(story) && !story.entryId) path = `${base}/story/${p.id}`
      break
    }
    case 'plans': {
      const projectId = (record.projectId as ID | undefined) ?? doc.plans[p.id]?.projectId
      const story = projectId ? doc.projects[projectId] : undefined
      name = story?.title ?? ''
      if (story && isLive(story)) path = `${base}/story/${story.id}`
      break
    }
    case 'maps':
    case 'mapNodes':
    case 'mapItems': {
      const mapId = p.table === 'maps' ? p.id : (record.mapId as ID | undefined)
      const map = mapId ? doc.maps[mapId] : undefined
      name = map?.title ?? (p.table === 'maps' ? (record.title ?? '') : '')
      if (map && isLive(map)) path = `${base}/map/${map.id}`
      break
    }
    case 'entityTypes': {
      const t = doc.entityTypes[p.id]
      name = ((t ?? record) as { pluralName?: string }).pluralName ?? ''
      if (t && isLive(t)) path = `${base}/type/${p.id}`
      break
    }
    case 'links': {
      const from = doc.entities[record.fromId as ID]
      name = from?.title ?? ''
      if (from && isLive(from)) path = `${base}/entry/${from.id}`
      break
    }
  }
  name = name.trim()
  // Labels that already carry the name ("Moved “Nell” …") don't need it twice.
  const text = name && !entry.label.includes(name) ? `${entry.label} — ${name}` : entry.label
  return path ? { text, path } : { text }
}
