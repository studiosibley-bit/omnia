/**
 * Sub-topics with the same "+ Add" as Connections (D44): choose which topics
 * sit inside this one (or make a new one), remove with ✕. Used on topic pages
 * and in the map's details.
 */
import { Plus, X } from 'lucide-react'
import { applyPatches, entitiesOfType, type SpaceDoc } from '../../core/doc'
import { ancestors, childrenOfEntry } from '../../core/fields'
import { setParent } from '../../core/hierarchy'
import type { Entity, ID } from '../../core/model/types'
import { createEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { toast } from '../../ui/toast'
import { EntityPicker } from './EntityPicker'
import triggerStyles from './AddRelationship.module.css'

/** Entries of a kind that can have sub-entries (they have a Part of field). */
export const hasSubentries = (doc: SpaceDoc, entity: Entity) =>
  doc.entityTypes[entity.typeId]?.fieldDefs.some((f) => f.key === 'partOf') ?? false

export function subentriesOf(doc: SpaceDoc, entity: Entity) {
  return childrenOfEntry(doc, entity.id).filter((e) => e.typeId === entity.typeId)
}

/** "+ Add": pick topics to put inside this one, or name a new one. */
export function AddSubentry({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const { perform } = useActions()
  const type = doc.entityTypes[entity.typeId]
  if (!type) return null
  const kind = type.name.toLowerCase()
  // Only others of the same kind, and not this one, what it sits in, or what's already inside.
  const allowed = new Set(
    entitiesOfType(doc, type.id)
      .filter(
        (e) =>
          e.id !== entity.id &&
          !ancestors(doc, entity.id).some((a) => a.id === e.id) &&
          !subentriesOf(doc, entity).some((s) => s.id === e.id),
      )
      .map((e) => e.id),
  )
  const exclude = new Set(Object.keys(doc.entities).filter((id) => !allowed.has(id)))
  const put = (childId: ID, title: string) => {
    perform(`Make ${title} a sub-${kind}`, (ctx, d) => setParent(d!, childId, entity.id, ctx))
  }
  return (
    <EntityPicker
      doc={doc}
      exclude={exclude}
      label={`Add a sub-${kind} to ${entity.title || 'this'}`}
      onPick={(id) => put(id, doc.entities[id]?.title ?? '')}
      createTypes={[type]}
      onCreate={(title) =>
        perform(`New sub-${kind}`, (ctx, d) => {
          const made = createEntity(d!, { typeId: type.id, title }, ctx)
          return [
            ...made.patches,
            ...setParent(applyPatches(d!, made.patches), made.entity.id, entity.id, ctx),
          ]
        })
      }
      trigger={
        <button type="button" className={triggerStyles.trigger} aria-label={`Add sub-${kind}`}>
          <Plus size={14} aria-hidden="true" /> Add
        </button>
      }
    />
  )
}

/** The ✕ beside a sub-topic: it stops being inside this one (nothing is deleted). */
export function useRemoveSubentry(doc: SpaceDoc, parent: Entity) {
  const { perform, undo } = useActions()
  const kind = doc.entityTypes[parent.typeId]?.name.toLowerCase() ?? 'entry'
  return (child: Entity) => {
    perform(`Remove sub-${kind}`, (ctx, d) => setParent(d!, child.id, null, ctx))
    toast(`${child.title || 'It'} is no longer a sub-${kind} of ${parent.title || 'this'}`, {
      action: { label: 'Undo', run: () => undo() },
    })
  }
}

export function RemoveSubentry({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      className={triggerStyles.remove}
      aria-label={`Remove ${title}`}
      onClick={onClick}
    >
      <X size={13} />
    </button>
  )
}
