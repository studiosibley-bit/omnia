/**
 * The plan as an outline you type — the same editor as Notes. Each line's
 * kind shows in the margin (click it to change); scenes are numbered and show
 * who's in them at a glance. The caret on a scene opens its details.
 */
import { MapPin } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import type { ID, OutlineNode, PlanKind, PlanNode, StoryPlan } from '../../core/model/types'
import { allowedKinds, owningScene, scenesInOrder, setNodeFields, unitsOf } from '../../core/plans'
import { useActions } from '../../state/react'
import { Menu } from '../../ui/Menu'
import { initials } from '../entries/display'
import { OutlineEditor, type RowDecoration } from '../outline/OutlineEditor'
import { OpenElementButton } from './ElementWorkspace'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

export function PlanOutline({
  doc,
  plan,
  edit,
  selectedId,
  onSelect,
  onOpenElement,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID | null) => void
  /** Open a part's full workspace (units; scenes open it from their details). */
  onOpenElement?: (id: ID) => void
}) {
  const { undo, redo } = useActions()
  /** The line with the caret; its scene's details follow it, even as lines change kind. */
  const caretRow = useRef<ID | null>(null)
  useEffect(() => {
    const id = caretRow.current
    if (!id) return
    const scene = owningScene(plan.outline.nodes, id)
    if (scene && scene.id !== selectedId) onSelect(scene.id)
  }, [plan.outline, selectedId, onSelect])

  const meta = useMemo(() => {
    const parentKind = new Map<ID, PlanKind | null>()
    const walk = (nodes: PlanNode[], parent: PlanNode | null) => {
      for (const n of nodes) {
        parentKind.set(n.id, parent?.kind ?? null)
        walk(n.children, n)
      }
    }
    walk(plan.outline.nodes, null)
    const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
    const threads = new Map(plan.threads.map((t) => [t.id, t]))
    const clues = new Map<ID, number>()
    for (const c of plan.clues) {
      for (const at of [c.plantedIn, c.revealedIn]) if (at) clues.set(at, (clues.get(at) ?? 0) + 1)
    }
    const units = new Map(unitsOf(plan).map((u) => [u.key, u]))
    return { parentKind, numbers, threads, clues, units }
  }, [plan])

  const setKind = useCallback(
    (id: ID, kind: PlanKind) =>
      edit(`Make it ${(meta.units.get(kind)?.label ?? kind).toLowerCase()}`, (p) => ({
        outline: setNodeFields(p.outline, id, { kind }),
      })),
    [edit, meta],
  )

  const decorate = useCallback(
    (node: OutlineNode): RowDecoration => {
      const n = node as PlanNode
      const kind = n.kind ?? 'scene'
      const options = allowedKinds(meta.parentKind.get(n.id) ?? null, plan).filter(
        (k) => k !== 'note',
      )
      const unit = meta.units.get(kind)
      const name = unit?.label ?? kind
      const chip =
        kind === 'note' ? undefined : kind === 'scene' ? (
          <button
            type="button"
            tabIndex={-1}
            className={styles.sceneNo}
            data-status={n.status ?? 'idea'}
            data-selected={selectedId === n.id || undefined}
            aria-label={`Scene ${meta.numbers.get(n.id)} details`}
            onClick={() => {
              caretRow.current = null
              onSelect(n.id)
            }}
          >
            {meta.numbers.get(n.id)}
          </button>
        ) : (
          <Menu
            align="start"
            trigger={
              <button
                type="button"
                tabIndex={-1}
                className={styles.kindChip}
                data-kind={kind}
                aria-label={`${name} — change kind`}
                title={name}
              >
                {unit?.short ?? name.slice(0, 4)}
              </button>
            }
            items={options.map((k) => ({
              label: meta.units.get(k)?.label ?? k,
              onSelect: () => setKind(n.id, k),
            }))}
          />
        )
      return {
        // A story's own units style like chapters.
        kind: unit?.custom ? 'unit' : kind,
        marker: chip,
        label: kind === 'scene' ? `${name} ${meta.numbers.get(n.id)}` : name,
        placeholder:
          n.hint ?? (kind === 'scene' ? 'What happens?' : kind === 'note' ? 'Note' : name),
        after:
          kind === 'scene' ? (
            <SceneGlance doc={doc} scene={n} meta={meta} />
          ) : kind === 'note' ? undefined : (
            <>
              {n.hint && n.text.trim() && <span className={styles.hint}>{n.hint}</span>}
              {onOpenElement && (
                <OpenElementButton
                  label={`${name} ${n.text.trim() || ''}`.trim()}
                  onOpen={() => onOpenElement(n.id)}
                />
              )}
            </>
          ),
      }
    },
    [doc, meta, plan, selectedId, onSelect, setKind, onOpenElement],
  )

  return (
    <div className={styles.outline}>
      <OutlineEditor
        value={plan.outline}
        onChange={(next, label, key) => edit(label, () => ({ outline: next }), key)}
        newId={newId}
        label="Story plan"
        placeholder="Type your first scene…"
        onUndo={undo}
        onRedo={redo}
        decorate={decorate}
        onFocusRow={(id) => {
          caretRow.current = id
          const scene = owningScene(plan.outline.nodes, id)
          if (scene && scene.id !== selectedId) onSelect(scene.id)
        }}
      />
    </div>
  )
}

/** Who, where and which threads — at a glance, after a scene's words. */
function SceneGlance({
  doc,
  scene,
  meta,
}: {
  doc: SpaceDoc
  scene: PlanNode
  meta: { threads: Map<ID, { name: string; color: string }>; clues: Map<ID, number> }
}) {
  const pov = scene.povId ? doc.entities[scene.povId] : undefined
  const place = scene.placeId ? doc.entities[scene.placeId] : undefined
  const threads = (scene.threads ?? []).map((t) => meta.threads.get(t)).filter(Boolean)
  if (!pov && !place && threads.length === 0 && !meta.clues.get(scene.id)) return null
  return (
    <span className={styles.glance} aria-hidden="true">
      {threads.map((t) => (
        <span
          key={t!.name}
          className={styles.threadDot}
          style={{ '--thread': `var(--color-cat-${t!.color})` } as CSSProperties}
          title={t!.name}
        />
      ))}
      {pov && (
        <span className={styles.pov} title={`Point of view: ${pov.title}`}>
          {initials(pov.title)}
        </span>
      )}
      {place && (
        <span className={styles.place}>
          <MapPin size={11} />
          {place.title}
        </span>
      )}
    </span>
  )
}
