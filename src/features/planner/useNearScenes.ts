/** Which scenes are near the screen, for the Manuscript's Write mode (D110). */
import { useEffect, useMemo, useState, type RefObject } from 'react'
import type { ID } from '../../core/model/types'

/** How far off screen a scene still gets an editor: about two screens either way. */
const NEAR = '1500px 0px'

/**
 * Which scenes (by id) are near the screen. Scenes are found by `data-scene` inside
 * `root`; `ids` is every scene's id, so the list is watched again when it changes.
 */
export function useNearScenes(
  root: RefObject<HTMLElement | null>,
  enabled: boolean,
  ids: readonly ID[],
): ReadonlySet<ID> {
  const [near, setNear] = useState<ReadonlySet<ID>>(() => new Set())
  const key = ids.join(' ')
  useEffect(() => {
    const el = root.current
    if (!enabled || !el || !observable) return
    const io = new IntersectionObserver(
      (entries) =>
        setNear((prev) => {
          const next = new Set(prev)
          for (const e of entries) {
            const id = (e.target as HTMLElement).dataset.scene
            if (!id) continue
            if (e.isIntersecting) next.add(id)
            else next.delete(id)
          }
          return next.size === prev.size && [...next].every((x) => prev.has(x)) ? prev : next
        }),
      { rootMargin: NEAR },
    )
    el.querySelectorAll<HTMLElement>('[data-scene]').forEach((s) => io.observe(s))
    return () => io.disconnect()
  }, [root, enabled, key])
  // Without IntersectionObserver (tests), every scene is near.
  const all = useMemo(() => new Set(key ? key.split(' ') : []), [key])
  return observable ? near : all
}

const observable = typeof IntersectionObserver !== 'undefined'
