/* Test helpers for the core layer. Not imported by app code. */
import { applyPatches, emptyDoc, type SpaceDoc } from './doc'
import { sequentialIds } from './ids'
import type { SpaceKind } from './model/types'
import { createSpace, type OpContext } from './ops'

export function testContext(start = 1_000): OpContext & { advance: (ms: number) => void } {
  let t = start
  return {
    now: () => t,
    newId: sequentialIds(),
    advance: (ms: number) => {
      t += ms
    },
  }
}

export function testSpace(kind: SpaceKind = 'story', ctx = testContext()) {
  const { space, patches } = createSpace({ title: 'The Tidelands', kind }, ctx)
  const doc: SpaceDoc = applyPatches(emptyDoc(space), patches)
  return { doc, ctx, space }
}

export function typeByKey(doc: SpaceDoc, key: string) {
  const type = Object.values(doc.entityTypes).find((t) => t.presetKey === key)
  if (!type) throw new Error(`No preset type ${key}`)
  return type
}
