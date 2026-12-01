/**
 * Two of the planner's full views (D52):
 *  - Storyboard: every scene in order with its pictures (add, reorder, remove).
 *    Phase 7 adds panels' shot, camera, lighting and dialogue.
 * Both are the same scenes as the outline — nothing is copied.
 */
import { plainText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import { scenesInOrder, setNodeFields } from '../../core/plans'
import type { SpaceDoc } from '../../core/doc'
import { PictureGrid } from '../entries/Gallery'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

interface ViewProps {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID) => void
}

/** Headings between scenes: the act (or top-level part) and the unit they sit in. */
function sectionsOf(plan: StoryPlan) {
  const refs = scenesInOrder(plan.outline)
  let lastAct: ID | null | undefined
  let lastGroup: ID | null | undefined
  return refs.map((r) => {
    const act = r.act?.id ?? null
    const group = r.group?.id ?? null
    const heading = {
      act: act !== lastAct && r.act ? plainText(r.act.text) || 'Untitled' : null,
      group: (group !== lastGroup || act !== lastAct) && r.group ? plainText(r.group.text) : null,
    }
    lastAct = act
    lastGroup = group
    return { ref: r, heading }
  })
}

export function StoryboardView({ doc, plan, edit, selectedId, onSelect }: ViewProps) {
  const rows = sectionsOf(plan)
  return (
    <div className={styles.tool}>
      <p className={styles.toolLede}>
        Each scene’s pictures — mood, shots, faces, places — in story order. Add pictures here or in
        a scene’s workspace; the first one shows on the timeline.
      </p>
      {rows.length === 0 && (
        <p className={styles.muted}>Add scenes in the Outline to start a storyboard.</p>
      )}
      {rows.map(({ ref, heading }) => {
        const s = ref.scene
        const title = plainText(s.text) || 'Untitled scene'
        return (
          <section key={s.id} className={styles.boardScene} aria-label={`Scene ${ref.number}`}>
            {heading.act && <h2 className={styles.msAct}>{heading.act}</h2>}
            <header className={styles.boardSceneHead}>
              <button
                type="button"
                className={styles.boardSceneTitle}
                data-selected={selectedId === s.id || undefined}
                onClick={() => onSelect(s.id)}
              >
                <span className={styles.cardNo}>Scene {ref.number}</span> {title}
              </button>
              {heading.group && <span className={styles.muted}>{heading.group}</span>}
            </header>
            <PictureGrid
              ids={s.imageIds ?? []}
              spaceId={doc.space.id}
              title={`Scene ${ref.number}`}
              empty="No pictures yet."
              onChange={(label, next) =>
                edit(label, (p) => ({
                  outline: setNodeFields(p.outline, s.id, { imageIds: next }),
                }))
              }
            />
          </section>
        )
      })}
    </div>
  )
}
