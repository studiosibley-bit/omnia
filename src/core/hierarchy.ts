/**
 * Sub-topics (and places within places): set what an entry sits inside (D44).
 * The parent is stored in the entry's Part of field; a plain "part of"
 * connection to one of the same kind is replaced, so there's only ever one.
 */
import { applyPatches, type SpaceDoc } from './doc'
import { connectionsOf } from './graph'
import type { ID } from './model/types'
import { addLink, removeLink, setFieldByKey } from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'

export function setParent(
  doc: SpaceDoc,
  childId: ID,
  parentId: ID | null,
  ctx: OpContext,
): Patch[] {
  const child = doc.entities[childId]
  if (!child) return []
  const patches: Patch[] = []
  let d = doc
  const field = child.fields.find((f) => f.key === 'partOf')
  // Whatever it sat inside before goes.
  for (const c of connectionsOf(d, childId)) {
    const isField = field && c.link.fieldId === field.id && c.link.fromId === childId
    const isPlain =
      c.link.fromId === childId &&
      !c.link.fieldId &&
      c.link.kind.trim().toLowerCase() === 'part of' &&
      c.other.typeId === child.typeId
    if (isField || isPlain) {
      const p = removeLink(d, c.link.id)
      patches.push(...p)
      d = applyPatches(d, p)
    }
  }
  if (!parentId) return patches
  if (parentId === childId) return patches
  // The Part of field, added if this entry doesn't have one any more.
  let f = d.entities[childId]!.fields.find((x) => x.key === 'partOf')
  if (!f) {
    const p = setFieldByKey(
      d,
      childId,
      { key: 'partOf', label: 'Part of', kind: 'entityRef' },
      null,
      ctx,
    )
    patches.push(...p)
    d = applyPatches(d, p)
    f = d.entities[childId]!.fields.find((x) => x.key === 'partOf')!
  }
  const link = addLink(d, { fromId: childId, toId: parentId, kind: f.label, fieldId: f.id }, ctx)
  return [...patches, ...link.patches]
}
