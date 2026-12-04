/**
 * Pictures you already have, offered where you'd want them (audit L11, D80):
 * a scene's storyboard suggests the portraits and pictures of who and what
 * is in it; a story's mood board suggests those of its cast and places, the
 * most-seen first. Adding one shares the same picture — nothing is copied.
 */
import { isLive, type SpaceDoc } from './doc'
import type { Entity, ID, PlanNode, StoryPlan } from './model/types'
import { sceneEntityIds, scenesInOrder } from './plans'

export interface PictureIdea {
  imageId: ID
  entity: Entity
}

/** The pictures of these entries, in order, leaving out the ones in `skip`. */
export function entryPictures(
  doc: Pick<SpaceDoc, 'entities'>,
  ids: Iterable<ID>,
  skip: Iterable<ID> = [],
  limit = 12,
): PictureIdea[] {
  const seen = new Set(skip)
  const out: PictureIdea[] = []
  for (const id of ids) {
    const entity = doc.entities[id]
    if (!entity || !isLive(entity)) continue
    for (const imageId of entity.imageIds ?? []) {
      if (seen.has(imageId)) continue
      seen.add(imageId)
      out.push({ imageId, entity })
      if (out.length >= limit) return out
    }
  }
  return out
}

/** Pictures of who and what is in a scene, not on its storyboard yet. */
export function scenePictureIdeas(
  doc: Pick<SpaceDoc, 'entities'>,
  scene: PlanNode,
  limit = 6,
): PictureIdea[] {
  // Where and whose eyes first, then the rest of the cast and mentions.
  const ids = [scene.placeId, scene.povId, scene.eventId, ...sceneEntityIds(scene)].filter(
    (id): id is ID => !!id,
  )
  return entryPictures(doc, ids, scene.imageIds ?? [], limit)
}

/** Pictures of the story's cast, places and events, the most-seen first. */
export function storyPictureIdeas(
  doc: Pick<SpaceDoc, 'entities'>,
  plan: Pick<StoryPlan, 'outline'>,
  skip: Iterable<ID>,
  limit = 12,
): PictureIdea[] {
  const count = new Map<ID, number>()
  for (const r of scenesInOrder(plan.outline))
    for (const id of sceneEntityIds(r.scene)) count.set(id, (count.get(id) ?? 0) + 1)
  const ids = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return entryPictures(doc, ids, skip, limit)
}
