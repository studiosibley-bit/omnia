/**
 * The arc and subplot trackers (D53).
 *
 * Characters: for each character you follow — what they want and need, the
 * flaw in the way, the fight inside them, the shape of their arc, and their
 * journey: each step (turning point, decision, setback…) tied to a scene,
 * moving them toward or away from who they become, drawn as a line along the
 * story. Above them all, who appears in which scene.
 *
 * Subplots: the weave — every subplot against every scene (click a square to
 * put a scene in a subplot or take it out), where subplots cross, and for each
 * subplot its scenes, who it involves and its progress.
 *
 * All of it is the plan's own scenes; picking a scene opens its details beside.
 */
import { ArrowDownRight, ArrowRight, ArrowUpRight, Plus, Trash2, X } from 'lucide-react'
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { fieldByKey } from '../../core/fields'
import { newId } from '../../core/ids'
import { plainText } from '../../core/mentions'
import type { ArcMoment, ID, PlanArc, StoryPlan } from '../../core/model/types'
import {
  addThread,
  ARC_SHAPES,
  arcJourney,
  MOMENT_KINDS,
  newArc,
  presence,
  removeThread,
  scenesInOrder,
  scenesInThread,
  threadCast,
  threadCrossings,
  threadWeave,
  toggleThreadScene,
  type SceneRef,
} from '../../core/plans'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { plural } from '../../ui/format'
import { StoredImage } from '../../ui/ImageSlot'
import { LineInput } from '../../ui/LineInput'
import { initials } from '../entries/display'
import { EntityPicker } from '../entries/EntityPicker'
import { EntryLink } from '../entries/parts'
import { MentionTextarea } from '../mentions/MentionTextarea'
import type { PlanEdit } from './usePlanEdit'
import styles from './PlanArcs.module.css'

interface Props {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID) => void
}

const sceneTitle = (r: SceneRef) => plainText(r.scene.text) || 'Untitled scene'

/* ------------------------------------------------------------------ */
/* The weave: rows against scenes                                      */
/* ------------------------------------------------------------------ */

interface WeaveRow {
  key: string
  label: ReactNode
  /** Plain name, for screen readers. */
  name: string
  color: string
  cells: Array<'on' | 'off' | 'mark'>
}

function Weave({
  caption,
  scenes,
  rows,
  selectedId,
  onSelect,
  onToggle,
}: {
  caption: string
  scenes: SceneRef[]
  rows: WeaveRow[]
  selectedId: ID | null
  onSelect: (id: ID) => void
  /** Clicking a square puts the scene in that row or takes it out. */
  onToggle?: (row: number, col: number) => void
}) {
  if (!scenes.length || !rows.length) return null
  return (
    <div className={styles.weaveWrap}>
      <table className={styles.weave}>
        <caption className={styles.srOnly}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={styles.weaveCorner}>
              Scene
            </th>
            {scenes.map((r) => (
              <th key={r.scene.id} scope="col">
                <button
                  type="button"
                  className={styles.weaveScene}
                  data-selected={selectedId === r.scene.id || undefined}
                  title={`Scene ${r.number}: ${sceneTitle(r)}`}
                  aria-label={`Scene ${r.number}: ${sceneTitle(r)}`}
                  onClick={() => onSelect(r.scene.id)}
                >
                  {r.number}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={row.key} style={{ '--c': row.color } as CSSProperties}>
              <th scope="row" className={styles.weaveName}>
                {row.label}
              </th>
              {row.cells.map((cell, ci) => {
                const r = scenes[ci]!
                const label = `${row.name} ${cell === 'off' ? 'not in' : 'in'} scene ${r.number}`
                return (
                  <td key={r.scene.id}>
                    {onToggle ? (
                      <button
                        type="button"
                        className={styles.cell}
                        data-state={cell}
                        aria-pressed={cell !== 'off'}
                        aria-label={label}
                        title={`${label}: ${sceneTitle(r)}`}
                        onClick={() => onToggle(ri, ci)}
                      />
                    ) : (
                      <span
                        className={styles.cell}
                        data-state={cell}
                        role="img"
                        aria-label={label}
                        title={`${label}: ${sceneTitle(r)}`}
                      />
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Characters                                                          */
/* ------------------------------------------------------------------ */

export function CharactersView({ doc, plan, edit, selectedId, onSelect }: Props) {
  const scenes = useMemo(() => scenesInOrder(plan.outline), [plan.outline])
  const rows: WeaveRow[] = plan.arcs.map((arc) => {
    const who = doc.entities[arc.entityId]
    const here = new Set(presence(plan, arc.entityId).map((r) => r.scene.id))
    const marked = new Set(arc.moments.map((m) => m.sceneId))
    return {
      key: arc.id,
      name: who?.title ?? 'Someone',
      label: <span className={styles.rowName}>{who?.title || 'Someone'}</span>,
      color: 'var(--color-accent)',
      cells: scenes.map((r) =>
        marked.has(r.scene.id) ? 'mark' : here.has(r.scene.id) ? 'on' : 'off',
      ),
    }
  })

  return (
    <div className={styles.view}>
      <p className={styles.lede}>
        How your characters change. Note what drives each one, then mark the steps of their journey
        on scenes — turning points, decisions, setbacks — and whether each moves them toward who
        they become or away.
      </p>

      {rows.length > 0 && scenes.length > 0 && (
        <section className={styles.card} aria-label="Across the story">
          <h2 className={styles.cardTitle}>Across the story</h2>
          <p className={styles.hint}>
            <span className={styles.key} data-state="on" /> in the scene{' '}
            <span className={styles.key} data-state="mark" /> a step on their journey
          </p>
          <Weave
            caption="Which characters are in which scenes"
            scenes={scenes}
            rows={rows}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        </section>
      )}

      {plan.arcs.map((arc) => (
        <ArcCard
          key={arc.id}
          doc={doc}
          plan={plan}
          arc={arc}
          edit={edit}
          scenes={scenes}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}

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

const SHIFTS = [
  { value: 1, label: 'Toward who they become', icon: ArrowUpRight },
  { value: 0, label: 'Steady', icon: ArrowRight },
  { value: -1, label: 'Away from who they become', icon: ArrowDownRight },
]

function ArcCard({
  doc,
  plan,
  arc,
  edit,
  scenes,
  selectedId,
  onSelect,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  arc: PlanArc
  edit: PlanEdit
  scenes: SceneRef[]
  selectedId: ID | null
  onSelect: (id: ID) => void
}) {
  const kindsId = useId()
  const shapesId = useId()
  const who = doc.entities[arc.entityId]
  const role = who ? fieldByKey(who, 'role')?.value : undefined
  const journey = arcJourney(plan, arc)
  const inScenes = presence(plan, arc.entityId)
  const name = who?.title || 'Someone'

  const setArc = (changes: Partial<PlanArc>, label = 'Edit arc', key?: string) =>
    edit(
      label,
      (p) => ({ arcs: p.arcs.map((a) => (a.id === arc.id ? { ...a, ...changes } : a)) }),
      key,
    )
  const setMoment = (id: ID, changes: Partial<ArcMoment> | null, label: string, key?: string) =>
    edit(
      label,
      (p) => ({
        arcs: p.arcs.map((a) =>
          a.id !== arc.id
            ? a
            : {
                ...a,
                moments:
                  changes === null
                    ? a.moments.filter((m) => m.id !== id)
                    : a.moments.map((m) => (m.id === id ? { ...m, ...changes } : m)),
              },
        ),
      }),
      key,
    )

  const text = (field: 'want' | 'need' | 'flaw' | 'conflict', label: string, hint: string) => (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <MentionTextarea
        className={styles.input}
        value={arc[field] ?? ''}
        aria-label={`${name}: ${label}`}
        placeholder={hint}
        onChange={(v) => setArc({ [field]: v }, 'Edit arc', `arc-${field}:${arc.id}`)}
      />
    </label>
  )

  return (
    <section className={styles.card} aria-label={`${name}’s arc`}>
      <header className={styles.arcHead}>
        <span className={styles.portrait} aria-hidden="true">
          {who && <StoredImage id={who.imageIds[0]} alt="" fallback={<>{initials(who.title)}</>} />}
        </span>
        <div className={styles.arcWho}>
          {who ? (
            <EntryLink doc={doc} entity={who} className={styles.arcName} />
          ) : (
            <span>Missing entry</span>
          )}
          <span className={styles.hint}>
            {typeof role === 'string' && role.trim() ? `${role} · ` : ''}
            in {plural(inScenes.length, 'scene')} of {scenes.length}
          </span>
        </div>
        <label className={styles.shape}>
          <span className={styles.fieldLabel}>Shape</span>
          <input
            className={styles.shapeInput}
            value={arc.shape ?? ''}
            aria-label={`${name}: shape of the arc`}
            placeholder="Positive, negative, flat…"
            title={arc.shape}
            list={shapesId}
            onChange={(e) => setArc({ shape: e.target.value }, 'Edit arc', `arc-shape:${arc.id}`)}
          />
          <datalist id={shapesId}>
            {ARC_SHAPES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label={`Stop following ${name}’s arc`}
          onClick={() =>
            edit('Remove arc', (p) => ({ arcs: p.arcs.filter((a) => a.id !== arc.id) }))
          }
        >
          <Trash2 size={14} />
        </Button>
      </header>

      <div className={styles.drives}>
        {text('want', 'Wants', 'The goal they chase')}
        {text('need', 'Needs', 'What they really need — maybe without knowing')}
        {text('flaw', 'Flaw or fear', 'The wound, lie or fear in the way')}
        {text('conflict', 'Inner conflict', 'The fight inside them')}
      </div>

      <div className={styles.ends}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Starts as</span>
          <MentionTextarea
            className={styles.input}
            value={arc.start}
            aria-label={`${name} at the start`}
            placeholder="Who are they at the start?"
            onChange={(start) => setArc({ start }, 'Edit arc', `arc-start:${arc.id}`)}
          />
        </label>
        <ArrowRight size={16} className={styles.endsArrow} aria-hidden="true" />
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Ends as</span>
          <MentionTextarea
            className={styles.input}
            value={arc.end}
            aria-label={`${name} at the end`}
            placeholder="Who have they become?"
            onChange={(end) => setArc({ end }, 'Edit arc', `arc-end:${arc.id}`)}
          />
        </label>
      </div>

      <Journey
        total={scenes.length}
        journey={journey}
        present={inScenes.map((r) => r.number)}
        name={name}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      <div className={styles.steps}>
        <h3 className={styles.fieldLabel}>Their journey</h3>
        {journey.length === 0 && (
          <p className={styles.hint}>No steps yet — add the first one below.</p>
        )}
        <ol className={styles.stepList}>
          {journey.map(({ moment, scene }) => (
            <li key={moment.id} className={styles.step}>
              <button
                type="button"
                className={styles.stepScene}
                data-selected={selectedId === scene.scene.id || undefined}
                onClick={() => onSelect(scene.scene.id)}
                title={sceneTitle(scene)}
              >
                Scene {scene.number} · {sceneTitle(scene)}
              </button>
              <input
                className={styles.kind}
                value={moment.kind ?? ''}
                aria-label="What kind of step"
                placeholder="Turning point"
                title={moment.kind}
                list={kindsId}
                onChange={(e) =>
                  setMoment(moment.id, { kind: e.target.value }, 'Edit step', `kind:${moment.id}`)
                }
              />
              <MentionTextarea
                className={styles.stepText}
                value={moment.text}
                aria-label={`What happens to ${name} here`}
                placeholder="What happens to them here?"
                singleLine
                onChange={(t) =>
                  setMoment(moment.id, { text: t }, 'Edit step', `moment:${moment.id}`)
                }
              />
              <span className={styles.shift} role="radiogroup" aria-label="Which way it moves them">
                {SHIFTS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={(moment.shift ?? 1) === value}
                    aria-label={label}
                    title={label}
                    data-dir={value}
                    onClick={() => setMoment(moment.id, { shift: value }, 'Edit step')}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </span>
              <button
                type="button"
                className={styles.remove}
                aria-label="Remove this step"
                onClick={() => setMoment(moment.id, null, 'Remove step')}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ol>
        <datalist id={kindsId}>
          {MOMENT_KINDS.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        {scenes.length > 0 ? (
          <label className={styles.addStep}>
            <Plus size={14} aria-hidden="true" />
            <select
              value=""
              aria-label={`Add a step to ${name}’s journey`}
              onChange={(e) => {
                const sceneId = e.target.value
                if (!sceneId) return
                setArc(
                  {
                    moments: [
                      ...arc.moments,
                      { id: newId(), sceneId, text: '', kind: 'Turning point' },
                    ],
                  },
                  'Add step',
                )
              }}
            >
              <option value="">Add a step in scene…</option>
              {scenes.map((r) => (
                <option key={r.scene.id} value={r.scene.id}>
                  {r.number}. {sceneTitle(r)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className={styles.hint}>Add scenes in the Outline to tie steps to them.</p>
        )}
      </div>
    </section>
  )
}

/** The journey drawn along the story: a line through each step, and where they appear. */
function Journey({
  total,
  journey,
  present,
  name,
  selectedId,
  onSelect,
}: {
  total: number
  journey: ReturnType<typeof arcJourney>
  present: number[]
  name: string
  selectedId: ID | null
  onSelect: (id: ID) => void
}) {
  if (total === 0) return null
  const levels = [0, ...journey.map((j) => j.level)]
  const lo = Math.min(...levels)
  const hi = Math.max(...levels)
  const span = Math.max(1, hi - lo)
  const x = (n: number) => ((n - 0.5) / total) * 100
  const y = (level: number) => 88 - ((level - lo) / span) * 76
  const pts = [{ x: 0, y: y(0) }, ...journey.map((j) => ({ x: x(j.scene.number), y: y(j.level) }))]
  const last = pts[pts.length - 1]!
  return (
    <div className={styles.journey} aria-label={`${name}’s journey along the story`} role="group">
      <div className={styles.chart}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line
            x1="0"
            y1={y(0)}
            x2="100"
            y2={y(0)}
            className={styles.zero}
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            className={styles.path}
            vectorEffect="non-scaling-stroke"
          />
          {last.x < 99 && (
            <line
              x1={last.x}
              y1={last.y}
              x2="100"
              y2={last.y}
              className={styles.pathAhead}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {journey.map((j) => (
          <button
            key={j.moment.id}
            type="button"
            className={styles.point}
            data-selected={selectedId === j.scene.scene.id || undefined}
            data-dir={j.moment.shift ?? 1}
            style={{ left: `${x(j.scene.number)}%`, top: `${y(j.level)}%` }}
            title={`Scene ${j.scene.number}: ${j.moment.kind || 'Step'}${j.moment.text ? ` — ${plainText(j.moment.text)}` : ''}`}
            aria-label={`Scene ${j.scene.number}: ${j.moment.kind || 'step'}`}
            onClick={() => onSelect(j.scene.scene.id)}
          />
        ))}
      </div>
      <div
        className={styles.presence}
        aria-label={`${name} appears in ${plural(present.length, 'scene')}`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} data-on={present.includes(i + 1) || undefined} />
        ))}
      </div>
      <div className={styles.axisLabels} aria-hidden="true">
        <span>Scene 1</span>
        <span>Scene {total}</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Subplots                                                            */
/* ------------------------------------------------------------------ */

export function SubplotsView({ doc, plan, edit, selectedId, onSelect }: Props) {
  const [name, setName] = useState('')
  const weave = useMemo(() => threadWeave(plan), [plan])
  const crossings = useMemo(() => threadCrossings(plan), [plan])
  const total = weave.scenes.length

  function add() {
    const n = name.trim()
    if (!n) return
    edit('New subplot', (p) => ({ threads: addThread(p, n, newId).threads }))
    setName('')
  }

  const rows: WeaveRow[] = weave.rows.map(({ thread, cells }) => ({
    key: thread.id,
    name: thread.name || 'Untitled subplot',
    label: (
      <span className={styles.rowName}>
        <span className={styles.swatch} aria-hidden="true" />
        {thread.name || 'Untitled subplot'}
      </span>
    ),
    color: `var(--color-cat-${thread.color})`,
    cells: cells.map((on) => (on ? 'on' : 'off')),
  }))

  return (
    <div className={styles.view}>
      <p className={styles.lede}>
        The storylines woven through your story. Each row is a subplot, each column a scene — click
        a square to put the scene in that subplot or take it out.
      </p>

      {rows.length > 0 && total > 0 && (
        <section className={styles.card} aria-label="The weave">
          <h2 className={styles.cardTitle}>The weave</h2>
          <Weave
            caption="Which subplots run through which scenes"
            scenes={weave.scenes}
            rows={rows}
            selectedId={selectedId}
            onSelect={onSelect}
            onToggle={(ri, ci) => {
              const thread = weave.rows[ri]!.thread
              const scene = weave.scenes[ci]!.scene
              edit(
                weave.rows[ri]!.cells[ci] ? 'Take scene out of subplot' : 'Put scene in subplot',
                (p) => ({
                  outline: toggleThreadScene(p.outline, scene.id, thread.id),
                }),
              )
            }}
          />
          {crossings.length > 0 && (
            <div className={styles.crossings}>
              <h3 className={styles.fieldLabel}>Where they cross</h3>
              <ul>
                {crossings.map((c) => (
                  <li key={`${c.a.id}:${c.b.id}`}>
                    <span className={styles.pair}>
                      {c.a.name || 'Untitled'} × {c.b.name || 'Untitled'}
                    </span>
                    <span className={styles.sceneChips}>
                      {c.scenes.map((r) => (
                        <button
                          key={r.scene.id}
                          type="button"
                          className={styles.sceneChip}
                          title={sceneTitle(r)}
                          onClick={() => onSelect(r.scene.id)}
                        >
                          Scene {r.number}
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {plan.threads.map((t) => {
        const scenes = scenesInThread(plan, t.id)
        const done = scenes.filter((r) => r.scene.status === 'done').length
        const drafted = scenes.filter((r) => r.scene.status === 'drafted').length
        const pct = scenes.length ? Math.round(((done + drafted / 2) / scenes.length) * 100) : 0
        const cast = threadCast(plan, t.id)
          .map((c) => ({ ...c, entity: doc.entities[c.id] }))
          .filter((c) => c.entity && !c.entity.deletedAt)
          .slice(0, 10)
        const crosses = crossings.filter((c) => c.a.id === t.id || c.b.id === t.id)
        return (
          <section
            key={t.id}
            className={styles.card}
            style={{ '--c': `var(--color-cat-${t.color})` } as CSSProperties}
            aria-label={`Subplot: ${t.name || 'Untitled'}`}
          >
            <header className={styles.threadHead}>
              <span className={styles.swatch} aria-hidden="true" />
              <AutoTextarea
                singleLine
                className={styles.threadName}
                value={t.name}
                aria-label="Subplot name"
                onChange={(n) =>
                  edit(
                    'Rename subplot',
                    (p) => ({
                      threads: p.threads.map((x) => (x.id === t.id ? { ...x, name: n } : x)),
                    }),
                    `thread:${t.id}`,
                  )
                }
              />
              <span className={styles.hint}>
                {plural(scenes.length, 'scene')} of {total} · {pct}%
              </span>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label={`Remove subplot ${t.name}`}
                onClick={() => edit('Remove subplot', (p) => removeThread(p, t.id))}
              >
                <Trash2 size={14} />
              </Button>
            </header>
            <LineInput
              className={styles.desc}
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
            <div
              className={styles.bar}
              role="progressbar"
              aria-label={`${t.name} progress`}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${pct}%` }} />
            </div>

            <div className={styles.threadCols}>
              <div>
                <h3 className={styles.fieldLabel}>Its scenes</h3>
                {scenes.length === 0 ? (
                  <p className={styles.hint}>
                    None yet — click its row in the weave, or tag scenes in their details.
                  </p>
                ) : (
                  <ol className={styles.sceneList}>
                    {scenes.map((r) => (
                      <li key={r.scene.id}>
                        <button
                          type="button"
                          data-selected={selectedId === r.scene.id || undefined}
                          onClick={() => onSelect(r.scene.id)}
                        >
                          <span className={styles.num}>{r.number}</span>
                          <span className={styles.sceneName}>{sceneTitle(r)}</span>
                          <span className={styles.status} data-status={r.scene.status ?? 'idea'}>
                            {r.scene.status ?? 'idea'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div>
                <h3 className={styles.fieldLabel}>Who it involves</h3>
                {cast.length === 0 ? (
                  <p className={styles.hint}>Shows here once its scenes have people and places.</p>
                ) : (
                  <ul className={styles.castList}>
                    {cast.map((c) => (
                      <li key={c.id}>
                        <EntryLink doc={doc} entity={c.entity!} />
                        <span className={styles.hint}>{plural(c.scenes, 'scene')}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {crosses.length > 0 && (
                  <>
                    <h3 className={styles.fieldLabel}>Crosses</h3>
                    <ul className={styles.castList}>
                      {crosses.map((c) => {
                        const other = c.a.id === t.id ? c.b : c.a
                        return (
                          <li key={other.id}>
                            <span>{other.name || 'Untitled'}</span>
                            <span className={styles.hint}>
                              in {c.scenes.map((r) => r.number).join(', ')}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
              </div>
            </div>
          </section>
        )
      })}

      <div className={styles.addRow}>
        <input
          className={styles.newInput}
          value={name}
          placeholder="New subplot, e.g. The romance"
          aria-label="New subplot"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button variant="secondary" onClick={add} disabled={!name.trim()}>
          <Plus size={14} aria-hidden="true" /> Add subplot
        </Button>
      </div>
    </div>
  )
}
