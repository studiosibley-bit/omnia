import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../../core/doc'
import type { ID } from '../../core/model/types'
import { createEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { toast } from '../../ui/toast'
import { matchScore } from '../entries/match'

export interface MentionItem {
  id: ID
  title: string
  typeName: string
  icon: string
  color: string
  /** The other name it was found by ("Gran" for Wren), if that matched better (D104). */
  alias?: string
}

export interface MentionApi {
  /** The current name of an entry, or undefined if it's gone. */
  titleOf: (id: ID) => string | undefined
  /** Its other names (D104). */
  aliasesOf: (id: ID) => string[]
  isLive: (id: ID) => boolean
  search: (query: string) => MentionItem[]
  /** Types offered for "Create “…” as …": every type in the space, most used first. */
  createTypes: () => Array<{ id: ID; name: string }>
  create: (title: string, typeId: ID) => ID | null
  open: (id: ID) => void
}

const fallback: MentionApi = {
  titleOf: () => undefined,
  aliasesOf: () => [],
  isLive: () => true,
  search: () => [],
  createTypes: () => [],
  create: () => null,
  open: () => {},
}

const PEOPLE = new Set(['person', 'character'])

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
      aliasesOf: (id) => doc.entities[id]?.aliases ?? [],
      isLive: (id) => !!doc.entities[id] && doc.entities[id]!.deletedAt === undefined,
      search: (query) => {
        const q = query.trim()
        const scored = live
          .map((e) => {
            const t = doc.entityTypes[e.typeId]
            let score = q ? matchScore(e.title, q, [t?.name ?? '']) : 1
            let alias: string | undefined
            for (const a of q ? (e.aliases ?? []) : []) {
              const s = matchScore(a, q)
              if (s > score) [score, alias] = [s, a]
            }
            return { e, t, score, alias }
          })
          .filter((x) => x.score > 0 && x.e.title)
          .sort((a, b) => b.score - a.score || b.e.updatedAt - a.e.updatedAt)
          .slice(0, 6)
        return scored.map(({ e, t, alias }) => ({
          id: e.id,
          title: e.title,
          ...(alias ? { alias } : {}),
          typeName: t?.name ?? '',
          icon: t?.icon ?? 'StickyNote',
          color: t?.color ?? 'violet',
        }))
      },
      createTypes: () =>
        [...entityTypesInOrder(doc)]
          .sort(
            (a, b) =>
              // "@" is mostly for people, so a new name defaults to a person; then most used.
              Number(PEOPLE.has(b.presetKey ?? '')) - Number(PEOPLE.has(a.presetKey ?? '')) ||
              (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
              a.order - b.order,
          )
          .map((t) => ({ id: t.id, name: t.name })),
      create: (title, typeId) => {
        const made = perform(`New ${title}`, (ctx, d) => createEntity(d!, { typeId, title }, ctx))
        if (!made) return null
        // Just the name for now; the details can wait. Say where it went, in case.
        const type = doc.entityTypes[typeId]
        toast(`Added “${made.entity.title}” to ${type?.pluralName ?? 'entries'}`, {
          action: {
            label: 'Open',
            run: () => navigate(`/space/${doc.space.id}/entry/${made.entity.id}`),
          },
        })
        return made.entity.id
      },
      open: (id) => navigate(`/space/${doc.space.id}/entry/${id}`),
    }
  }, [doc, perform, navigate])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
