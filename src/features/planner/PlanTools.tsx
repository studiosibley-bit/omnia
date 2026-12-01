/**
 * Clues (under Subplots): what's planted where, what's paid off, and what's
 * still open. (Characters and Subplots live in PlanArcs, D53.)
 */
import { MentionTextarea } from '../mentions/MentionTextarea'
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import { plainText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import { clueStatus, scenesInOrder, type ClueState } from '../../core/plans'
import { Button } from '../../ui/Button'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

interface ToolProps {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  onOpenScene: (id: ID) => void
}

/* ------------------------------------------------------------------ */
/* Clues                                                               */
/* ------------------------------------------------------------------ */

const STATE_LABEL: Record<ClueState, string> = {
  'not planted': 'Not planted yet',
  open: 'Still open',
  'paid off': 'Paid off',
  'out of order': 'Paid off before it’s planted',
}

export function CluesView({ plan, edit }: ToolProps) {
  const info = useMemo(() => clueStatus(plan), [plan])
  const scenes = useMemo(() => scenesInOrder(plan.outline), [plan.outline])
  const open = info.filter((c) => c.state !== 'paid off').length
  const setClue = (
    id: ID,
    changes: Partial<StoryPlan['clues'][number]>,
    label: string,
    key?: string,
  ) =>
    edit(
      label,
      (p) => ({ clues: p.clues.map((c) => (c.id === id ? { ...c, ...changes } : c)) }),
      key,
    )
  const sceneSelect = (value: ID | null, label: string, onChange: (id: ID | null) => void) => (
    <select
      className={styles.sceneSelect}
      value={value ?? ''}
      aria-label={label}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">—</option>
      {scenes.map((r) => (
        <option key={r.scene.id} value={r.scene.id}>
          {r.number}. {plainText(r.scene.text).slice(0, 48) || 'Untitled scene'}
        </option>
      ))}
    </select>
  )
  return (
    <div className={styles.tool}>
      <p className={styles.toolLede}>
        Set-ups and pay-offs: a clue planted early, a reveal later.{' '}
        {info.length > 0 &&
          (open
            ? `${open} still need${open === 1 ? 's' : ''} attention.`
            : 'Every clue is paid off.')}
      </p>
      {info.length > 0 && (
        <table className={styles.clueTable}>
          <thead>
            <tr>
              <th>Clue</th>
              <th>Planted in</th>
              <th aria-hidden="true" />
              <th>Paid off in</th>
              <th>State</th>
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {info.map(({ clue, state }) => (
              <tr key={clue.id}>
                <td>
                  <MentionTextarea
                    singleLine
                    className={styles.clueText}
                    value={clue.text}
                    placeholder="What’s the clue?"
                    aria-label="Clue"
                    onChange={(text) => setClue(clue.id, { text }, 'Edit clue', `clue:${clue.id}`)}
                  />
                </td>
                <td>
                  {sceneSelect(clue.plantedIn, 'Planted in', (plantedIn) =>
                    setClue(clue.id, { plantedIn }, 'Plant clue'),
                  )}
                </td>
                <td aria-hidden="true">
                  <ArrowRight size={14} className={styles.muted} />
                </td>
                <td>
                  {sceneSelect(clue.revealedIn, 'Paid off in', (revealedIn) =>
                    setClue(clue.id, { revealedIn }, 'Pay off clue'),
                  )}
                </td>
                <td>
                  <span className={styles.clueState} data-state={state}>
                    {state === 'paid off' ? (
                      <CheckCircle2 size={13} aria-hidden="true" />
                    ) : state === 'out of order' ? (
                      <AlertTriangle size={13} aria-hidden="true" />
                    ) : (
                      <Circle size={13} aria-hidden="true" />
                    )}
                    {STATE_LABEL[state]}
                  </span>
                </td>
                <td>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    aria-label="Remove clue"
                    onClick={() =>
                      edit('Remove clue', (p) => ({
                        clues: p.clues.filter((c) => c.id !== clue.id),
                      }))
                    }
                  >
                    <Trash2 size={14} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button
        variant="secondary"
        onClick={() =>
          edit('New clue', (p) => ({
            clues: [...p.clues, { id: newId(), text: '', plantedIn: null, revealedIn: null }],
          }))
        }
      >
        <Plus size={14} aria-hidden="true" /> Add a clue
      </Button>
    </div>
  )
}
