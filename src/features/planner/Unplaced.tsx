/**
 * Not placed yet (D66): things you know need to happen in the story, but not
 * where or how yet. Jot one down, add a note, and place it in the outline when
 * you know — it becomes a scene and keeps everything noted on it.
 *
 * Shown beside the Outline and the plot board (`variant="side"`), and as a
 * compact list in the Overview's outline panel (`variant="compact"`).
 */
import { ArrowDown, ArrowUp, CornerDownRight, Hourglass, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { newId } from '../../core/ids'
import { plainText, readText } from '../../core/mentions'
import type { ID, StoryPlan } from '../../core/model/types'
import {
  addUnplaced,
  isLeafKind,
  moveUnplaced,
  placeUnplaced,
  removeUnplaced,
  setPlanNodeFields,
  unitLabel,
  unplacedOf,
} from '../../core/plans'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import type { PlanEdit } from './usePlanEdit'
import styles from './Unplaced.module.css'

/** Where a waiting item can go: into any act, chapter or other part, or at the end. */
function placesIn(plan: StoryPlan) {
  const out: Array<{ id: ID | null; label: string }> = []
  const walk = (nodes: StoryPlan['outline']['nodes'], depth: number) =>
    nodes.forEach((n) => {
      if (isLeafKind(n.kind)) return
      out.push({
        id: n.id,
        label: `${'  '.repeat(depth)}${unitLabel(plan, n.kind ?? 'act')}: ${plainText(n.text) || 'Untitled'}`,
      })
      walk(n.children, depth + 1)
    })
  walk(plan.outline.nodes, 0)
  out.push({ id: null, label: 'At the end of the story' })
  return out
}

export function Unplaced({
  plan,
  edit,
  variant,
  onPlaced,
}: {
  plan: StoryPlan
  edit: PlanEdit
  variant: 'side' | 'compact'
  /** After an item becomes a scene (e.g. to select it). */
  onPlaced?: (sceneId: ID) => void
}) {
  const { undo } = useActions()
  const [draft, setDraft] = useState('')
  const items = unplacedOf(plan)
  const places = placesIn(plan)
  const compact = variant === 'compact'

  function add() {
    const text = draft.trim()
    if (!text) return
    edit('Note for later', (p) => addUnplaced(p, text, newId()))
    setDraft('')
  }

  function place(id: ID, parentId: ID | null, name: string, where: string) {
    edit('Place it in the story', (p) => placeUnplaced(p, id, parentId))
    toast(
      `“${name}” is now a scene ${where === 'At the end of the story' ? 'at the end of the story' : `in ${where.trim()}`}`,
      {
        action: { label: 'Undo', run: () => undo() },
      },
    )
    onPlaced?.(id)
  }

  return (
    <section className={styles.root} data-variant={variant} aria-label="Not placed yet">
      {!compact && (
        <header className={styles.head}>
          <Hourglass size={15} className={styles.headIcon} aria-hidden="true" />
          <h2 className={styles.title}>Not placed yet</h2>
          {items.length > 0 && <span className={styles.count}>{items.length}</span>}
        </header>
      )}
      {!compact && (
        <p className={styles.lede}>
          Things that need to happen, before you know where. Place one in the outline when it finds
          its spot.
        </p>
      )}

      <form
        className={styles.add}
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input
          className={styles.addInput}
          value={draft}
          placeholder={
            compact
              ? 'Something that needs to happen…'
              : 'e.g. Maren learns the truth about her father'
          }
          aria-label="Something that needs to happen"
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button
          type="submit"
          size="sm"
          variant="ghost"
          iconOnly
          aria-label="Add"
          disabled={!draft.trim()}
        >
          <Plus size={15} />
        </Button>
      </form>

      {items.length === 0 ? (
        !compact && (
          <p className={styles.empty}>
            Nothing waiting. Jot down anything you don’t want to forget.
          </p>
        )
      ) : (
        <ol className={styles.list}>
          {items.map((n, i) => {
            const name = readText(n.text) || 'Untitled'
            return (
              <li key={n.id} className={styles.item}>
                <div className={styles.itemRow}>
                  <AutoTextarea
                    singleLine
                    className={styles.itemTitle}
                    value={n.text}
                    aria-label="What needs to happen"
                    placeholder="What needs to happen"
                    onChange={(text) =>
                      edit(
                        'Edit note',
                        (p) => setPlanNodeFields(p, n.id, { text }),
                        `unplaced:${n.id}`,
                      )
                    }
                  />
                  <Menu
                    align="end"
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        className={styles.place}
                        title="Place it in the outline"
                      >
                        <CornerDownRight size={14} aria-hidden="true" /> Place
                      </Button>
                    }
                    items={places.map((pl) => ({
                      label: pl.id ? `Into ${pl.label.trim()}` : pl.label,
                      onSelect: () => place(n.id, pl.id, name, pl.label),
                    }))}
                  />
                </div>
                {!compact && (
                  <>
                    <AutoTextarea
                      className={styles.note}
                      value={n.summary ?? ''}
                      placeholder="Why it matters, who’s in it, ideas for where…"
                      aria-label={`Notes on ${name}`}
                      onChange={(summary) =>
                        edit(
                          'Edit note',
                          (p) => setPlanNodeFields(p, n.id, { summary }),
                          `unplaced-note:${n.id}`,
                        )
                      }
                    />
                    <div className={styles.tools}>
                      <button
                        type="button"
                        aria-label={`Move ${name} up`}
                        title="Move up"
                        disabled={i === 0}
                        onClick={() => edit('Reorder', (p) => moveUnplaced(p, n.id, -1))}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${name} down`}
                        title="Move down"
                        disabled={i === items.length - 1}
                        onClick={() => edit('Reorder', (p) => moveUnplaced(p, n.id, 1))}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${name}`}
                        title="Remove"
                        onClick={() => {
                          edit('Remove note', (p) => removeUnplaced(p, n.id))
                          toast(`Removed “${name}”`, {
                            action: { label: 'Undo', run: () => undo() },
                          })
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
