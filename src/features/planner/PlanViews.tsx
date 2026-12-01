/**
 * Two of the planner's full views (D52):
 *  - Storyboard: every scene in order with its pictures (add, reorder, remove).
 *    Phase 7 adds panels' shot, camera, lighting and dialogue.
 *  - Manuscript: every scene's draft, read in order as one, with word counts.
 *    Phase 8 adds drafts history and export.
 * Both are the same scenes as the outline — nothing is copied.
 */
import { plainText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import { findPlanNode, scenesInOrder, setNodeFields, wordCount } from '../../core/plans'
import type { SpaceDoc } from '../../core/doc'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { plural } from '../../ui/format'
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

export function ManuscriptView({ plan, edit, selectedId, onSelect }: ViewProps) {
  const rows = sectionsOf(plan)
  const total = rows.reduce((n, r) => n + wordCount(r.ref.scene.draft), 0)
  return (
    <div className={styles.manuscript}>
      <p className={styles.toolLede}>
        The story, written scene by scene and read as one. Each scene’s words are kept with the
        scene, so moving a scene in the outline moves its words too.{' '}
        <strong>{total.toLocaleString()}</strong> {total === 1 ? 'word' : 'words'} so far.
      </p>
      {rows.length === 0 && (
        <p className={styles.muted}>Add scenes in the Outline, then write them here.</p>
      )}
      {rows.map(({ ref, heading }) => {
        const s = ref.scene
        const words = wordCount(s.draft)
        return (
          <section key={s.id} className={styles.msScene}>
            {heading.act && <h2 className={styles.msAct}>{heading.act}</h2>}
            {heading.group && <h3 className={styles.msGroup}>{heading.group}</h3>}
            <header className={styles.msHead}>
              <button
                type="button"
                className={styles.msTitle}
                data-selected={selectedId === s.id || undefined}
                onClick={() => onSelect(s.id)}
              >
                {ref.number}. {plainText(s.text) || 'Untitled scene'}
              </button>
              <span className={styles.muted}>{plural(words, 'word')}</span>
            </header>
            <AutoTextarea
              className={styles.msText}
              value={s.draft ?? ''}
              aria-label={`Scene ${ref.number} draft`}
              placeholder="Write the scene…"
              onChange={(draft) =>
                edit(
                  'Write',
                  (p) =>
                    findPlanNode(p.outline.nodes, s.id)
                      ? { outline: setNodeFields(p.outline, s.id, { draft }) }
                      : {},
                  `draft:${s.id}`,
                )
              }
            />
          </section>
        )
      })}
    </div>
  )
}
