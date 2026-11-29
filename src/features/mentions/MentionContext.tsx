import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../../core/doc'
import type { ID } from '../../core/model/types'
import { createEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { matchScore } from '../entries/match'

export interface MentionItem {
  id: ID
  title: string
  typeName: string
  icon: string
  color: string
}

export interface MentionApi {
  /** The current name of an entry, or undefined if it's gone. */
  titleOf: (id: ID) => string | undefined
  isLive: (id: ID) => boolean
  search: (query: string) => MentionItem[]
  /** Types offered for "Create “…” as …", most used first. */
  createTypes: () => Array<{ id: ID; name: string }>
  create: (title: string, typeId: ID) => ID | null
  open: (id: ID) => void
}

const fallback: MentionApi = {
  titleOf: () => undefined,
  isLive: () => true,
  search: () => [],
  createTypes: () => [],
  create: () => null,
  open: () => {},
}

const Ctx = createContext<MentionApi>(fallback)
export const useMentions = () => useContext(Ctx)

/** Gives every text box inside it the ability to @-mention entries of this space. */
export function MentionProvider({ doc, children }: { doc: SpaceDoc; children: ReactNode }) {
  const { perform } = useActions()
  const navigate = useNavigate()

  const api = useMemo<MentionApi>(() => {
    const live = liveEntities(doc)
    const counts = new Map<string, number>()
    for (const e of live) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1)
    return {
      titleOf: (id) => doc.entities[id]?.title || undefined,
      isLive: (id) => !!doc.entities[id] && doc.entities[id]!.deletedAt === undefined,
      search: (query) => {
        const q = query.trim()
        const scored = live
          .map((e) => {
            const t = doc.entityTypes[e.typeId]
            return { e, t, score: q ? matchScore(e.title, q, [t?.name ?? '']) : 1 }
          })
          .filter((x) => x.score > 0 && x.e.title)
          .sort((a, b) => b.score - a.score || b.e.updatedAt - a.e.updatedAt)
          .slice(0, 6)
        return scored.map(({ e, t }) => ({
          id: e.id,
          title: e.title,
          typeName: t?.name ?? '',
          icon: t?.icon ?? 'StickyNote',
          color: t?.color ?? 'violet',
        }))
      },
      createTypes: () =>
        [...entityTypesInOrder(doc)]
          .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.order - b.order)
          .slice(0, 3)
          .map((t) => ({ id: t.id, name: t.name })),
      create: (title, typeId) =>
        perform(`New ${title}`, (ctx, d) => createEntity(d!, { typeId, title }, ctx))?.entity.id ??
        null,
      open: (id) => navigate(`/space/${doc.space.id}/entry/${id}`),
    }
  }, [doc, perform, navigate])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
