/**
 * The story's overview (D49 → D52): laid out as the user's mockup.
 *
 *   ┌ Story outline ┐┌ Story map ─────────────────┐┌ Scene ┐
 *   │               ││                            ││details│
 *   └───────────────┘└────────────────────────────┘│       │
 *   ┌ Timeline ───────────────────────┐┌ Arcs ────┐│       │
 *   └─────────────────────────────────┘└──────────┘└───────┘
 *   ┌ Subplots ──────────┐┌ Storyboards ───────────┐┌ Quick ┐
 *   └────────────────────┘└────────────────────────┘└───────┘
 *   then premise & synopsis, cast & places, and the story's other panels.
 *
 * Every panel opens its own full view, and all of them read and write the
 * same plan — pick a scene anywhere and the details follow.
 */
import {
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  CircleDot,
  Clapperboard,
  Film,
  GitBranch,
  LayoutGrid,
  List,
  Map as MapIcon,
  Minus,
  Network,
  Plus,
  Search,
  Square,
  UserPlus,
  Users,
  Maximize2,
  Zap,
  CalendarRange,
  FilePlus2,
  Hourglass,
} from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { typesForNew, type SpaceDoc } from '../../core/doc'
import { fieldByKey } from '../../core/fields'
import { newId } from '../../core/ids'
import { readText } from '../../core/mentions'
import type { Entity, ID, PlanNode, SceneStatus, StoryPlan } from '../../core/model/types'
import { createEntity, updateProject } from '../../core/ops'
import {
  appendScene,
  arcJourney,
  clueStatus,
  findPlanNode,
  isLeafKind,
  owningScene,
  partColor,
  scenesInOrder,
  scenesInThread,
  scenesWithin,
  setNodeFields,
  storyStats,
  unitLabel,
  unplacedOf,
} from '../../core/plans'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { ImageSlot, StoredImage, TintedCover } from '../../ui/ImageSlot'
import { Panel } from '../../ui/Panel'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { initials } from '../entries/display'
import { EntryLink } from '../entries/parts'
import { NewMapDialog } from '../maps/NewMapDialog'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { EncouragementCard } from '../encourage/Encouragement'
import { SongRows, SongsPanel } from '../songs/Songs'
import songStyles from '../songs/Songs.module.css'
import { HubSceneDetails } from './HubSceneDetails'
import { TimelineStrip } from './HubTimeline'
import { ORDER_OPTIONS, type TimelineOrder } from './PlanTimeline'
import { StoryMap } from './StoryMap'
import { Unplaced } from './Unplaced'
import { StructureMenu } from './StructureMenu'
import type { PlanEdit } from './usePlanEdit'
import hub from './Hub.module.css'
import styles from './Planner.module.css'

const PEOPLE = new Set(['character', 'person'])
const PLACES = new Set(['location'])

export function StoryDashboard({
  doc,
  plan,
  storyId,
  storyTitle,
  edit,
  onView,
  after,
  selectedId,
  onSelect,
  onOpenElement,
  order,
  onOrder,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  storyId: ID
  storyTitle: string
  edit: PlanEdit
  /** Jump to another view of the plan ("map", "threads"…). */
  onView: (view: string) => void
  /** The story's other panels (what belongs to it, the shared world). */
  after: ReactNode
  selectedId: ID | null
  onSelect: (id: ID | null) => void
  onOpenElement: (id: ID) => void
  order: TimelineOrder
  onOrder: (order: TimelineOrder) => void
}) {
  const refs = scenesInOrder(plan.outline)
  // Like the mockup, the details always show a scene: the picked one, else the first.
  const picked = selectedId ? owningScene(plan.outline.nodes, selectedId) : undefined
  const scene = picked ?? refs[0]?.scene
  const [outlineMode, setOutlineMode] = useState<'list' | 'grid'>('list')
  const [zoom, setZoom] = useState(1)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')

  const viewAll = (view: string, label: string) => (
    <button type="button" className={hub.viewAll} onClick={() => onView(view)}>
      View all <ChevronRight size={14} aria-hidden="true" />
      <span className={hub.srOnly}> {label}</span>
    </button>
  )

  return (
    <div className={hub.page}>
      <EncouragementCard />
      <div className={hub.hub}>
        <HubPanel
          area="outline"
          icon={<BookOpen size={16} />}
          title="Story Outline"
          actions={
            <OutlineActions
              plan={plan}
              storyTitle={storyTitle}
              mode={outlineMode}
              onMode={setOutlineMode}
            />
          }
        >
          <HubOutline
            mode={outlineMode}
            plan={plan}
            edit={edit}
            selectedId={scene?.id ?? null}
            onSelect={onSelect}
            onOpenElement={onOpenElement}
          />
        </HubPanel>

        <HubPanel area="map" icon={<Network size={16} />} title="Story Map">
          <StoryMap
            plan={plan}
            title={storyTitle}
            selectedId={scene?.id ?? null}
            onSelect={onSelect}
            onOpenElement={onOpenElement}
            onExpand={() => onView('map')}
          />
        </HubPanel>

        <HubPanel area="details" icon={<Clapperboard size={16} />} title="Scene Details" scroll>
          <HubSceneDetails
            doc={doc}
            plan={plan}
            scene={scene}
            edit={edit}
            onOpen={onOpenElement}
            onCleared={() => onSelect(null)}
          />
        </HubPanel>

        <HubPanel
          area="timeline"
          icon={<CalendarRange size={16} />}
          title="Timeline"
          actions={
            <>
              <div className={hub.seg} role="radiogroup" aria-label="Timeline order">
                {ORDER_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={order === o.value}
                    onClick={() => onOrder(o.value)}
                  >
                    {o.value === 'told' ? 'Narrative' : 'Chronological'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={hub.tool}
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className={hub.tool}
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
              >
                <Plus size={14} />
              </button>
              {searching ? (
                <input
                  className={hub.search}
                  autoFocus
                  value={query}
                  placeholder="Find a scene…"
                  aria-label="Find a scene on the timeline"
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setQuery('')
                      setSearching(false)
                    }
                  }}
                  onBlur={() => !query && setSearching(false)}
                />
              ) : (
                <button
                  type="button"
                  className={hub.tool}
                  aria-label="Find a scene on the timeline"
                  onClick={() => setSearching(true)}
                >
                  <Search size={14} />
                </button>
              )}
              <ExpandButton label="timeline" onClick={() => onView('timeline')} />
            </>
          }
        >
          <TimelineStrip
            plan={plan}
            order={order}
            selectedId={scene?.id ?? null}
            onSelect={onSelect}
            zoom={zoom}
            query={query}
          />
        </HubPanel>

        <HubPanel
          area="arcs"
          icon={<Users size={16} />}
          title="Character Arcs"
          actions={viewAll('arcs', 'character arcs')}
        >
          <HubArcs doc={doc} plan={plan} onSelect={onSelect} />
        </HubPanel>

        <HubPanel
          area="subplots"
          icon={<GitBranch size={16} />}
          title="Subplots"
          actions={viewAll('threads', 'subplots')}
        >
          <HubSubplots plan={plan} onView={onView} />
        </HubPanel>

        <HubPanel
          area="boards"
          icon={<Film size={16} />}
          title="Storyboards"
          actions={viewAll('storyboard', 'storyboards')}
        >
          <HubStoryboards doc={doc} plan={plan} scene={scene} edit={edit} onSelect={onSelect} />
        </HubPanel>

        <HubPanel area="quick" icon={<Zap size={16} />} title="Quick Actions">
          <QuickActions
            doc={doc}
            plan={plan}
            scene={scene}
            edit={edit}
            onSelect={onSelect}
            onView={onView}
          />
        </HubPanel>
      </div>

      <StoryWords plan={plan} edit={edit} />
      {/* One grid for everything below the hub, so its columns line up and each row ends
          level (D60): Cast · Places · Playlist, then this story's own entries (two wide) ·
          the shared world. */}
      <div className={hub.lower}>
        <CastAndPlaces doc={doc} plan={plan} />
        <StoryPlaylist doc={doc} plan={plan} storyId={storyId} />
        {after}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Frame                                                               */
/* ------------------------------------------------------------------ */

function HubPanel({
  area,
  icon,
  title,
  actions,
  scroll,
  children,
}: {
  area: string
  icon: ReactNode
  title: string
  actions?: ReactNode
  /** The body scrolls inside the panel instead of stretching the row. */
  scroll?: boolean
  children: ReactNode
}) {
  return (
    <section className={hub.panel} style={{ gridArea: area }} aria-label={title}>
      <header className={hub.panelHead}>
        <span className={hub.panelIcon} aria-hidden="true">
          {icon}
        </span>
        <h2 className={hub.panelTitle}>{title}</h2>
        {actions && <div className={hub.panelActions}>{actions}</div>}
      </header>
      <div className={hub.panelBody} data-scroll={scroll || undefined}>
        {scroll ? <div className={hub.scrollInner}>{children}</div> : children}
      </div>
    </section>
  )
}

function ExpandButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={hub.tool}
      aria-label={`Open the full ${label}`}
      title={`Open the full ${label}`}
      onClick={onClick}
    >
      <Maximize2 size={14} />
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Story outline                                                       */
/* ------------------------------------------------------------------ */

function OutlineActions({
  plan,
  storyTitle,
  mode,
  onMode,
}: {
  plan: StoryPlan
  storyTitle: string
  mode: 'list' | 'grid'
  onMode: (mode: 'list' | 'grid') => void
}) {
  return (
    <>
      <StructureMenu
        plan={plan}
        storyTitle={storyTitle}
        trigger={
          <button type="button" className={hub.dropdown}>
            {unitLabel(plan, plan.outline.nodes.find((n) => !isLeafKind(n.kind))?.kind ?? 'act')}{' '}
            structure <ChevronRight size={12} className={hub.dropChevron} aria-hidden="true" />
          </button>
        }
      />
      <span role="radiogroup" aria-label="Outline layout" className={hub.modes}>
        <button
          type="button"
          role="radio"
          className={hub.tool}
          aria-checked={mode === 'list'}
          aria-label="List"
          onClick={() => onMode('list')}
        >
          <List size={15} />
        </button>
        <button
          type="button"
          role="radio"
          className={hub.tool}
          aria-checked={mode === 'grid'}
          aria-label="Grid"
          onClick={() => onMode('grid')}
        >
          <LayoutGrid size={15} />
        </button>
      </span>
    </>
  )
}

const NEXT_STATUS: Record<SceneStatus, SceneStatus> = {
  idea: 'drafted',
  drafted: 'done',
  done: 'idea',
}
const STATUS_WORD: Record<SceneStatus, string> = {
  idea: 'an idea',
  drafted: 'drafted',
  done: 'done',
}

function HubOutline({
  mode,
  plan,
  edit,
  selectedId,
  onSelect,
  onOpenElement,
}: {
  mode: 'list' | 'grid'
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID) => void
  onOpenElement: (id: ID) => void
}) {
  const numbers = new Map(scenesInOrder(plan.outline).map((r) => [r.scene.id, r.number]))
  const tops = plan.outline.nodes.filter((n) => n.kind !== 'note')
  const topKind = tops.find((n) => !isLeafKind(n.kind))?.kind ?? 'act'
  const topLabel = unitLabel(plan, topKind)
  const waiting = unplacedOf(plan).length
  // Top-level parts start open; deeper ones start folded, except the one holding the picked scene.
  const [open, setOpen] = useState<Set<ID>>(() => {
    const set = new Set(tops.map((n) => n.id))
    if (selectedId) {
      const holds = (n: PlanNode): boolean =>
        n.id === selectedId || n.children.some((c) => holds(c))
      const walk = (nodes: PlanNode[]) =>
        nodes.forEach((n) => {
          if (!isLeafKind(n.kind) && holds(n)) set.add(n.id)
          walk(n.children)
        })
      walk(plan.outline.nodes)
    }
    return set
  })
  const toggle = (id: ID) =>
    setOpen((o) => {
      const next = new Set(o)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const addPart = () => {
    const id = newId()
    edit(`Add ${topLabel.toLowerCase()}`, (p) => ({
      outline: {
        nodes: [
          ...p.outline.nodes,
          {
            id,
            text: `${topLabel} ${p.outline.nodes.filter((n) => n.kind === topKind).length + 1}`,
            kind: topKind,
            children: [],
          },
        ],
      },
    }))
    onOpenElement(id)
  }

  const colorOf = new Map(tops.map((n, i) => [n.id, partColor(i)]))

  const rows = (nodes: PlanNode[], depth: number): ReactNode =>
    nodes
      .filter((n) => n.kind !== 'note')
      .map((n) => {
        const summary = readText(n.summary ?? '')
        if (n.kind === 'scene') {
          const title = readText(n.text) || 'Untitled scene'
          const status = n.status ?? 'idea'
          const Icon = status === 'done' ? CheckCircle2 : status === 'drafted' ? CircleDot : Circle
          return (
            <li key={n.id} className={hub.oScene} data-selected={selectedId === n.id || undefined}>
              <button
                type="button"
                className={hub.oStatus}
                data-status={status}
                aria-label={`Scene ${numbers.get(n.id)} is ${STATUS_WORD[status]} — mark it ${STATUS_WORD[NEXT_STATUS[status]]}`}
                title={`Mark ${STATUS_WORD[NEXT_STATUS[status]]}`}
                onClick={() =>
                  edit('Scene progress', (p) => ({
                    outline: setNodeFields(p.outline, n.id, { status: NEXT_STATUS[status] }),
                  }))
                }
              >
                <Icon size={15} />
              </button>
              <button type="button" className={hub.oSceneTitle} onClick={() => onSelect(n.id)}>
                {numbers.get(n.id)}. {title}
              </button>
            </li>
          )
        }
        const scenes = scenesWithin(n)
        const done = scenes.filter((x) => x.status === 'done').length
        const isOpen = open.has(n.id)
        const title =
          readText(n.text) || `Untitled ${unitLabel(plan, n.kind ?? 'unit').toLowerCase()}`
        const color = colorOf.get(n.id)
        return (
          <li key={n.id} className={hub.oUnit} data-depth={depth}>
            <div className={hub.oUnitRow}>
              <button
                type="button"
                className={hub.oToggle}
                aria-expanded={isOpen}
                aria-label={`${isOpen ? 'Fold' : 'Unfold'} ${title}`}
                onClick={() => toggle(n.id)}
              >
                <ChevronRight size={14} className={hub.oChevron} />
              </button>
              {depth === 0 ? (
                <span
                  className={hub.oDot}
                  style={{ '--c': `var(--color-cat-${color})` } as CSSProperties}
                  aria-hidden="true"
                />
              ) : (
                <CheckSquare size={14} className={hub.oUnitIcon} aria-hidden="true" />
              )}
              <button type="button" className={hub.oUnitTitle} onClick={() => toggle(n.id)}>
                {title}
              </button>
              <span className={hub.oMeta}>
                {depth === 0 && scenes.length
                  ? `${done} / ${plural(scenes.length, 'scene')}`
                  : scenes.length
                    ? plural(scenes.length, 'scene')
                    : ''}
              </span>
              <button
                type="button"
                className={hub.oOpen}
                aria-label={`Open ${title}`}
                title="Open its workspace"
                onClick={() => onOpenElement(n.id)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
            {summary && (isOpen || depth > 0) && <p className={hub.oSummary}>{summary}</p>}
            {isOpen && n.children.length > 0 && (
              <ul className={hub.oList}>{rows(n.children, depth + 1)}</ul>
            )}
          </li>
        )
      })

  return (
    <div className={hub.outline}>
      <div className={hub.oScroll}>
        {tops.length === 0 ? (
          <p className={hub.muted}>
            Lay out acts, chapters and scenes — start with the button below.
          </p>
        ) : mode === 'list' ? (
          <ul className={`${hub.oList} ${hub.oRoot}`}>{rows(tops, 0)}</ul>
        ) : (
          <ul className={hub.oGrid}>
            {tops.map((n, i) => {
              const scenes = scenesWithin(n)
              const done = scenes.filter((x) => x.status === 'done').length
              const title = readText(n.text) || 'Untitled'
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    className={hub.oTile}
                    style={{ '--c': `var(--color-cat-${partColor(i)})` } as CSSProperties}
                    onClick={() => (n.kind === 'scene' ? onSelect(n.id) : onOpenElement(n.id))}
                  >
                    <span className={hub.oTileTitle}>{title}</span>
                    {n.summary && <span className={hub.oTileSummary}>{readText(n.summary)}</span>}
                    <span className={hub.oMeta}>
                      {scenes.length ? `${done} / ${plural(scenes.length, 'scene')} done` : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {/* Not placed yet (D66): folded away under the outline, with a count. */}
      <details className={hub.waiting}>
        <summary>
          <Hourglass size={14} aria-hidden="true" /> Not placed yet
          {waiting > 0 && <span className={hub.waitingCount}>{waiting}</span>}
        </summary>
        <Unplaced plan={plan} edit={edit} variant="compact" onPlaced={onSelect} />
      </details>
      <button type="button" className={hub.addPart} onClick={addPart}>
        <Plus size={14} aria-hidden="true" /> Add {topLabel}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Character arcs                                                      */
/* ------------------------------------------------------------------ */

function HubArcs({
  doc,
  plan,
  onSelect,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  onSelect: (id: ID) => void
}) {
  const [index, setIndex] = useState(0)
  if (plan.arcs.length === 0) {
    return (
      <p className={hub.muted}>
        Follow how a character changes in Characters; their turning points show here.
      </p>
    )
  }
  const i = Math.min(index, plan.arcs.length - 1)
  const arc = plan.arcs[i]!
  const who = doc.entities[arc.entityId] as Entity | undefined
  const role = who ? fieldByKey(who, 'role')?.value : undefined
  const moments = arcJourney(plan, arc)
  const total = Math.max(1, scenesInOrder(plan.outline).length)

  // Their journey along the story: up for each step toward who they become, down for
  // each step away (D53).
  const W = 200
  const H = 70
  const levels = [0, ...moments.map((m) => m.level)]
  const lo = Math.min(...levels)
  const span = Math.max(1, Math.max(...levels) - lo)
  const yOf = (level: number) => H - 6 - ((level - lo) / span) * (H - 14)
  const pts = [
    { x: 4, y: yOf(0) },
    ...moments.map((m) => ({
      x: 4 + ((m.scene.number - 0.5) / total) * (W - 8),
      y: yOf(m.level),
    })),
  ]

  return (
    <div className={hub.arc}>
      <div className={hub.arcWho}>
        <span className={hub.arcPortrait}>
          {who ? (
            <StoredImage
              id={who.imageIds[0]}
              alt=""
              fallback={
                <TintedCover color="violet">
                  <span className={hub.arcInitials}>{initials(who.title)}</span>
                </TintedCover>
              }
            />
          ) : null}
        </span>
        {who ? (
          <EntryLink doc={doc} entity={who} className={hub.arcName} />
        ) : (
          <span>Missing entry</span>
        )}
        {typeof role === 'string' && role.trim() && <span className={hub.arcRole}>{role}</span>}
        {plan.arcs.length > 1 && (
          <span className={hub.arcNav}>
            <button
              type="button"
              className={hub.tool}
              aria-label="Previous character"
              onClick={() => setIndex((i - 1 + plan.arcs.length) % plan.arcs.length)}
            >
              <ChevronLeft size={14} />
            </button>
            <span className={hub.muted}>
              {i + 1} / {plan.arcs.length}
            </span>
            <button
              type="button"
              className={hub.tool}
              aria-label="Next character"
              onClick={() => setIndex((i + 1) % plan.arcs.length)}
            >
              <ChevronRight size={14} />
            </button>
          </span>
        )}
      </div>
      <div className={hub.arcRight}>
        <svg
          className={hub.arcChart}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${who?.title ?? 'Their'} arc: ${plural(moments.length, 'turning point')}`}
        >
          <line
            x1="0"
            y1={H - 1}
            x2={W}
            y2={H - 1}
            stroke="var(--color-border)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          {/* The rest of the story, still to come. */}
          {pts[pts.length - 1]!.x < W - 8 && (
            <line
              x1={pts[pts.length - 1]!.x}
              y1={pts[pts.length - 1]!.y}
              x2={W - 4}
              y2={pts[pts.length - 1]!.y}
              stroke="currentColor"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {pts.map((p, k) => (
            // A zero-length round-capped line stays a circle however the chart stretches.
            <line
              key={k}
              x1={p.x}
              y1={p.y}
              x2={p.x}
              y2={p.y}
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {moments.length === 0 ? (
          <p className={hub.muted}>
            {readText(arc.start) || 'Where they start'} → {readText(arc.end) || 'where they end'}
          </p>
        ) : (
          <ul className={hub.checklist}>
            {moments.map(({ moment, scene }) => {
              const done = scene.scene.status === 'done'
              const text =
                readText(moment.text) || `${moment.kind || 'Step'} in scene ${scene.number}`
              return (
                <li key={moment.id}>
                  <button
                    type="button"
                    className={hub.checkRow}
                    onClick={() => onSelect(scene.scene.id)}
                    title={`Scene ${scene.number}${done ? ' — written' : ''}`}
                  >
                    {done ? (
                      <CheckSquare size={15} className={hub.checkOn} aria-label="Written" />
                    ) : (
                      <Square size={15} className={hub.checkOff} aria-label="Not written yet" />
                    )}
                    <span>{text}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Subplots                                                            */
/* ------------------------------------------------------------------ */

function HubSubplots({ plan, onView }: { plan: StoryPlan; onView: (view: string) => void }) {
  const clues = clueStatus(plan)
  const openClues = clues.filter((c) => c.state !== 'paid off').length
  if (plan.threads.length === 0 && clues.length === 0) {
    return <p className={hub.muted}>Subplots you add in Subplots show here with their progress.</p>
  }
  return (
    <ul className={hub.subplots}>
      {plan.threads.map((t) => {
        const scenes = scenesInThread(plan, t.id)
        const done = scenes.filter((r) => r.scene.status === 'done').length
        const drafted = scenes.filter((r) => r.scene.status === 'drafted').length
        const pct = scenes.length ? Math.round(((done + drafted / 2) / scenes.length) * 100) : 0
        return (
          <li key={t.id} style={{ '--thread': `var(--color-cat-${t.color})` } as CSSProperties}>
            <span className={hub.subDot} aria-hidden="true" />
            <button type="button" className={hub.subName} onClick={() => onView('threads')}>
              {t.name || 'Untitled subplot'}
            </button>
            <span className={hub.subDesc} title={t.description}>
              {t.description || plural(scenes.length, 'scene')}
            </span>
            <span
              className={hub.subBar}
              role="progressbar"
              aria-label={`${t.name} progress`}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${pct}%` }} />
            </span>
            <span className={hub.subPct}>{pct}%</span>
          </li>
        )
      })}
      {clues.length > 0 && (
        <li>
          <span className={hub.subDot} data-clue aria-hidden="true" />
          <button type="button" className={hub.subName} onClick={() => onView('threads')}>
            {plural(clues.length, 'clue')}
          </button>
          <span className={hub.subDesc} data-alert={openClues > 0 || undefined}>
            {openClues ? `${openClues} still open` : 'all paid off'}
          </span>
        </li>
      )}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Storyboards                                                         */
/* ------------------------------------------------------------------ */

function HubStoryboards({
  doc,
  plan,
  scene,
  edit,
  onSelect,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  scene: PlanNode | undefined
  edit: PlanEdit
  onSelect: (id: ID) => void
}) {
  const refs = scenesInOrder(plan.outline)
  const frames = refs.flatMap((r) => (r.scene.imageIds ?? []).map((id) => ({ id, ref: r })))
  const number = scene ? refs.find((r) => r.scene.id === scene.id)?.number : undefined
  return (
    <ul className={hub.frames}>
      {frames.map(({ id, ref }) => {
        const title = readText(ref.scene.text) || 'Untitled scene'
        return (
          <li key={`${ref.scene.id}:${id}`}>
            <button
              type="button"
              className={hub.frame}
              data-selected={scene?.id === ref.scene.id || undefined}
              onClick={() => onSelect(ref.scene.id)}
              aria-label={`Scene ${ref.number}: ${title}`}
              title={`Scene ${ref.number}: ${title}`}
            >
              <StoredImage id={id} alt="" fallback={<span className={hub.thumbEmpty} />} />
            </button>
          </li>
        )
      })}
      <li>
        {scene ? (
          <ImageSlot
            className={hub.frameAdd}
            spaceId={doc.space.id}
            imageId={null}
            label={`a picture for scene ${number}`}
            maxSize={1600}
            compact
            onChange={(id) => {
              if (!id) return
              edit('Add picture', (p) => {
                const n = findPlanNode(p.outline.nodes, scene.id)
                return {
                  outline: setNodeFields(p.outline, scene.id, {
                    imageIds: [...(n?.imageIds ?? []), id],
                  }),
                }
              })
            }}
            placeholder={
              <span className={hub.frameAddInner} title={`Add a picture to scene ${number}`}>
                <Plus size={20} aria-hidden="true" />
                <span>Scene {number}</span>
              </span>
            }
          />
        ) : (
          <span className={hub.frameAdd} />
        )}
      </li>
      {frames.length === 0 && (
        <li className={hub.framesHint}>
          <p className={hub.muted}>
            Add pictures to a scene — mood, shots, faces — and they line up here in story order.
          </p>
        </li>
      )}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Quick actions                                                       */
/* ------------------------------------------------------------------ */

function QuickActions({
  doc,
  plan,
  scene,
  edit,
  onSelect,
  onView,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  scene: PlanNode | undefined
  edit: PlanEdit
  onSelect: (id: ID) => void
  onView: (view: string) => void
}) {
  const { perform } = useActions()
  const [dialog, setDialog] = useState<'character' | 'map' | null>(null)
  const [name, setName] = useState('')

  function addScene() {
    const id = newId()
    // Into the part holding the picked scene, else the last part.
    const ref = scene ? scenesInOrder(plan.outline).find((r) => r.scene.id === scene.id) : undefined
    const lastPart = [...plan.outline.nodes].reverse().find((n) => !isLeafKind(n.kind))
    const parentId = ref?.group?.id ?? ref?.act?.id ?? lastPart?.id ?? null
    edit('Add scene', (p) => ({
      outline: appendScene(p.outline, parentId, { id, text: '', children: [], status: 'idea' }),
    }))
    onSelect(id)
  }

  function addCharacter() {
    const title = name.trim()
    setDialog(null)
    if (!title) return
    const type = Object.values(doc.entityTypes).find((t) => t.presetKey === 'character')
    const typeId = type?.id ?? typesForNew(doc, undefined)[0]?.id
    if (!typeId) return
    const made = perform(`Create ${title}`, (ctx, d) => createEntity(d!, { typeId, title }, ctx))
    if (!made) return
    if (scene) {
      edit('Add to scene', (p) => {
        const n = findPlanNode(p.outline.nodes, scene.id)
        return {
          outline: setNodeFields(p.outline, scene.id, {
            cast: [...(n?.cast ?? []), made.entity.id],
          }),
        }
      })
      toast(`Added ${title} to the scene — fill in their details any time`)
    } else {
      toast(`Added ${title}`)
    }
  }

  return (
    <>
      <div className={hub.quick}>
        <button type="button" onClick={addScene}>
          <FilePlus2 size={15} aria-hidden="true" /> Add Scene
        </button>
        <button
          type="button"
          onClick={() => {
            setName('')
            setDialog('character')
          }}
        >
          <UserPlus size={15} aria-hidden="true" /> Add Character
        </button>
        <button type="button" onClick={() => setDialog('map')}>
          <Network size={15} aria-hidden="true" /> Create Mind Map
        </button>
        <button type="button" onClick={() => onView('map')}>
          <MapIcon size={15} aria-hidden="true" /> View Full Map
        </button>
      </div>
      <Dialog
        open={dialog === 'character'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Add a character"
        description={
          scene
            ? 'They’re added to your characters and to the scene you have open. Add details later.'
            : 'They’re added to your characters. Add details later.'
        }
        onSubmit={addCharacter}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!name.trim()}>
              Add
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={name}
          autoFocus
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
      </Dialog>
      <NewMapDialog
        open={dialog === 'map'}
        onOpenChange={(o) => !o && setDialog(null)}
        spaceId={doc.space.id}
      />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Below the hub: the story's words, and who & where it involves       */
/* ------------------------------------------------------------------ */

/**
 * The story's playlist (D59): its own songs, and below them the songs on its
 * scenes and on the people and places in it — one place to hear the story.
 */
function StoryPlaylist({ doc, plan, storyId }: { doc: SpaceDoc; plan: StoryPlan; storyId: ID }) {
  const { perform } = useActions()
  const story = doc.projects[storyId]
  if (!story) return null
  const fromScenes = scenesInOrder(plan.outline).flatMap((r) =>
    (r.scene.songs ?? []).map((song) => ({ song, from: `Scene ${r.number}` })),
  )
  const fromEntries = storyStats(plan)
    .entries.map((c) => doc.entities[c.id])
    .filter((e): e is Entity => !!e && !e.deletedAt)
    .flatMap((e) => (e.songs ?? []).map((song) => ({ song, from: e.title || 'Untitled' })))
  const gathered = [...fromScenes, ...fromEntries]
  const where = new Map(gathered.map((g) => [g.song.id, g.from]))
  return (
    <SongsPanel
      title="Story playlist"
      songs={story.songs ?? []}
      empty="Songs that sound like this story. Songs on its scenes, characters and places show here too."
      onChange={(label, songs) =>
        perform(label, (ctx, d) => updateProject(d!, storyId, { songs }, ctx))
      }
    >
      {gathered.length > 0 && (
        <div className={songStyles.gathered}>
          <h3 className={songStyles.gatheredHead}>From its scenes, people and places</h3>
          <SongRows songs={gathered.map((g) => g.song)} from={(s) => where.get(s.id)} />
        </div>
      )}
    </SongsPanel>
  )
}

function StoryWords({ plan, edit }: { plan: StoryPlan; edit: PlanEdit }) {
  return (
    <section className={styles.overviewSheet} data-hub="" aria-label="The story">
      <label className={styles.overviewField}>
        <span className={styles.overviewHeading}>Premise</span>
        <MentionTextarea
          className={styles.detailsText}
          value={plan.premise}
          aria-label="Premise"
          placeholder="What if…? The idea the whole story grows from."
          onChange={(premise) => edit('Edit premise', () => ({ premise }), `premise:${plan.id}`)}
        />
      </label>
      <label className={styles.overviewField}>
        <span className={styles.overviewHeading}>Synopsis</span>
        <MentionTextarea
          className={styles.detailsText}
          value={plan.synopsis}
          aria-label="Synopsis"
          placeholder="The whole story in a few paragraphs, beginning to end."
          onChange={(synopsis) =>
            edit('Edit synopsis', () => ({ synopsis }), `synopsis:${plan.id}`)
          }
        />
      </label>
    </section>
  )
}

function CastAndPlaces({ doc, plan }: { doc: SpaceDoc; plan: StoryPlan }) {
  const stats = storyStats(plan)
  const entries = stats.entries
    .map((c) => ({ ...c, entity: doc.entities[c.id] }))
    .filter((c): c is typeof c & { entity: Entity } => !!c.entity && !c.entity.deletedAt)
  const presetOf = (e: Entity) => doc.entityTypes[e.typeId]?.presetKey ?? ''
  const cast = entries.filter((c) => PEOPLE.has(presetOf(c.entity)))
  const places = entries.filter((c) => PLACES.has(presetOf(c.entity)))
  const other = entries.filter(
    (c) => !PEOPLE.has(presetOf(c.entity)) && !PLACES.has(presetOf(c.entity)),
  )
  const sceneCount = (id: ID) =>
    stats.scenes ? plural(entries.find((e) => e.id === id)?.scenes ?? 0, 'scene') : ''
  return (
    <>
      <Panel title={`Cast · ${cast.length}`}>
        {cast.length === 0 ? (
          <p className={styles.muted}>
            Characters show here as you put them in scenes — as point of view, in “Characters”, or
            with an @mention.
          </p>
        ) : (
          <ul className={styles.dashList}>
            {cast.map((c) => (
              <li key={c.id}>
                <span className={styles.dashAvatar} aria-hidden="true">
                  <StoredImage
                    id={c.entity.imageIds[0]}
                    alt=""
                    fallback={<>{initials(c.entity.title)}</>}
                  />
                </span>
                <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                <span className={styles.dashMeta}>
                  {sceneCount(c.id)}
                  {c.pov > 0 && ` · POV in ${c.pov}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={`Places · ${places.length}`}>
        {places.length === 0 ? (
          <p className={styles.muted}>Places show here once scenes are set somewhere.</p>
        ) : (
          <ul className={styles.dashList}>
            {places.map((c) => (
              <li key={c.id}>
                <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                <span className={styles.dashMeta}>{sceneCount(c.id)}</span>
              </li>
            ))}
          </ul>
        )}
        {other.length > 0 && (
          <>
            <h3 className={styles.dashSub}>Also in the story</h3>
            <ul className={styles.dashList}>
              {other.map((c) => (
                <li key={c.id}>
                  <EntryLink doc={doc} entity={c.entity} className={styles.dashName} />
                  <span className={styles.dashMeta}>{sceneCount(c.id)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  )
}
