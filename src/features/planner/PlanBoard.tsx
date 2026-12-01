/**
 * The plan as a corkboard: a column per act, scene cards under their beat or
 * chapter. Drag a card to move the scene; it moves in the outline too (they're
 * the same plan). Click a card for its details.
 */
import { MapPin, Plus, StickyNote } from 'lucide-react'
import { useMemo, useState, type CSSProperties, type DragEvent } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import { plainText } from '../../core/mentions'
import type { ID, PlanNode, StoryPlan } from '../../core/model/types'
import { appendScene, isLeafKind, moveNodeTo, scenesInOrder, unitLabel } from '../../core/plans'
import { initials } from '../entries/display'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'
import { MentionLine } from '../mentions/MentionLine'

interface Card {
  scene: PlanNode
  parentId: ID | null
  index: number
}

interface Section {
  key: string
  group: PlanNode | null
  /** The units from the column down to this one (for "Act 1 › Chapter 2"). */
  path: PlanNode[]
  parentId: ID | null
  cards: Card[]
  /** Where a scene dropped at the end of this section goes. */
  endIndex: number
}

interface Column {
  key: string
  node: PlanNode | null
  title: string
  hint?: string
  sections: Section[]
}

/**
 * A column per top-level unit (act, part, sequence…); inside it, its scenes in
 * order, grouped under whichever unit holds them directly ("Chapter 2", or
 * "Act 1 › Chapter 2" when units nest deeper).
 */
function buildColumns(plan: StoryPlan): Column[] {
  const columns: Column[] = []
  const top = plan.outline.nodes
  const loose: Card[] = []
  top.forEach((n, i) => {
    if (n.kind === 'scene') loose.push({ scene: n, parentId: null, index: i })
  })
  for (const n of top) {
    if (isLeafKind(n.kind)) continue
    const sections: Section[] = []
    const walk = (unit: PlanNode, path: PlanNode[], label: PlanNode | null) => {
      let direct: Card[] = []
      let sawUnit = false
      let run = 0
      const flush = (endIndex: number) => {
        if (direct.length || (!sawUnit && endIndex === unit.children.length)) {
          sections.push({
            // Stable while scenes are added (an "add scene" box keeps its place).
            key: `${unit.id}:${run++}`,
            group: label,
            path,
            parentId: unit.id,
            cards: direct,
            endIndex,
          })
        }
        direct = []
      }
      unit.children.forEach((c, i) => {
        if (c.kind === 'scene') direct.push({ scene: c, parentId: unit.id, index: i })
        else if (!isLeafKind(c.kind)) {
          flush(i)
          sawUnit = true
          walk(c, label ? [...path, c] : [c], c)
        }
      })
      flush(unit.children.length)
    }
    walk(n, [], null)
    columns.push({
      key: n.id,
      node: n,
      title: n.text || unitLabel(plan, n.kind ?? 'act'),
      hint: n.hint,
      sections,
    })
  }
  if (loose.length || columns.length === 0) {
    columns.unshift({
      key: 'loose',
      node: null,
      title: columns.length ? 'Not in a part of the story yet' : 'Scenes',
      sections: [
        { key: 'loose', group: null, path: [], parentId: null, cards: loose, endIndex: top.length },
      ],
    })
  }
  return columns
}

export function PlanBoard({
  doc,
  plan,
  edit,
  selectedId,
  onSelect,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID | null) => void
}) {
  const columns = useMemo(() => buildColumns(plan), [plan])
  const numbers = useMemo(
    () => new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number])),
    [plan.outline],
  )
  const threads = useMemo(() => new Map(plan.threads.map((t) => [t.id, t])), [plan.threads])
  const [dragging, setDragging] = useState<Card | null>(null)
  const [drop, setDrop] = useState<{ parentId: ID | null; index: number } | null>(null)

  function finishDrop(e: DragEvent) {
    e.preventDefault()
    const from = dragging
    const to = drop
    setDragging(null)
    setDrop(null)
    if (!from || !to) return
    // Taking the card out first shifts later positions in the same list.
    const index = from.parentId === to.parentId && from.index < to.index ? to.index - 1 : to.index
    if (from.parentId === to.parentId && index === from.index) return
    edit('Move scene', (p) => ({
      outline: moveNodeTo(p.outline, from.scene.id, to.parentId, index),
    }))
  }

  const isDropAt = (parentId: ID | null, index: number) =>
    drop !== null && drop.parentId === parentId && drop.index === index

  return (
    <div className={styles.board} onDragEnd={() => (setDragging(null), setDrop(null))}>
      {columns.map((col) => (
        <section key={col.key} className={styles.column} aria-label={col.title}>
          <header className={styles.columnHead}>
            <h3>{col.title}</h3>
            {col.hint && <p>{col.hint}</p>}
          </header>
          {col.sections.map((sec) => (
            <div key={sec.key} className={styles.section}>
              {sec.group && (
                <h4 className={styles.sectionHead} title={sec.group.hint}>
                  <span>
                    {sec.path
                      .map((u) => u.text || unitLabel(plan, u.kind ?? 'chapter'))
                      .join(' › ')}
                  </span>
                  {sec.group.hint && <span className={styles.sectionHint}>{sec.group.hint}</span>}
                </h4>
              )}
              <ul className={styles.cards}>
                {sec.cards.map((c) => {
                  const s = c.scene
                  const pov = s.povId ? doc.entities[s.povId] : undefined
                  const place = s.placeId ? doc.entities[s.placeId] : undefined
                  const sceneThreads = (s.threads ?? []).map((t) => threads.get(t)).filter(Boolean)
                  const notes = s.children.length
                  return (
                    <li
                      key={s.id}
                      className={styles.cardSlot}
                      data-drop-before={isDropAt(c.parentId, c.index) || undefined}
                      onDragOver={(e) => {
                        if (!dragging) return
                        e.preventDefault()
                        const r = e.currentTarget.getBoundingClientRect()
                        const before = e.clientY < r.top + r.height / 2
                        const index = before ? c.index : c.index + 1
                        if (!isDropAt(c.parentId, index)) setDrop({ parentId: c.parentId, index })
                      }}
                      onDrop={finishDrop}
                    >
                      <button
                        type="button"
                        draggable
                        className={styles.card}
                        data-selected={selectedId === s.id || undefined}
                        data-status={s.status ?? 'idea'}
                        data-dragging={dragging?.scene.id === s.id || undefined}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', s.id)
                          e.dataTransfer.effectAllowed = 'move'
                          setDragging(c)
                        }}
                        onClick={() => onSelect(s.id)}
                      >
                        {sceneThreads.length > 0 && (
                          <span className={styles.cardThreads} aria-hidden="true">
                            {sceneThreads.map((t) => (
                              <span
                                key={t!.id}
                                style={
                                  { '--thread': `var(--color-cat-${t!.color})` } as CSSProperties
                                }
                              />
                            ))}
                          </span>
                        )}
                        <span className={styles.cardTop}>
                          <span className={styles.cardNo}>{numbers.get(s.id)}</span>
                          <span className={styles.cardTitle}>
                            {plainText(s.text).trim() || 'Untitled scene'}
                          </span>
                        </span>
                        {s.summary && (
                          <span className={styles.cardSummary}>{plainText(s.summary)}</span>
                        )}
                        {(pov || place || notes > 0) && (
                          <span className={styles.cardMeta}>
                            {pov && (
                              <span className={styles.pov} title={`Point of view: ${pov.title}`}>
                                {initials(pov.title)}
                              </span>
                            )}
                            {place && (
                              <span className={styles.place}>
                                <MapPin size={11} aria-hidden="true" />
                                {place.title}
                              </span>
                            )}
                            {notes > 0 && (
                              <span className={styles.place}>
                                <StickyNote size={11} aria-hidden="true" />
                                {notes}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
                <li
                  className={styles.dropEnd}
                  data-drop-before={isDropAt(sec.parentId, sec.endIndex) || undefined}
                  onDragOver={(e) => {
                    if (!dragging) return
                    e.preventDefault()
                    if (!isDropAt(sec.parentId, sec.endIndex)) {
                      setDrop({ parentId: sec.parentId, index: sec.endIndex })
                    }
                  }}
                  onDrop={finishDrop}
                >
                  <AddScene
                    onAdd={(title) => {
                      const id = newId()
                      edit('Add scene', (p) => ({
                        outline: appendScene(p.outline, sec.parentId, {
                          id,
                          text: title,
                          kind: 'scene',
                          children: [],
                        }),
                      }))
                      return id
                    }}
                  />
                </li>
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

/** "+ Scene": type a title, Enter adds it and stays open for the next. */
function AddScene({ onAdd }: { onAdd: (title: string) => ID }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  if (!open) {
    return (
      <button type="button" className={styles.addScene} onClick={() => setOpen(true)}>
        <Plus size={13} aria-hidden="true" /> Scene
      </button>
    )
  }
  return (
    <MentionLine
      className={styles.addInput}
      autoFocus
      value={title}
      placeholder="What happens? (Enter to add)"
      aria-label="New scene"
      onChange={setTitle}
      onEnter={() => {
        if (!title.trim()) return
        onAdd(title.trim())
        setTitle('')
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false)
          setTitle('')
        }
      }}
      onBlur={() => {
        if (title.trim()) onAdd(title.trim())
        setOpen(false)
        setTitle('')
      }}
    />
  )
}
