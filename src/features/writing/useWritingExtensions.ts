/**
 * The editor set-up for one document in the Writing Studio: a script's elements (with
 * its character names and scene numbering), or prose. Shared by the single-document
 * page and each scene of the whole-story view (D128), so every scene behaves the same.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { liveEntities } from '../../core/doc'
import type { RichContent, WritingDoc, WritingSettings } from '../../core/model/types'
import { numberingFor } from '../../core/production'
import { isScriptElement, toProseContent, toScriptContent } from '../../core/screenplay'
import { isScript, kindInfo } from '../../core/writing'
import { documentExtensions } from './editor/extensions'
import { scriptExtensions } from './editor/screenplay'

export function useWritingExtensions(doc: SpaceDoc, d: WritingDoc, setup: WritingSettings) {
  const script = isScript(d.kind)
  // Read by the editor as it draws, so they're always current without rebuilding it.
  const docRef = useRef(doc)
  const setupRef = useRef(setup)
  const dRef = useRef(d)
  useEffect(() => {
    docRef.current = doc
    setupRef.current = setup
    dRef.current = d
  })
  const extensions = useMemo(
    () =>
      script
        ? scriptExtensions(
            // Character names for script suggestions: the space's Characters (and People).
            () => {
              const d0 = docRef.current
              const people = new Set(
                Object.values(d0.entityTypes)
                  .filter((t) => t.presetKey === 'character' || t.presetKey === 'person')
                  .map((t) => t.id),
              )
              return liveEntities(d0)
                .filter((e) => people.has(e.typeId) && e.title.trim())
                .map((e) => e.title.trim())
            },
            // Locked numbers and the revision (D125).
            () => {
              const locked = !!setupRef.current.numbersLocked
              return {
                locked,
                numbering: () => numberingFor(docRef.current, dRef.current, locked),
                revision: setupRef.current.revision?.level ?? 0,
              }
            },
          )
        : documentExtensions(kindInfo(d.kind).placeholder),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [script, d.kind],
  )
  // Words written as prose open in a script as script lines, and the other way round.
  const prepare = useCallback(
    (c: RichContent | null) => {
      if (!c) return c
      const scriptNodes = (c.content ?? []).some((n) => isScriptElement(n.type))
      const proseNodes = (c.content ?? []).some(
        (n) => !isScriptElement(n.type) && n.type !== 'pageBreak',
      )
      if (script && proseNodes) return toScriptContent(c)
      if (!script && scriptNodes) return toProseContent(c)
      return c
    },
    [script],
  )
  return { extensions, prepare, script }
}
