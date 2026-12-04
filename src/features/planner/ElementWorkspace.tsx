/**
 * One part of the story, given room (D50): a scene, or any unit — act,
 * chapter, the story's own. Its words (summary, description, purpose,
 * conflict, the story's own fields), pictures, what it connects to, and — for
 * a scene — everything in its details; for a unit, what's inside it.
 * It's the same plan underneath, so every view stays in step.
 */
import { ArrowLeft, Maximize2, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import { readText } from '../../core/mentions'
import type { Entity, ID, PlanNode, StoryPlan } from '../../core/model/types'
import {
  ELEMENT_LINK_KINDS,
  elementLinks,
  findPlanNode,
  isLeafKind,
  removeElementLink,
  sceneEntityIds,
  scenesInOrder,
  scenesWithin,
  setNodeFields,
  unitLabel,
} from '../../core/plans'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Panel } from '../../ui/Panel'
import { toast } from '../../ui/toast'
import { SongsPanel } from '../songs/Songs'
import { PictureGrid } from '../entries/Gallery'
import { Block, EntryLink } from '../entries/parts'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { SceneDetails } from './SceneDetails'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

export function ElementWorkspace({
  doc,
  plan,
  node,
  edit,
  onBack,
  onOpen,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  node: PlanNode
  edit: PlanEdit
  onBack: () => void
  /** Open another part of the plan here. */
  onOpen: (id: ID) => void
}) {
  const { undo } = useActions()
  const spaceId = useWorkspace((s) => s.doc!.space.id)
  const isScene = node.kind === 'scene'
  const kindName = unitLabel(plan, node.kind ?? 'scene')
  const set = (label: string, changes: Partial<PlanNode>, key?: string) =>
    edit(label, (p) => ({ outline: setNodeFields(p.outline, node.id, changes) }), key)

  const path = useMemo(() => pathTo(plan.outline.nodes, node.id), [plan.outline, node.id])
  const number = isScene
    ? scenesInOrder(plan.outline).find((r) => r.scene.id === node.id)?.number
    : undefined

  const fields: Array<{
    key: 'summary' | 'description' | 'purpose' | 'conflict'
    label: string
    hint: string
  }> = [
    { key: 'summary', label: 'Summary', hint: 'What happens, in a few lines.' },
    {
      key: 'description',
      label: 'Description',
      hint: 'Mood, detail, how it should feel — as much as you like.',
    },
    {
      key: 'purpose',
      label: 'Narrative purpose',
      hint: 'Why is this here? What does it change, reveal or set up?',
    },
    { key: 'conflict', label: 'Conflict', hint: 'Who wants what here, and what’s in the way?' },
  ]

  return (
    <div className={styles.workspace}>
      <nav className={styles.wsPath} aria-label="Where this is">
        <button type="button" className={styles.wsBack} onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" /> Outline
        </button>
        {path.slice(0, -1).map((p) => (
          <span key={p.id}>
            <span aria-hidden="true">›</span>
            <button type="button" onClick={() => onOpen(p.id)}>
              {readText(p.text) || unitLabel(plan, p.kind ?? 'act')}
            </button>
          </span>
        ))}
      </nav>

      <header className={styles.wsHead}>
        <span className={styles.wsKind}>
          {kindName}
          {number ? ` ${number}` : ''}
        </span>
        <MentionTextarea
          singleLine
          className={styles.wsTitle}
          value={node.text}
          aria-label={`${kindName} title`}
          placeholder={isScene ? 'What happens?' : `Untitled ${kindName.toLowerCase()}`}
          onChange={(text) =>
            set(`Rename ${kindName.toLowerCase()}`, { text }, `el-text:${node.id}`)
          }
        />
        {node.hint && <p className={styles.wsHint}>{node.hint}</p>}
      </header>

      <div className={styles.wsFrame}>
        <div className={styles.wsSheet}>
          {fields.map((f) => (
            <label key={f.key} className={styles.overviewField}>
              <span className={styles.overviewHeading}>{f.label}</span>
              <MentionTextarea
                className={styles.detailsText}
                value={node[f.key] ?? ''}
                aria-label={f.label}
                placeholder={f.hint}
                onChange={(v) =>
                  set(`Edit ${f.label.toLowerCase()}`, { [f.key]: v }, `el-${f.key}:${node.id}`)
                }
              />
            </label>
          ))}
          <OwnFields plan={plan} node={node} edit={edit} set={set} />
          <PictureGrid
            ids={node.imageIds ?? []}
            spaceId={spaceId}
            title={readText(node.text) || kindName}
            empty="Mood boards, places, faces, sketches — anything that helps you see it."
            onChange={(label, imageIds) => set(label, { imageIds })}
          />
          {!isScene && <Contents plan={plan} node={node} onOpen={onOpen} />}
        </div>

        <aside className={styles.wsSide} aria-label={`About this ${kindName.toLowerCase()}`}>
          <Connections plan={plan} node={node} edit={edit} onOpen={onOpen} undo={undo} />
          {isScene ? (
            <Panel title="Scene details">
              <SceneDetails
                doc={doc}
                plan={plan}
                scene={node}
                edit={edit}
                onClose={onBack}
                embedded
              />
            </Panel>
          ) : (
            <WhoAndWhere doc={doc} node={node} />
          )}
          <SongsPanel
            songs={node.songs ?? []}
            empty={`Songs for this ${kindName.toLowerCase()} — the mood, a character’s theme…`}
            onChange={(label, songs) => set(label, { songs })}
          />
        </aside>
      </div>
    </div>
  )
}

function pathTo(nodes: PlanNode[], id: ID): PlanNode[] {
  for (const n of nodes) {
    if (n.id === id) return [n]
    const below = pathTo(n.children, id)
    if (below.length) return [n, ...below]
  }
  return []
}

/** The story's own fields ("Mood", "Word goal"…), shown on every part. */
function OwnFields({
  plan,
  node,
  edit,
  set,
}: {
  plan: StoryPlan
  node: PlanNode
  edit: PlanEdit
  set: (label: string, changes: Partial<PlanNode>, key?: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const own = plan.fields ?? []
  return (
    <>
      {own.map((f) => (
        <label key={f.id} className={styles.overviewField}>
          <span className={styles.overviewHeading}>
            {f.label}
            <button
              type="button"
              className={styles.wsFieldRemove}
              aria-label={`Remove the field ${f.label} from every part`}
              title="Remove this field from every part"
              onClick={(e) => {
                e.preventDefault()
                edit(`Remove field ${f.label}`, (p) => ({
                  fields: (p.fields ?? []).filter((x) => x.id !== f.id),
                }))
              }}
            >
              <X size={12} />
            </button>
          </span>
          <MentionTextarea
            className={styles.detailsText}
            value={node.extra?.[f.id] ?? ''}
            aria-label={f.label}
            placeholder={`${f.label}…`}
            onChange={(v) =>
              set(
                `Edit ${f.label}`,
                { extra: { ...(node.extra ?? {}), [f.id]: v } },
                `el-f-${f.id}:${node.id}`,
              )
            }
          />
        </label>
      ))}
      <div>
        <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
          <Plus size={13} aria-hidden="true" /> Add a field
        </Button>
      </div>
      <Dialog
        open={adding}
        onOpenChange={(o) => !o && setAdding(false)}
        title="Add a field"
        description="A field this story uses on every part — scenes, chapters, acts. Mood, Stakes, Word goal… Fill it in wherever it helps."
        onSubmit={() => {
          const label = name.trim()
          if (label)
            edit(`Add field ${label}`, (p) => ({
              fields: [...(p.fields ?? []), { id: newId(), label }],
            }))
          setName('')
          setAdding(false)
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Add field
            </Button>
          </>
        }
      >
        <label className={styles.dashField}>
          <span>Name</span>
          <input
            className={styles.wsInput}
            value={name}
            autoFocus
            maxLength={40}
            placeholder="e.g. Mood"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      </Dialog>
    </>
  )
}

/** A unit's parts, in order: open any of them here. */
function Contents({
  plan,
  node,
  onOpen,
}: {
  plan: StoryPlan
  node: PlanNode
  onOpen: (id: ID) => void
}) {
  const parts = node.children.filter((c) => c.kind !== 'note')
  const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
  return (
    <Block title="Inside it" count={parts.length}>
      {parts.length === 0 ? (
        <p className={styles.muted}>
          Nothing yet — add scenes or other parts in the Outline or on the Scene board.
        </p>
      ) : (
        <ul className={styles.wsList}>
          {parts.map((c) => (
            <li key={c.id}>
              <span className={styles.wsListKind}>
                {c.kind === 'scene' ? `${numbers.get(c.id)}` : unitLabel(plan, c.kind ?? 'act')}
              </span>
              <button type="button" className={styles.dashLinkButton} onClick={() => onOpen(c.id)}>
                {readText(c.text) || 'Untitled'}
              </button>
              {c.kind === 'scene' && (
                <span className={styles.dashMeta}>
                  {c.status === 'done' ? 'done' : c.status === 'drafted' ? 'drafted' : 'idea'}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Block>
  )
}

/** For a unit: who and where its scenes involve — worked out, not typed. */
function WhoAndWhere({ doc, node }: { doc: SpaceDoc; node: PlanNode }) {
  const scenes = scenesWithin(node)
  const counts = new Map<ID, number>()
  for (const sc of scenes)
    for (const id of sceneEntityIds(sc)) counts.set(id, (counts.get(id) ?? 0) + 1)
  const entries = [...counts.entries()]
    .map(([id, n]) => ({ e: doc.entities[id], n }))
    .filter((x): x is { e: Entity; n: number } => !!x.e && !x.e.deletedAt)
    .sort((a, b) => b.n - a.n)
  const done = scenes.filter((s) => s.status === 'done').length
  return (
    <Panel title="Who & where">
      <p className={styles.dashCounts}>
        {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'}
        {scenes.length ? ` · ${done} done` : ''}
      </p>
      {entries.length === 0 ? (
        <p className={styles.muted}>Characters and places show here as its scenes involve them.</p>
      ) : (
        <ul className={styles.dashList}>
          {entries.map(({ e, n }) => (
            <li key={e.id}>
              <EntryLink doc={doc} entity={e} className={styles.dashName} />
              <span className={styles.dashMeta}>
                {n} {n === 1 ? 'scene' : 'scenes'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/** Connections to other parts of the story: "leads to", "foreshadows"… */
function Connections({
  plan,
  node,
  edit,
  onOpen,
  undo,
}: {
  plan: StoryPlan
  node: PlanNode
  edit: PlanEdit
  onOpen: (id: ID) => void
  undo: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState(ELEMENT_LINK_KINDS[0]!)
  const links = elementLinks(plan, node.id)
  const options = useMemo(() => {
    const out: Array<{ id: ID; label: string }> = []
    const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
    const walk = (nodes: PlanNode[], depth: number) =>
      nodes.forEach((n) => {
        if (n.kind === 'note') return
        if (n.id !== node.id) {
          const name =
            n.kind === 'scene' ? `Scene ${numbers.get(n.id)}` : unitLabel(plan, n.kind ?? 'act')
          out.push({
            id: n.id,
            label: `${'  '.repeat(depth)}${name}: ${readText(n.text) || 'Untitled'}`,
          })
        }
        if (!isLeafKind(n.kind)) walk(n.children, depth + 1)
      })
    walk(plan.outline.nodes, 0)
    return out
  }, [plan, node.id])

  return (
    <Panel
      title="Connections"
      action={
        <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
          <Plus size={14} aria-hidden="true" /> Add
        </Button>
      }
    >
      {links.length === 0 ? (
        <p className={styles.muted}>
          How this part connects to others — what it leads to, foreshadows or mirrors.
        </p>
      ) : (
        <ul className={styles.dashList}>
          {links.map(({ link, other, kind: k, from }) => (
            <li key={link.id} className={styles.wsLinkRow}>
              <button
                type="button"
                className={styles.dashLinkButton}
                onClick={() => onOpen(other.id)}
              >
                {readText(other.text) || 'Untitled'}
              </button>
              <span className={styles.dashMeta}>{k}</span>
              <button
                type="button"
                className={styles.wsFieldRemove}
                aria-label={`Remove connection to ${readText(other.text)}`}
                onClick={() => {
                  edit('Remove connection', (p) => ({
                    outline: removeElementLink(p.outline, from, link.id),
                  }))
                  toast('Connection removed', { action: { label: 'Undo', run: () => undo() } })
                }}
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={adding}
        onOpenChange={(o) => !o && setAdding(false)}
        title="Connect to another part"
        onSubmit={() => {
          if (target && kind.trim()) {
            edit('Connect parts', (p) => {
              const me = findPlanNode(p.outline.nodes, node.id)
              return {
                outline: setNodeFields(p.outline, node.id, {
                  links: [...(me?.links ?? []), { id: newId(), toId: target, kind: kind.trim() }],
                }),
              }
            })
          }
          setAdding(false)
          setTarget('')
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!target}>
              Connect
            </Button>
          </>
        }
      >
        <label className={styles.dashField}>
          <span>This part…</span>
          <input
            className={styles.wsInput}
            list="element-link-kinds"
            value={kind}
            aria-label="How they connect"
            onChange={(e) => setKind(e.target.value)}
          />
          <datalist id="element-link-kinds">
            {ELEMENT_LINK_KINDS.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
        </label>
        <label className={styles.dashField}>
          <span>…which part?</span>
          <select
            className={styles.wsInput}
            value={target}
            aria-label="Which part"
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Choose…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </Dialog>
    </Panel>
  )
}

/** The small "open" button beside units in the outline. */
export function OpenElementButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className={styles.openElement}
      aria-label={`Open ${label}`}
      title="Open its workspace"
      onClick={onOpen}
    >
      <Maximize2 size={12} />
    </button>
  )
}
