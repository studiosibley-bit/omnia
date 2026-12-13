/**
 * The manuscript organizer (D69): beside a story's writing, the story's own
 * outline — acts, parts, chapters and scenes — with each scene's words and
 * progress. It is the same structure as the Story Planner's outline, not a
 * copy: dragging a scene here reorders the story everywhere.
 *
 * Click a scene (or any part) to write it; drag to reorder (onto a part to
 * put it inside); duplicate; add a scene to a part; jump back to the plan.
 */
import { BookPlus, ChevronRight, Copy, Ellipsis, ListTree, Plus } from 'lucide-react'
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import {
  duplicateScene,
  ensureSceneDocument,
  placeInOutline,
  sceneDocuments,
  startWriting,
  storyWritingKind,
} from '../../core/manuscript'
import { readText } from '../../core/mentions'
import type { ID, PlanNode, StoryPlan } from '../../core/model/types'
import {
  appendScene,
  isLeafKind,
  moveNodeTo,
  scenesInOrder,
  scenesWithin,
  unitLabel,
  unitsOf,
  updatePlan,
} from '../../core/plans'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import styles from './Writing.module.css'

const DRAG = 'text/x-story-node'

export function StoryOrganizer({
  doc,
  plan,
  storyId,
  currentNodeId,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  storyId: ID
  /** The scene (or part) being written. */
  currentNodeId: ID | null
}) {
  const { perform, undo } = useActions()
  const navigate = useNavigate()
  const docs = sceneDocuments(doc)
  const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
  const story = doc.projects[storyId]
  const [closed, setClosed] = useState<Set<ID>>(() => new Set())

  function open(nodeId: ID) {
    const r = perform('Write', (ctx, d) => ensureSceneDocument(d!, storyId, nodeId, ctx))
    if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
  }

  function move(id: ID, target: PlanNode) {
    if (id === target.id) return
    // Onto a part that can hold it (a scene onto a chapter, a chapter onto an act): inside,
    // at the end. Otherwise just before what it was dropped on.
    const kind = findKind(plan, id) ?? 'scene'
    const rank = (k: string) => {
      const i = unitsOf(plan).findIndex((u) => u.key === k)
      return i < 0 ? 99 : i
    }
    const into =
      !isLeafKind(target.kind) && (isLeafKind(kind) || rank(kind) > rank(target.kind ?? 'act'))
    perform('Reorder story', (ctx, d) => {
      const p = d!.plans[plan.id]!
      let outline = p.outline
      if (into) outline = moveNodeTo(outline, id, target.id, target.children.length)
      else {
        const at = placeInOutline(outline.nodes, target.id)
        if (!at) return []
        const from = placeInOutline(outline.nodes, id)
        // Moving down within the same parent: the target shifts up by one once we're out.
        const index =
          from && from.parentId === at.parentId && from.index < at.index ? at.index - 1 : at.index
        outline = moveNodeTo(outline, id, at.parentId, index)
      }
      return updatePlan(d!, plan.id, { outline }, ctx)
    })
  }

  function addScene(parentId: ID | null) {
    const id = newId()
    perform('Add scene', (ctx, d) =>
      updatePlan(
        d!,
        plan.id,
        {
          outline: appendScene(d!.plans[plan.id]!.outline, parentId, {
            id,
            text: 'New scene',
            children: [],
            status: 'idea',
          }),
        },
        ctx,
      ),
    )
    open(id)
  }

  // Scene rows only redraw when their own scene changes (review P1-8, D109): with
  // 300 scenes, redrawing every row on each save made typing stutter. So rows get
  // these stable actions, which always call the latest versions below.
  const latest = useRef({ open, move, duplicate, openPlan })
  useLayoutEffect(() => {
    latest.current = { open, move, duplicate, openPlan }
  })
  const actions: RowActions = useMemo(
    () => ({
      open: (id) => latest.current.open(id),
      move: (id, target) => latest.current.move(id, target),
      duplicate: (id, title) => latest.current.duplicate(id, title),
      openPlan: (id) => latest.current.openPlan(id),
    }),
    [],
  )

  function duplicate(id: ID, title: string) {
    perform('Duplicate scene', (ctx, d) => duplicateScene(d!, storyId, id, ctx))
    toast(`Duplicated “${title}”`, { action: { label: 'Undo', run: () => undo() } })
  }

  function openPlan(id: ID) {
    navigate(`/space/${doc.space.id}/story/${storyId}?view=outline&scene=${id}`)
  }

  const dragProps = (n: PlanNode) => dragHandlers(n, move)
  const rows = (nodes: PlanNode[], depth: number): ReactNode[] =>
    nodes
      .filter((n) => n.kind !== 'note')
      .flatMap((n) => {
        const scene = isLeafKind(n.kind)
        const title = readText(n.text) || (scene ? 'Untitled scene' : 'Untitled')
        const written = docs.get(n.id)
        if (scene)
          return [
            <SceneRow
              key={n.id}
              node={n}
              depth={depth}
              title={title}
              number={numbers.get(n.id)}
              words={written?.words ?? 0}
              current={n.id === currentNodeId}
              actions={actions}
            />,
          ]
        // A part: act, chapter, beat… Its words are its scenes' words.
        const words = scenesWithin(n).reduce((sum, sc) => sum + (docs.get(sc.id)?.words ?? 0), 0)
        const isClosed = closed.has(n.id)
        return [
          <li
            key={n.id}
            className={styles.orgPart}
            data-current={n.id === currentNodeId || undefined}
            {...dragProps(n)}
          >
            <button
              type="button"
              className={styles.orgToggle}
              style={{ marginLeft: `${depth * 0.6}rem` }}
              aria-expanded={!isClosed}
              aria-label={isClosed ? `Show ${title}` : `Hide ${title}`}
              onClick={() =>
                setClosed((s) => {
                  const next = new Set(s)
                  if (next.has(n.id)) next.delete(n.id)
                  else next.add(n.id)
                  return next
                })
              }
            >
              <ChevronRight size={13} className={styles.orgChevron} />
            </button>
            <button
              type="button"
              className={styles.orgPartTitle}
              onClick={() => open(n.id)}
              title={`Write the ${unitLabel(plan, n.kind ?? 'act').toLowerCase()} itself (an opening, an epigraph…)`}
            >
              <span className={styles.orgKind}>
                {unitsOf(plan).find((u) => u.key === (n.kind ?? 'act'))?.short ||
                  unitLabel(plan, n.kind ?? 'act')}
              </span>
              <span className={styles.navTitle}>{title}</span>
              <span className={styles.navWords}>{words ? words.toLocaleString() : ''}</span>
            </button>
            <button
              type="button"
              className={styles.orgMenu}
              aria-label={`Add a scene to ${title}`}
              title="Add a scene here"
              onClick={() => addScene(n.id)}
            >
              <Plus size={13} />
            </button>
          </li>,
          ...(isClosed ? [] : rows(n.children, depth + 1)),
        ]
      })

  const total = scenesInOrder(plan.outline).reduce(
    (n, r) => n + (docs.get(r.scene.id)?.words ?? 0),
    0,
  )
  return (
    <nav className={`${styles.nav} ${styles.organizer}`} aria-label="Manuscript">
      <div className={styles.navHead}>
        <span title={story?.title}>{story?.title || 'Untitled story'}</span>
        {storyWritingKind(story?.kind) === 'novel' && (
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="Add a chapter at the end"
            title="Add a chapter at the end (with its first scene)"
            onClick={() => {
              const r = perform('Add chapter', (ctx, d) => startWriting(d!, storyId, ctx))
              if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
            }}
          >
            <BookPlus size={14} />
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          aria-label="Add a scene at the end"
          title="Add a scene at the end"
          onClick={() => addScene(null)}
        >
          <Plus size={14} />
        </Button>
      </div>
      <p className={styles.orgTotal}>
        {total.toLocaleString()} words · drag scenes to reorder the story
      </p>
      <ul className={styles.navList}>{rows(plan.outline.nodes, 0)}</ul>
    </nav>
  )
}

function findKind(plan: StoryPlan, id: ID) {
  const walk = (nodes: PlanNode[]): PlanNode | undefined => {
    for (const n of nodes) {
      if (n.id === id) return n
      const inside = walk(n.children)
      if (inside) return inside
    }
    return undefined
  }
  return walk(plan.outline.nodes)?.kind
}

interface RowActions {
  open: (id: ID) => void
  move: (id: ID, target: PlanNode) => void
  duplicate: (id: ID, title: string) => void
  openPlan: (id: ID) => void
}

/** Drag a row onto another to move it there. */
function dragHandlers(n: PlanNode, move: (id: ID, target: PlanNode) => void) {
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAG, n.id)
      e.dataTransfer.effectAllowed = 'move'
    },
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG)) return
      e.preventDefault()
      e.currentTarget.setAttribute('data-drop', '')
    },
    onDragLeave: (e: DragEvent) => e.currentTarget.removeAttribute('data-drop'),
    onDrop: (e: DragEvent) => {
      e.currentTarget.removeAttribute('data-drop')
      const id = e.dataTransfer.getData(DRAG)
      if (id) {
        e.preventDefault()
        move(id, n)
      }
    },
  }
}

const SceneRow = memo(function SceneRow({
  node: n,
  depth,
  title,
  number,
  words,
  current,
  actions,
}: {
  node: PlanNode
  depth: number
  title: string
  number: number | undefined
  words: number
  current: boolean
  actions: RowActions
}) {
  const status = n.status ?? 'idea'
  // The scene you're at (or have scrolled to, D128): keep it in view in the list.
  const row = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (current) row.current?.scrollIntoView({ block: 'nearest' })
  }, [current])
  return (
    <li ref={row} className={styles.orgRow} data-current={current || undefined}>
      <button
        type="button"
        className={styles.orgScene}
        aria-current={current ? 'location' : undefined}
        style={{ paddingLeft: `${0.4 + depth * 0.6}rem` }}
        title={`${title} — ${words ? `${words.toLocaleString()} words` : 'not written yet'} · ${status}`}
        onClick={() => actions.open(n.id)}
        {...dragHandlers(n, actions.move)}
      >
        <span className={styles.orgDot} data-status={status} aria-label={status} />
        <span className={styles.orgNum}>{number}</span>
        <span className={styles.navTitle}>{title}</span>
        <span className={styles.navWords}>{words ? words.toLocaleString() : ''}</span>
      </button>
      <Menu
        align="end"
        trigger={
          <button type="button" className={styles.orgMenu} aria-label={`More for ${title}`}>
            <Ellipsis size={14} />
          </button>
        }
        items={[
          { label: 'Duplicate scene', icon: Copy, onSelect: () => actions.duplicate(n.id, title) },
          { label: 'Open its plan', icon: ListTree, onSelect: () => actions.openPlan(n.id) },
        ]}
      />
    </li>
  )
})
