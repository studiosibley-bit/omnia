/**
 * The characters workspace (D43): a directory you pick from on the left, a
 * live relationship map in the middle that re-forms around whoever you pick,
 * and details on the right — the chosen character, or the relationship line
 * you clicked, editable in place. Nothing navigates away until you ask to open
 * a full profile.
 */
import '@xyflow/react/dist/base.css'
import {
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useInternalNode,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type InternalNode,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react'
import {
  ArrowUpRight,
  ChevronRight,
  LayoutGrid,
  Maximize,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { focusLayout, networkLayout } from '../../core/castLayout'
import { categoryOf, setCategories, typeCategories } from '../../core/categories'
import { entitiesOfType, isLive, type SpaceDoc } from '../../core/doc'
import { connectionsOf } from '../../core/graph'
import { plainText } from '../../core/mentions'
import type { Entity, EntityType, ID, Link as LinkRecord } from '../../core/model/types'
import { createEntity, removeLink, setFieldByKey, updateLink } from '../../core/ops'
import {
  isMutualKind,
  RELATION_CATEGORIES,
  RELATION_STATUSES,
  relationCategory,
  roleOfOther,
  type RelationCategory,
} from '../../core/relations'
import { useActions, useWorkspace } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { StoredImage } from '../../ui/ImageSlot'
import { LineInput } from '../../ui/LineInput'
import { toast } from '../../ui/toast'
import { AddRelationship } from '../entries/AddRelationship'
import { initials } from '../entries/display'
import { entryPath } from '../entries/parts'
import styles from './cast.module.css'

// Fit the map above the bottom bar (legend + zoom), so it never sits over a
// card (DESIGN-SYSTEM §8).
const FIT = {
  padding: { top: '24px', right: '24px', bottom: '72px', left: '24px' },
  maxZoom: 1,
} as const

const colorOf = (cat: RelationCategory) =>
  `var(--color-cat-${RELATION_CATEGORIES.find((c) => c.key === cat)!.color})`

type Mode = 'focus' | 'network'

interface Actions {
  select: (id: ID) => void
  selectLink: (id: ID) => void
  open: (id: ID) => void
}
const ActionsContext = createContext<Actions | null>(null)

export default function CastWorkspace({ type }: { type: EntityType }) {
  return (
    <ReactFlowProvider>
      <Workspace type={type} />
    </ReactFlowProvider>
  )
}

function Workspace({ type }: { type: EntityType }) {
  const doc = useWorkspace((s) => s.doc)!
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const characters = useMemo(() => entitiesOfType(doc, type.id), [doc, type.id])
  const ids = useMemo(() => new Set(characters.map((c) => c.id)), [characters])

  const selectedId = params.get('who') && ids.has(params.get('who')!) ? params.get('who')! : null
  const linkId = params.get('link')
  const link = linkId && doc.links[linkId] && isLive(doc.links[linkId]!) ? doc.links[linkId]! : null
  const [mode, setMode] = useState<Mode>('focus')
  const [hidden, setHidden] = useState<ReadonlySet<RelationCategory>>(new Set())

  const set = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )

  // Start on someone: the first main character, so the map is never blank.
  useEffect(() => {
    if (!selectedId && characters.length > 0) {
      const cats = typeCategories(type)
      const first = [...characters].sort((a, b) => rank(cats, a) - rank(cats, b))[0]!
      set({ who: first.id })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, characters.length])

  const actions: Actions = {
    select: (id) => set({ who: id, link: null }),
    selectLink: (id) => set({ link: id }),
    open: (id) => navigate(entryPath(doc, id)),
  }

  return (
    <ActionsContext.Provider value={actions}>
      <div className={styles.workspace}>
        <Directory doc={doc} type={type} characters={characters} selectedId={selectedId} />
        <MapPane
          doc={doc}
          characters={characters}
          ids={ids}
          selectedId={selectedId}
          linkId={link?.id ?? null}
          mode={mode}
          onMode={setMode}
          hidden={hidden}
          onToggle={(c) =>
            setHidden((h) => {
              const next = new Set(h)
              if (next.has(c)) next.delete(c)
              else next.add(c)
              return next
            })
          }
        />
        <aside className={styles.details} aria-label="Details">
          {link ? (
            <RelationshipDetails doc={doc} link={link} onClose={() => set({ link: null })} />
          ) : selectedId ? (
            <CharacterDetails doc={doc} entity={doc.entities[selectedId]!} ids={ids} />
          ) : (
            <p className={styles.muted}>Add a character to start building your cast.</p>
          )}
        </aside>
      </div>
    </ActionsContext.Provider>
  )
}

/* ------------------------------------------------------------------ */
/* Directory                                                           */
/* ------------------------------------------------------------------ */

function Directory({
  doc,
  type,
  characters,
  selectedId,
}: {
  doc: SpaceDoc
  type: EntityType
  characters: Entity[]
  selectedId: ID | null
}) {
  const actions = useContext(ActionsContext)!
  const { perform } = useActions()
  const categories = typeCategories(type)
  const [tab, setTab] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)

  const uncategorised = characters.filter((c) => !categories.includes(categoryOf(c)))
  const tabs = [
    { key: 'all', label: 'All', count: characters.length },
    ...categories.map((c) => ({
      key: c,
      label: c,
      count: characters.filter((e) => categoryOf(e) === c).length,
    })),
    ...(uncategorised.length && categories.length
      ? [{ key: '', label: 'Other', count: uncategorised.length }]
      : []),
  ]
  const q = query.trim().toLowerCase()
  const list = characters
    .filter((c) =>
      tab === 'all'
        ? true
        : tab === ''
          ? !categories.includes(categoryOf(c))
          : categoryOf(c) === tab,
    )
    .filter(
      (c) =>
        !q ||
        c.title.toLowerCase().includes(q) ||
        plainText(c.summary).toLowerCase().includes(q) ||
        categoryOf(c).toLowerCase().includes(q),
    )
    .sort(
      (a, b) =>
        rank(categories, a) - rank(categories, b) ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
    )

  function add() {
    const title = draft.trim()
    if (!title) return
    const r = perform(`New ${type.name.toLowerCase()}`, (ctx, d) => {
      const made = createEntity(d!, { typeId: type.id, title }, ctx)
      if (tab === 'all' || tab === '') return made
      const role = made.entity.fields.find((f) => f.key === 'role')
      const withRole = role
        ? setFieldByKey(
            { ...d!, entities: { ...d!.entities, [made.entity.id]: made.entity } },
            made.entity.id,
            { key: 'role', label: role.label, kind: 'select' },
            tab,
            ctx,
          )
        : []
      return { ...made, patches: [...made.patches, ...withRole] }
    })
    setDraft('')
    if (r) actions.select(r.entity.id)
  }

  return (
    <section className={styles.directory} aria-label={type.pluralName}>
      <header className={styles.dirHead}>
        <h2>
          {type.pluralName} <span className={styles.count}>{characters.length}</span>
        </h2>
        <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
          <Plus size={14} aria-hidden="true" /> Add
        </Button>
      </header>
      <div className={styles.tabs} role="tablist" aria-label="Categories">
        {tabs.map((t) => (
          <button
            key={t.key || 'other'}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={styles.tab}
            onClick={() => setTab(t.key)}
          >
            {t.label}
            {t.count > 0 && t.key !== 'all' && <span className={styles.tabCount}>{t.count}</span>}
          </button>
        ))}
      </div>
      <div className={styles.searchRow}>
        <label className={styles.search}>
          <Search size={14} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${type.pluralName.toLowerCase()}…`}
            aria-label={`Search ${type.pluralName.toLowerCase()}`}
          />
        </label>
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          aria-label="Edit categories"
          title="Edit categories"
          onClick={() => setEditing(true)}
        >
          <SlidersHorizontal size={15} />
        </Button>
      </div>
      {adding && (
        <div className={styles.addRow}>
          <Plus size={14} aria-hidden="true" />
          <LineInput
            autoFocus
            value={draft}
            onChange={setDraft}
            onEnter={add}
            onBlur={() => !draft.trim() && setAdding(false)}
            onKeyDown={(e) => e.key === 'Escape' && (setDraft(''), setAdding(false))}
            placeholder={`Name${tab !== 'all' && tab ? ` (${tab})` : ''} — Enter to add`}
            aria-label={`New ${type.name.toLowerCase()}`}
          />
        </div>
      )}
      <ul className={styles.list}>
        {list.map((c) => {
          const cat = categoryOf(c)
          return (
            <li key={c.id}>
              <div
                className={styles.item}
                data-selected={c.id === selectedId || undefined}
                role="button"
                tabIndex={0}
                aria-pressed={c.id === selectedId}
                onClick={() => actions.select(c.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    actions.select(c.id)
                  }
                }}
              >
                <Portrait entity={c} className={styles.itemPortrait} />
                <span className={styles.itemText}>
                  <span className={styles.itemName} title={c.title || undefined}>
                    {c.title || 'Untitled'}
                  </span>
                  {cat && <span className={styles.roleChip}>{cat}</span>}
                  {c.summary && (
                    <span className={styles.itemSummary} title={plainText(c.summary)}>
                      {plainText(c.summary)}
                    </span>
                  )}
                </span>
                <Link
                  to={entryPath(doc, c.id)}
                  className={styles.itemOpen}
                  aria-label={`Open ${c.title || 'profile'}`}
                  title="Open full profile"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ChevronRight size={16} />
                </Link>
              </div>
            </li>
          )
        })}
        {list.length === 0 && (
          <li className={styles.muted}>
            {characters.length === 0
              ? 'No one yet — “Add” to create someone with just a name.'
              : 'No one matches.'}
          </li>
        )}
      </ul>
      <Link to="?view=cards" className={styles.cardsLink}>
        <LayoutGrid size={14} aria-hidden="true" /> See as cards
      </Link>
      <CategoriesDialog
        open={editing}
        onOpenChange={setEditing}
        doc={doc}
        type={type}
        categories={categories}
      />
    </section>
  )
}

function rank(categories: string[], e: Entity) {
  const i = categories.indexOf(categoryOf(e))
  return i === -1 ? categories.length : i
}

function Portrait({ entity, className }: { entity: Entity; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      <StoredImage
        id={entity.imageIds[0]}
        alt=""
        fallback={<span className={styles.initials}>{initials(entity.title)}</span>}
      />
    </span>
  )
}

/** Rename, add, remove and reorder categories — for every character at once. */
function CategoriesDialog({
  open,
  onOpenChange,
  doc,
  type,
  categories,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  doc: SpaceDoc
  type: EntityType
  categories: string[]
}) {
  const { perform } = useActions()
  const [rows, setRows] = useState<Array<{ was: string | null; name: string }>>([])
  useEffect(() => {
    if (open) setRows(categories.map((c) => ({ was: c, name: c })))
  }, [open, categories])

  function save() {
    const renames: Record<string, string> = {}
    for (const r of rows)
      if (r.was && r.name.trim() && r.name.trim() !== r.was) renames[r.was] = r.name.trim()
    perform('Edit categories', (ctx, d) =>
      setCategories(
        d!,
        type.id,
        rows.map((r) => r.name),
        renames,
        ctx,
      ),
    )
    onOpenChange(false)
    void doc
  }

  const move = (i: number, by: number) =>
    setRows((r) => {
      const next = [...r]
      const [it] = next.splice(i, 1)
      next.splice(i + by, 0, it!)
      return next
    })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Categories"
      description={`How your ${type.pluralName.toLowerCase()} are grouped (their Role). Renaming one moves everyone in it.`}
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </>
      }
    >
      <ul className={styles.catRows}>
        {rows.map((r, i) => (
          <li key={i}>
            <input
              value={r.name}
              aria-label={`Category ${i + 1}`}
              onChange={(e) =>
                setRows((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
              }
            />
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="Move up"
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              ↑
            </Button>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="Move down"
              disabled={i === rows.length - 1}
              onClick={() => move(i, 1)}
            >
              ↓
            </Button>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label={`Remove ${r.name}`}
              onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
            >
              <X size={14} />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={() => setRows((r) => [...r, { was: null, name: '' }])}>
        <Plus size={14} aria-hidden="true" /> Add a category
      </Button>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* The map                                                             */
/* ------------------------------------------------------------------ */

interface CardData extends Record<string, unknown> {
  entity: Entity
  category: string
  center: boolean
  tint: string | null
}
type CardNode = Node<CardData, 'person'>
interface LineData extends Record<string, unknown> {
  label: string
  color: string
  selected: boolean
}
type LineEdge = Edge<LineData, 'tie'>

const nodeTypes = { person: memo(PersonNode) }
const edgeTypes = { tie: TieEdge }

function MapPane({
  doc,
  characters,
  ids,
  selectedId,
  linkId,
  mode,
  onMode,
  hidden,
  onToggle,
}: {
  doc: SpaceDoc
  characters: Entity[]
  ids: ReadonlySet<ID>
  selectedId: ID | null
  linkId: ID | null
  mode: Mode
  onMode: (m: Mode) => void
  hidden: ReadonlySet<RelationCategory>
  onToggle: (c: RelationCategory) => void
}) {
  const actions = useContext(ActionsContext)!
  const flow = useReactFlow()
  // Card sizes (measured by the canvas) and cards you've dragged aside.
  const [sizes, setSizes] = useState<ReadonlyMap<ID, { width: number; height: number }>>(new Map())
  const [moved, setMoved] = useState<ReadonlyMap<ID, { x: number; y: number }>>(new Map())
  useEffect(() => setMoved(new Map()), [mode, selectedId])
  function onNodesChange(changes: NodeChange<CardNode>[]) {
    for (const c of changes) {
      if (c.type === 'dimensions' && c.dimensions) {
        const d = c.dimensions
        setSizes((m) => {
          const old = m.get(c.id)
          if (old && old.width === d.width && old.height === d.height) return m
          return new Map(m).set(c.id, d)
        })
      } else if (c.type === 'position' && c.position) {
        const pos = c.position
        setMoved((m) => new Map(m).set(c.id, pos))
      }
    }
  }

  // Relationships between two characters, by category.
  const ties = useMemo(
    () =>
      Object.values(doc.links).filter(
        (l) => isLive(l) && ids.has(l.fromId) && ids.has(l.toId) && l.fromId !== l.toId,
      ),
    [doc.links, ids],
  )
  const shownTies = useMemo(
    () => ties.filter((l) => !hidden.has(relationCategory(l.kind))),
    [ties, hidden],
  )
  const usedCats = new Set(ties.map((l) => relationCategory(l.kind)))

  // The map's shape (height ÷ width), rounded so small resizes don't re-lay it out.
  const canvasRef = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(0.7)
  useEffect(() => {
    const el = canvasRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect
      if (width > 0 && height > 0) setAspect(Math.round((height / width) * 5) / 5)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { nodes, edges } = useMemo(() => {
    let visible: ID[]
    let visibleTies: LinkRecord[]
    let positions: Map<ID, { x: number; y: number }>
    const catToCenter = new Map<ID, RelationCategory>()
    if (mode === 'focus' && selectedId) {
      visibleTies = shownTies.filter((l) => l.fromId === selectedId || l.toId === selectedId)
      const around = [
        ...new Set(visibleTies.map((l) => (l.fromId === selectedId ? l.toId : l.fromId))),
      ]
      for (const l of visibleTies) {
        catToCenter.set(l.fromId === selectedId ? l.toId : l.fromId, relationCategory(l.kind))
      }
      visible = [selectedId, ...around]
      positions = focusLayout(selectedId, around, aspect)
    } else {
      visible = characters.map((c) => c.id)
      visibleTies = shownTies
      positions = networkLayout(
        visible,
        visibleTies.map((l) => [l.fromId, l.toId] as [ID, ID]),
        selectedId,
      )
    }
    const nodes: CardNode[] = visible.map((id) => {
      const p = positions.get(id) ?? { x: 0, y: 0 }
      const center = id === selectedId
      const cat = catToCenter.get(id)
      return {
        id,
        type: 'person',
        position: moved.get(id) ?? { x: p.x - (center ? 95 : 85), y: p.y - (center ? 70 : 32) },
        ...(sizes.get(id) ? { measured: sizes.get(id) } : { initialWidth: 170, initialHeight: 64 }),
        draggable: true,
        data: {
          entity: doc.entities[id]!,
          category: categoryOf(doc.entities[id]!),
          center,
          tint: cat ? colorOf(cat) : null,
        },
      }
    })
    const edges: LineEdge[] = visibleTies.map((l) => {
      const cat = relationCategory(l.kind)
      return {
        id: l.id,
        source: l.fromId,
        target: l.toId,
        type: 'tie',
        data: {
          label: l.kind,
          color: colorOf(cat),
          selected: l.id === linkId,
        },
      }
    })
    return { nodes, edges }
  }, [mode, selectedId, shownTies, characters, doc.entities, linkId, moved, sizes, aspect])

  // Re-frame whenever the picture changes shape.
  useEffect(() => {
    const t = setTimeout(() => flow.fitView({ ...FIT, duration: 300 }), 30)
    return () => clearTimeout(t)
  }, [flow, mode, selectedId, nodes.length, aspect])

  return (
    <section className={styles.mapPane} aria-label="Relationship map">
      <header className={styles.mapHead}>
        <h2>Relationship map</h2>
        <div className={styles.modes} role="radiogroup" aria-label="Show">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'focus'}
            onClick={() => onMode('focus')}
          >
            Character focus
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'network'}
            onClick={() => onMode('network')}
          >
            Full network
          </button>
        </div>
      </header>
      <div className={styles.mapCanvas} ref={canvasRef}>
        <ReactFlow<CardNode, LineEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(_e, n) => actions.select(n.id)}
          onNodeDoubleClick={(_e, n) => actions.open(n.id)}
          onEdgeClick={(_e, e) => actions.selectLink(e.id)}
          nodesConnectable={false}
          fitView
          fitViewOptions={FIT}
          minZoom={0.2}
          maxZoom={1.6}
          panOnScroll
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          proOptions={{ hideAttribution: true }}
        />
        {usedCats.size > 0 && (
          <div className={styles.legend} aria-label="Relationship types">
            {RELATION_CATEGORIES.filter((c) => usedCats.has(c.key)).map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={!hidden.has(c.key)}
                title={hidden.has(c.key) ? `Show ${c.label}` : `Hide ${c.label}`}
                onClick={() => onToggle(c.key)}
              >
                <span style={{ background: `var(--color-cat-${c.color})` }} aria-hidden="true" />
                {c.label}
              </button>
            ))}
          </div>
        )}
        {nodes.length <= 1 && selectedId && (
          <p className={styles.mapEmpty}>
            {mode === 'focus'
              ? 'No relationships yet. Add one on the right — or switch to the full network.'
              : 'No relationships between characters yet.'}
          </p>
        )}
        <div className={styles.zoom}>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="Zoom out"
            onClick={() => flow.zoomOut()}
          >
            <Minus size={14} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="Zoom in"
            onClick={() => flow.zoomIn()}
          >
            <Plus size={14} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Fit to screen"
            onClick={() => flow.fitView({ ...FIT, duration: 200 })}
          >
            <Maximize size={14} /> Fit
          </Button>
        </div>
      </div>
    </section>
  )
}

function PersonNode({ data }: NodeProps<CardNode>) {
  const { entity, category, center, tint } = data
  return (
    <div
      className={styles.node}
      data-center={center || undefined}
      style={tint ? ({ '--tint': tint } as CSSProperties) : undefined}
      title={center ? 'Double-click to open the full profile' : 'Click to centre on them'}
    >
      <Handle
        type="target"
        position={Position.Top}
        className={styles.handle}
        isConnectable={false}
      />
      <Portrait entity={entity} className={styles.nodePortrait} />
      <span className={styles.nodeText}>
        <span className={styles.nodeName} title={entity.title || undefined}>
          {entity.title || 'Untitled'}
        </span>
        {category && <span className={styles.roleChip}>{category}</span>}
      </span>
      <Handle
        type="source"
        position={Position.Bottom}
        className={styles.handle}
        isConnectable={false}
      />
    </div>
  )
}

function box(n: InternalNode) {
  const { x, y } = n.internals.positionAbsolute
  const w = n.measured.width ?? 0
  const h = n.measured.height ?? 0
  return { cx: x + w / 2, cy: y + h / 2, w, h }
}

function exit(b: ReturnType<typeof box>, tx: number, ty: number) {
  const dx = tx - b.cx
  const dy = ty - b.cy
  if (!dx && !dy) return { x: b.cx, y: b.cy }
  const k = Math.min(
    dx ? (b.w / 2 + 4) / Math.abs(dx) : Infinity,
    dy ? (b.h / 2 + 4) / Math.abs(dy) : Infinity,
  )
  return { x: b.cx + dx * k, y: b.cy + dy * k }
}

function TieEdge({ id, source, target, data }: EdgeProps<LineEdge>) {
  const s = useInternalNode(source)
  const t = useInternalNode(target)
  const actions = useContext(ActionsContext)!
  if (!s || !t || !data) return null
  const a = box(s)
  const b = box(t)
  const p1 = exit(a, b.cx, b.cy)
  const p2 = exit(b, a.cx, a.cy)
  const mx = (p1.x + p2.x) / 2
  const my = (p1.y + p2.y) / 2
  return (
    <>
      <BaseEdge
        id={id}
        path={`M ${p1.x},${p1.y} L ${p2.x},${p2.y}`}
        interactionWidth={18}
        style={{ stroke: data.color, strokeWidth: data.selected ? 3.5 : 2 }}
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={`${styles.tieLabel} nodrag nopan`}
          data-selected={data.selected || undefined}
          style={
            {
              '--tie': data.color,
              transform: `translate(-50%, -50%) translate(${mx}px, ${my}px)`,
            } as CSSProperties
          }
          onClick={() => actions.selectLink(id)}
        >
          {data.label}
        </button>
      </EdgeLabelRenderer>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Details on the right                                                */
/* ------------------------------------------------------------------ */

function CharacterDetails({
  doc,
  entity,
  ids,
}: {
  doc: SpaceDoc
  entity: Entity
  ids: ReadonlySet<ID>
}) {
  const actions = useContext(ActionsContext)!
  const ties = connectionsOf(doc, entity.id).filter((c) => ids.has(c.other.id))
  const others = connectionsOf(doc, entity.id).filter((c) => !ids.has(c.other.id))
  return (
    <div className={styles.detailBody}>
      <Portrait entity={entity} className={styles.bigPortrait} />
      <h2 className={styles.detailTitle}>{entity.title || 'Untitled'}</h2>
      {categoryOf(entity) && <span className={styles.roleChip}>{categoryOf(entity)}</span>}
      {entity.summary ? (
        <p className={styles.detailText}>{plainText(entity.summary)}</p>
      ) : (
        <p className={styles.muted}>No summary yet — add one on their profile.</p>
      )}
      <Button variant="primary" onClick={() => actions.open(entity.id)}>
        <ArrowUpRight size={14} aria-hidden="true" /> Open full profile
      </Button>

      <div className={styles.detailSection}>
        <div className={styles.detailHead}>
          <h3>Relationships</h3>
          <AddRelationship doc={doc} entity={entity} />
        </div>
        {ties.length === 0 ? (
          <p className={styles.muted}>None yet. “Add” connects them to someone.</p>
        ) : (
          <ul className={styles.tieList}>
            {ties.map(({ link, other, direction }) => (
              <li key={link.id}>
                <button type="button" onClick={() => actions.selectLink(link.id)}>
                  <span
                    className={styles.dot}
                    style={{ background: colorOf(relationCategory(link.kind)) }}
                    aria-hidden="true"
                  />
                  <span className={styles.tieName} title={other.title}>
                    {other.title}
                  </span>
                  <span className={styles.tieRole}>
                    {roleOfOther(link.kind, direction, entity.title, link.directed)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <p className={styles.muted}>
            Also connected to {others.length} other {others.length === 1 ? 'entry' : 'entries'} —
            see the full profile.
          </p>
        )}
      </div>
    </div>
  )
}

function RelationshipDetails({
  doc,
  link,
  onClose,
}: {
  doc: SpaceDoc
  link: LinkRecord
  onClose: () => void
}) {
  const { perform, undo } = useActions()
  const actions = useContext(ActionsContext)!
  const from = doc.entities[link.fromId]
  const to = doc.entities[link.toId]
  const cat = RELATION_CATEGORIES.find((c) => c.key === relationCategory(link.kind))!
  const edit = (label: string, changes: Parameters<typeof updateLink>[2], key?: string) =>
    perform(
      label,
      (ctx, d) => updateLink(d!, link.id, changes, ctx),
      key ? { coalesceKey: `${key}:${link.id}` } : undefined,
    )

  return (
    <div className={styles.detailBody}>
      <div className={styles.detailTop}>
        <span
          className={styles.catChip}
          style={{ '--tie': `var(--color-cat-${cat.color})` } as CSSProperties}
        >
          {cat.label}
        </span>
        <Button variant="ghost" size="sm" iconOnly aria-label="Close" onClick={onClose}>
          <X size={15} />
        </Button>
      </div>
      <h2 className={styles.detailTitle}>
        <button type="button" onClick={() => from && actions.select(from.id)}>
          {from?.title || 'Someone'}
        </button>{' '}
        &amp;{' '}
        <button type="button" onClick={() => to && actions.select(to.id)}>
          {to?.title || 'someone'}
        </button>
      </h2>
      <label className={styles.field}>
        <span>Relationship</span>
        <input
          className={styles.input}
          value={link.kind}
          aria-label="Relationship"
          onChange={(e) =>
            edit(
              'Rename relationship',
              {
                kind: e.target.value,
                ...(link.fieldId ? {} : { directed: !isMutualKind(e.target.value) }),
              },
              'kind',
            )
          }
        />
        <small className={styles.muted}>
          {link.directed
            ? `${from?.title ?? ''} is ${link.kind} ${to?.title ?? ''}`
            : 'Reads the same both ways'}
        </small>
      </label>
      <label className={styles.field}>
        <span>Description</span>
        <AutoTextarea
          className={styles.textarea}
          value={link.description ?? ''}
          placeholder="What is this relationship, in a sentence or two?"
          onChange={(description) => edit('Describe relationship', { description }, 'desc')}
        />
      </label>
      <label className={styles.field}>
        <span>History</span>
        <AutoTextarea
          className={styles.textarea}
          value={link.history ?? ''}
          placeholder="How did it start? What happened between them?"
          onChange={(history) => edit('Relationship history', { history }, 'history')}
        />
      </label>
      <div className={styles.fieldRow}>
        <label className={styles.field}>
          <span>Current status</span>
          <select
            className={styles.input}
            value={link.status ?? ''}
            onChange={(e) => edit('Relationship status', { status: e.target.value })}
          >
            <option value="">—</option>
            {RELATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Strength {link.strength !== undefined ? `· ${link.strength}%` : ''}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={link.strength ?? 50}
            aria-label="Strength"
            className={styles.range}
            onChange={(e) =>
              edit('Relationship strength', { strength: Number(e.target.value) }, 'strength')
            }
          />
        </label>
      </div>
      <label className={styles.field}>
        <span>Notes</span>
        <AutoTextarea
          className={styles.textarea}
          value={link.notes ?? ''}
          placeholder="Anything else to remember"
          onChange={(notes) => edit('Relationship notes', { notes }, 'notes')}
        />
      </label>
      <Button
        variant="secondary"
        onClick={() => {
          perform('Remove relationship', (_ctx, d) => removeLink(d!, link.id))
          onClose()
          toast('Relationship removed', { action: { label: 'Undo', run: () => undo() } })
        }}
      >
        <Trash2 size={14} aria-hidden="true" /> Remove relationship
      </Button>
    </div>
  )
}
