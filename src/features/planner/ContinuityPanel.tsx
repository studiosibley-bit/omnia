/**
 * Continuity checks (D55): what may not add up in the plan, each pointing at
 * its scenes. Worked out from the scenes — nothing to fill in.
 */
import { AlertTriangle, CheckCircle2, Info, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { continuityIssues, type IssueArea } from '../../core/continuity'
import type { ID, StoryPlan } from '../../core/model/types'
import { readText } from '../../core/mentions'
import { restoreEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { toast } from '../../ui/toast'
import styles from './Manuscript.module.css'

const AREAS: Record<IssueArea, string> = {
  clues: 'Clues',
  time: 'Time',
  people: 'People & places',
  subplots: 'Subplots',
  structure: 'Structure',
}

export function ContinuityPanel({
  doc,
  plan,
  onScene,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  onScene: (id: ID) => void
}) {
  const { perform } = useActions()
  const issues = useMemo(() => continuityIssues(doc, plan), [doc, plan])
  const problems = issues.filter((i) => i.level === 'problem').length
  return (
    <section className={styles.checks} aria-label="Continuity checks">
      <h2 className={styles.checksTitle}>Continuity</h2>
      {issues.length === 0 ? (
        <p className={styles.checksOk}>
          <CheckCircle2 size={16} aria-hidden="true" /> Nothing to flag — clues, times, people and
          subplots all add up.
        </p>
      ) : (
        <>
          <p className={styles.hint}>
            {problems > 0 && `${problems} to fix · `}
            {issues.length - problems} worth a look
          </p>
          <ul className={styles.issueList}>
            {issues.map((i) => (
              <li key={i.id} className={styles.issue} data-level={i.level}>
                {i.level === 'problem' ? (
                  <AlertTriangle size={15} className={styles.issueIcon} aria-label="To fix" />
                ) : (
                  <Info size={15} className={styles.issueIcon} aria-label="Worth a look" />
                )}
                <div className={styles.issueBody}>
                  <span className={styles.issueArea}>{AREAS[i.area]}</span>
                  <p>{i.text}</p>
                  {i.restoreId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      className={styles.issueRestore}
                      onClick={() => {
                        const name = doc.entities[i.restoreId!]?.title || 'Untitled'
                        perform('Restore', (ctx, d) => restoreEntity(d!, i.restoreId!, ctx))
                        toast(`Restored “${name}”`)
                      }}
                    >
                      <RotateCcw size={14} aria-hidden="true" /> Restore{' '}
                      {doc.entities[i.restoreId]?.title || 'it'}
                    </Button>
                  )}
                  {i.scenes.length > 0 && (
                    <span className={styles.issueScenes}>
                      {i.scenes.slice(0, 8).map((r) => (
                        <button
                          key={r.scene.id}
                          type="button"
                          title={readText(r.scene.text) || 'Untitled scene'}
                          onClick={() => onScene(r.scene.id)}
                        >
                          Scene {r.number}
                        </button>
                      ))}
                      {i.scenes.length > 8 && <span>+{i.scenes.length - 8} more</span>}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
