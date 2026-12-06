/**
 * Quick idea capture (D59): jot something down from anywhere. It becomes a
 * note in the space's Notes (or Ideas) — the first line is the title, the rest
 * the note's bullets — kept with the story you were in, if any.
 */
import { applyPatches, type SpaceDoc } from './doc'
import { readText } from './mentions'
import type { EntityType, ID } from './model/types'
import { createEntity, OpError, setFieldByKey, type OpContext } from './ops'
import { fromText } from './outline'
import type { Patch } from './patch'

/**
 * Where captured ideas go: Ideas where a space has them (A3, D97), else Notes,
 * else the first kind of entry.
 */
export function captureType(doc: SpaceDoc): EntityType | undefined {
  const types = Object.values(doc.entityTypes).filter((t) => t.deletedAt === undefined)
  return (
    types.find((t) => t.presetKey === 'idea') ??
    types.find((t) => t.presetKey === 'note') ??
    types.sort((a, b) => a.order - b.order)[0]
  )
}

const MAX_TITLE = 80

export function captureIdea(
  doc: SpaceDoc,
  text: string,
  opts: { containerId?: ID },
  ctx: OpContext,
): { entityId: ID; typeName: string; patches: Patch[] } {
  const type = captureType(doc)
  if (!type) throw new OpError('This space has nowhere to keep notes')
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) throw new OpError('Write something first')
  let title = readText(lines[0]!)
  let rest = lines.slice(1)
  if (title.length > MAX_TITLE) {
    // One long thought: a short title, and the whole thought as the note.
    title = `${title.slice(0, MAX_TITLE).replace(/\s+\S*$/, '')}…`
    rest = lines
  }
  const made = createEntity(
    doc,
    { typeId: type.id, title, ...(opts.containerId ? { containerId: opts.containerId } : {}) },
    ctx,
  )
  let patches = made.patches
  // A captured idea starts at the first stage ("Spark"), not "No stage" (A3, D97).
  const stage = type.fieldDefs.find((f) => f.key === 'stage' && f.kind === 'select')
  if (stage?.options?.[0]) {
    patches = [
      ...patches,
      ...setFieldByKey(
        applyPatches(doc, patches),
        made.entity.id,
        { key: 'stage', label: stage.label, kind: 'select' },
        stage.options[0],
        ctx,
      ),
    ]
  }
  if (rest.length) {
    const d = applyPatches(doc, patches)
    const body = type.fieldDefs.find((f) => f.kind === 'outline')
    if (body) {
      patches = [
        ...patches,
        ...setFieldByKey(
          d,
          made.entity.id,
          { key: body.key ?? 'body', label: body.label, kind: 'outline' },
          { nodes: fromText(rest.join('\n'), ctx.newId) },
          ctx,
        ),
      ]
    }
  }
  return { entityId: made.entity.id, typeName: type.name, patches }
}
