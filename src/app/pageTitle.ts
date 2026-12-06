/**
 * The window's title for each page (K2, D95): what you're looking at, then the
 * space, then the app — so screen readers, browser tabs and history can tell
 * pages apart.
 */
import type { SpaceDoc } from '../core/doc'

const APP = 'Story Studio'

function join(...parts: Array<string | undefined>): string {
  return parts.filter((p) => p && p.trim()).join(' — ')
}

/** `path` is the router's pathname, e.g. "/space/abc/entry/xyz". */
export function pageTitle(path: string, doc: SpaceDoc | null | undefined): string {
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'settings') return join('Settings', APP)
  if (parts[0] === 'design') return join('Design system', APP)
  if (parts[0] !== 'space') return join('Spaces', APP)
  if (!doc || doc.space.id !== parts[1]) return APP
  const space = doc.space.title || 'Untitled space'
  const [, , section, id] = parts
  const untitled = (t: string | undefined, fallback: string) => (t && t.trim()) || fallback
  let here: string | undefined
  if (!section) here = 'Overview'
  else if (section === 'trash') here = 'Trash'
  else if (section === 'write' && !id) here = 'Writing'
  else if (section === 'write') here = untitled(doc.documents[id!]?.title, 'Untitled document')
  else if (section === 'type') here = doc.entityTypes[id!]?.pluralName
  else if (section === 'entry') here = untitled(doc.entities[id!]?.title, 'Untitled')
  else if (section === 'story') here = untitled(doc.projects[id!]?.title, 'Untitled story')
  else if (section === 'map') here = untitled(doc.maps[id!]?.title, 'Untitled map')
  return join(here, space, APP)
}
