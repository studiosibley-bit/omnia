/**
 * The planner's other tools, each on its own tab:
 *  - Arcs: how each main character changes, start to end, through their turning points
 *  - Threads: each subplot's scenes in order
 *  - Clues: what's planted where, what's paid off, and what's still open
 */
import { MentionTextarea } from '../mentions/MentionTextarea'
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import { plainText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import {
  addThread,
  arcMoments,
  clueStatus,
  newArc,
  removeThread,
  scenesInOrder,
  scenesInThread,
  type ClueState,
} from '../../core/plans'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { LineInput } from '../../ui/LineInput'
import { Button } from '../../ui/Button'
import { EntityPicker } from '../entries/EntityPicker'
import { EntryLink } from '../entries/parts'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

interface ToolProps {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  onOpenScene: (id: ID) => void
}

/* ------------------------------------------------------------------ */
/* Arcs                                                                */
/* ------------------------------------------------------------------ */

export function ArcsView({ doc, plan, edit, onOpenScene }: ToolProps) {
  const setArc = (id: ID, changes: { start?: string; end?: string }, key: string) =>
    edit(
      'Edit arc',
      (p) => ({ arcs: p.arcs.map((a) => (a.id === id ? { ...a, ...changes } : a)) }),
      key,
    )
  return (
    <div className={styles.tool}>
      <p className={styles.toolLede}>
        How your main characters change. Note where they start and end; mark turning points on
        scenes (in each scene’s details).
      </p>
      {plan.arcs.map((arc) => {
        const who = doc.entities[arc.entityId]
        const moments = arcMoments(plan, arc)
        return (
          <section key={arc.id} className={styles.arc}>
            <header className={styles.arcHead}>
              {who ? <EntryLink doc={doc} entity={who} /> : <span>Missing entry</span>}
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label="Stop following this arc"
                onClick={() =>
                  edit('Remove arc', (p) => ({ arcs: p.arcs.filter((a) => a.id !== arc.id) }))
                }
              >
                <Trash2 size={14} />
              </Button>
            </header>
            <ol className={styles.arcLine}>
              <li className={styles.arcEnd}>
                <span className={styles.arcLabel}>Starts as</span>
                <MentionTextarea
                  className={styles.arcText}
                  value={arc.start}
                  aria-label={`${who?.title ?? 'Character'} at the start`}
                  placeholder="Who are they at the start? What do they want, or fear?"
                  onChange={(start) => setArc(arc.id, { start }, `arc-start:${arc.id}`)}
                />
              </li>
              {moments.map(({ moment, scene }) => (
                <li key={moment.id} className={styles.arcMoment}>
                  <button
                    type="button"
                    className={styles.arcScene}
                    onClick={() => onOpenScene(scene.scene.id)}
                  >
                    Scene {scene.number} · {plainText(scene.scene.text) || 'Untitled'}
                  </button>
                  <span>{plainText(moment.text) || 'A turning point'}</span>
                </li>
              ))}
              {moments.length === 0 && (
                <li className={styles.arcMoment}>
                  <span className={styles.muted}>No turning points yet.</span>
                </li>
              )}
              <li className={styles.arcEnd}>
                <span className={styles.arcLabel}>Ends as</span>
                <MentionTextarea
                  className={styles.arcText}
                  value={arc.end}
                  aria-label={`${who?.title ?? 'Character'} at the end`}
                  placeholder="Who have they become?"
                  onChange={(end) => setArc(arc.id, { end }, `arc-end:${arc.id}`)}
                />
              </li>
            </ol>
          </section>
        )
      })}
      <EntityPicker
        doc={doc}
        exclude={new Set(plan.arcs.map((a) => a.entityId))}
        label="Follow a character’s arc"
        onPick={(id) => edit('Add arc', (p) => ({ arcs: [...p.arcs, newArc(id, newId)] }))}
        trigger={
          <Button variant="secondary">
            <Plus size={14} aria-hidden="true" /> Follow a character’s arc
          </Button>
        }
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Threads                                                             */
/* ------------------------------------------------------------------ */

export function ThreadsView({ plan, edit, onOpenScene }: ToolProps) {
  const [name, setName] = useState('')
  const total = scenesInOrder(plan.outline).length
  function add() {
    const n = name.trim()
    if (!n) return
    edit('New thread', (p) => {
      const { threads } = addThread(p, n, newId)
      return { threads }
    })
    setName('')
  }
  return (
    <div className={styles.tool}>
      <p className={styles.toolLede}>
        Subplots and storylines that weave through the story. Tag scenes with a thread (in each
        scene’s details) to see it in order here.
      </p>
      {plan.threads.map((t) => {
        const scenes = scenesInThread(plan, t.id)
        return (
          <section
            key={t.id}
            className={styles.thread}
            style={{ '--thread': `var(--color-cat-${t.color})` } as CSSProperties}
          >
            <header className={styles.threadHead}>
              <span className={styles.threadSwatch} aria-hidden="true" />
              <AutoTextarea
                singleLine
                className={styles.threadName}
                value={t.name}
                aria-label="Thread name"
                onChange={(n) =>
                  edit(
                    'Rename thread',
                    (p) => ({
                      threads: p.threads.map((x) => (x.id === t.id ? { ...x, name: n } : x)),
                    }),
                    `thread:${t.id}`,
                  )
                }
              />
              <span className={styles.muted}>
                {scenes.length} of {total} scenes
              </span>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label={`Remove thread ${t.name}`}
                onClick={() => edit('Remove thread', (p) => removeThread(p, t.id))}
              >
                <Trash2 size={14} />
              </Button>
            </header>
            <LineInput
              className={styles.threadDesc}
              value={t.description ?? ''}
              aria-label={`What ${t.name || 'this subplot'} is about`}
              placeholder="What’s this subplot about? One line."
              onChange={(description) =>
                edit(
                  'Describe subplot',
                  (p) => ({
                    threads: p.threads.map((x) => (x.id === t.id ? { ...x, description } : x)),
                  }),
                  `thread-desc:${t.id}`,
                )
              }
            />
            {scenes.length === 0 ? (
              <p className={styles.muted}>No scenes yet.</p>
            ) : (
              <ol className={styles.threadScenes}>
                {scenes.map((r) => (
                  <li key={r.scene.id}>
                    <button type="button" onClick={() => onOpenScene(r.scene.id)}>
                      <span className={styles.cardNo}>{r.number}</span>
                      {plainText(r.scene.text) || 'Untitled scene'}
                      {r.act && <span className={styles.muted}> · {plainText(r.act.text)}</span>}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      })}
      <div className={styles.addRow}>
        <input
          className={styles.inlineInput}
          value={name}
          placeholder="New thread, e.g. The romance"
          aria-label="New thread"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button variant="secondary" onClick={add} disabled={!name.trim()}>
          <Plus size={14} aria-hidden="true" /> Add thread
        </Button>
      </div>
    </div>
  )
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
