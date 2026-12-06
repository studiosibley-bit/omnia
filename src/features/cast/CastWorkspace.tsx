/**
 * The map workspace (D43, D44): a directory you pick from on the left, a live
 * map in the middle that re-forms around whatever you pick, and details on the
 * right — the chosen entry, or the line you clicked, editable in place.
 * Nothing navigates away until you ask to open a full page.
 *
 * Characters, research Topics and planning Projects all open on it; a Scheme
 * (schemes.ts) decides what's on the map and the words and colours used.
 */
import { MentionTextarea } from '../mentions/MentionTextarea'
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
import { bundledFocusLayout, networkLayout } from '../../core/castLayout'
import { categoryOf, setCategories, typeCategories } from '../../core/categories'
import { entitiesOfType, isLive, type SpaceDoc } from '../../core/doc'
import { ancestors, projectProgress } from '../../core/fields'
import { connectionsOf, mentionIndex, viaTasks } from '../../core/graph'
import { plainText, readText } from '../../core/mentions'
import type { Entity, EntityType, ID, Link as LinkRecord } from '../../core/model/types'
import {
  createEntity,
  createLinkedEntity,
  removeLink,
  setFieldByKey,
  updateLink,
} from '../../core/ops'
import {
  connectionRole,
  hierarchyLabel,
  hierarchyRole,
  isHierarchy,
  isMutualKind,
  RELATION_STATUSES,
} from '../../core/relations'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { EntityIcon } from '../../ui/icons'
import { StoredImage } from '../../ui/ImageSlot'
import { MentionLine } from '../mentions/MentionLine'
import { toast } from '../../ui/toast'
import { AddRelationship } from '../entries/AddRelationship'
import {
  AddSubentry,
  hasSubentries,
  RemoveSubentry,
  subentriesOf,
  useRemoveSubentry,
} from '../entries/Subtopics'
import { initials } from '../entries/display'
import { entryPath } from '../entries/parts'
import styles from './cast.module.css'
import { schemeFor, type Scheme } from './schemes'

// Fit the map above the bottom bar (legend + zoom), so it never sits over a
// card (DESIGN-SYSTEM §8).
const FIT = {
  padding: { top: '24px', right: '24px', bottom: '72px', left: '24px' },
  maxZoom: 1,
} as const

const catColor = (scheme: Scheme, cat: string) =>
  `var(--color-cat-${(scheme.categories.find((c) => c.key === cat) ?? scheme.categories.at(-1)!).color})`
/** The colour of a line of this kind. */
const lineColor = (scheme: Scheme, kind: string) => catColor(scheme, scheme.categoryOf(kind))
const typeColor = (doc: SpaceDoc, e: Entity) =>
  `var(--color-cat-${doc.entityTypes[e.typeId]?.color ?? 'violet'})`

/** Lines drawn for @mentions (research & planning) aren't stored links. */
const MENTION = 'mention:'
const isMention = (id: string) => id.startsWith(MENTION)
/** Lines to a project from what's connected to its tasks (viaTasks). */
const isVia = (id: string) => id.startsWith('via:')

type Mode = 'focus' | 'network'

interface Actions {
  select: (id: ID) => void
  selectLink: (id: ID) => void
  open: (id: ID) => void
}
const ActionsContext = createContext<Actions | null>(null)
const SchemeContext = createContext<Scheme | null>(null)

export default function CastWorkspace({ type }: { type: EntityType }) {
  const doc = useWorkspace((s) => s.doc)!
  const scheme = useMemo(() => schemeFor(doc, type), [doc, type])
  if (!scheme) return null
  return (
    <ReactFlowProvider>
      <SchemeContext.Provider value={scheme}>
        {/* A fresh workspace per list: mode and filters never carry over between spaces. */}
        <Workspace key={type.id} type={type} scheme={scheme} />
      </SchemeContext.Provider>
    </ReactFlowProvider>
  )
}

function Workspace({ type, scheme }: { type: EntityType; scheme: Scheme }) {
  const doc = useWorkspace((s) => s.doc)!
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // Everyone on the map (characters; or topics, sources, notes…).
  const characters = useMemo(
    () => scheme.memberTypes.flatMap((t) => entitiesOfType(doc, t.id)),
    [doc, scheme.memberTypes],
  )
  const ids = useMemo(() => new Set(characters.map((c) => c.id)), [characters])
  // What the directory lists and the map centres on: this page's own type
  // (characters; topics; projects). Everything else appears only as what's
  // connected to one of them.
  const homes = useMemo(() => characters.filter((c) => c.typeId === type.id), [characters, type.id])
  const homeIds = useMemo(() => new Set(homes.map((c) => c.id)), [homes])

  const who = params.get('who')
  const selectedId = who && homeIds.has(who) ? who : null
  // Something connected to it, shown on the right without re-centring the map.
  const item = params.get('item')
  const itemId = item && ids.has(item) && !homeIds.has(item) ? item : null
  const linkId = params.get('link')
  const link = linkId && doc.links[linkId] && isLive(doc.links[linkId]!) ? doc.links[linkId]! : null
  const [mode, setMode] = useState<Mode>('focus')
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())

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

  // Start on something so the map is never blank: the first main character,
  // or the most recently edited topic / project.
  useEffect(() => {
    if (!selectedId && homes.length > 0) {
      const cats = typeCategories(type)
      const first =
        scheme.kind === 'cast'
          ? [...homes].sort((a, b) => rank(cats, a) - rank(cats, b))[0]!
          : [...homes].sort((a, b) => b.updatedAt - a.updatedAt)[0]!
      set({ who: first.id })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, homes.length])

  const select = (id: ID) =>
    homeIds.has(id) ? set({ who: id, link: null, item: null }) : set({ item: id, link: null })
  const actions: Actions = {
    select,
    // A mention line isn't a stored link: show the entry that does the mentioning.
    // So is a line through a task: show the entry on the far end.
    selectLink: (id) =>
      isMention(id) || isVia(id) ? select(id.split(':')[1]!) : set({ link: id }),
    open: (id) => navigate(entryPath(doc, id)),
  }

  return (
    <ActionsContext.Provider value={actions}>
      <div className={styles.shell}>
        {/* The page's heading, for screen readers (D96). */}
        <h1 className="visually-hidden">{type.pluralName}</h1>
        <div className={styles.workspace}>
          <Directory doc={doc} type={type} characters={homes} selectedId={selectedId} />
          <MapPane
            doc={doc}
            characters={characters}
            ids={ids}
            homeIds={homeIds}
            itemId={itemId}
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
            ) : itemId ? (
              <EntryDetails
                doc={doc}
                entity={doc.entities[itemId]!}
                ids={ids}
                back={
                  selectedId
                    ? { title: doc.entities[selectedId]!.title, go: () => set({ item: null }) }
                    : undefined
                }
              />
            ) : selectedId ? (
              <EntryDetails doc={doc} entity={doc.entities[selectedId]!} ids={ids} />
            ) : (
              <p className={styles.muted}>{scheme.words.empty}</p>
            )}
          </aside>
        </div>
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
  const scheme = useContext(SchemeContext)!
  const { perform } = useActions()
  const cast = scheme.kind === 'cast'
  // Characters are grouped by their category (role); a research or planning
  // map's directory by type (Topics, Sources, Notes…).
  const categories = cast ? typeCategories(type) : []
  const [tab, setTab] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)

  const uncategorised = characters.filter((c) => !categories.includes(categoryOf(c)))
  // Only characters have tabs (their categories); topics and projects are one list.
  const tabs = cast ? castTabs() : []
  function castTabs() {
    return [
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
  }
  const q = query.trim().toLowerCase()
  const list = characters
    .filter((c) =>
      tab === 'all'
        ? true
        : !cast
          ? c.typeId === tab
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
    .sort((a, b) =>
      cast
        ? rank(categories, a) - rank(categories, b) ||
          a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true })
        : b.updatedAt - a.updatedAt,
    )

  // What "Add" makes: the open tab's type, or the page's own type.
  const addType = !cast && tab !== 'all' ? (doc.entityTypes[tab] ?? type) : type

  function add() {
    const title = draft.trim()
    if (!title) return
    const r = perform(`New ${addType.name.toLowerCase()}`, (ctx, d) => {
      const made = createEntity(d!, { typeId: addType.id, title }, ctx)
      if (!cast || tab === 'all' || tab === '') return made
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
          <Plus size={14} aria-hidden="true" /> New {addType.name.toLowerCase()}
        </Button>
      </header>
      {tabs.length > 0 && (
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
      )}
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
        {cast && (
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
        )}
      </div>
      {adding && (
        <div className={styles.addRow}>
          <Plus size={14} aria-hidden="true" />
          <MentionLine
            autoFocus
            value={draft}
            onChange={setDraft}
            onEnter={add}
            onBlur={() => !draft.trim() && setAdding(false)}
            onKeyDown={(e) => e.key === 'Escape' && (setDraft(''), setAdding(false))}
            placeholder={
              cast
                ? `Name${tab !== 'all' && tab ? ` (${tab})` : ''} — Enter to add`
                : `New ${addType.name.toLowerCase()} — Enter to add`
            }
            aria-label={`New ${addType.name.toLowerCase()}`}
          />
        </div>
      )}
      <ul className={styles.list}>
        {list.map((c) => {
          // Characters show their category; every topic/project is the same type.
          const cat = cast ? categoryOf(c) : ''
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
                  {cat && (
                    <span className={styles.roleChip} style={chipStyle(doc, c, cast)}>
                      {cat}
                    </span>
                  )}
                  {c.summary && (
                    <span className={styles.itemSummary} title={readText(c.summary)}>
                      {readText(c.summary)}
                    </span>
                  )}
                </span>
                <Link
                  to={entryPath(doc, c.id)}
                  className={styles.itemOpen}
                  aria-label={`Open ${c.title || 'profile'}`}
                  title={scheme.words.open}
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
              ? cast
                ? `No one yet — “New ${addType.name.toLowerCase()}” creates someone with just a name.`
                : `No ${type.pluralName.toLowerCase()} yet — “New ${addType.name.toLowerCase()}” creates one with just a name.`
              : cast
                ? 'No one matches.'
                : 'Nothing matches.'}
          </li>
        )}
      </ul>
      <Link to="?view=cards" className={styles.cardsLink}>
        <LayoutGrid size={14} aria-hidden="true" /> See {type.pluralName.toLowerCase()} as a list
      </Link>
      {cast && (
        <CategoriesDialog
          open={editing}
          onOpenChange={setEditing}
          doc={doc}
          type={type}
          categories={categories}
        />
      )}
    </section>
  )
}

function rank(categories: string[], e: Entity) {
  const i = categories.indexOf(categoryOf(e))
  return i === -1 ? categories.length : i
}

/** A type's colour on a chip or portrait (topics teal, sources blue…); characters keep the accent. */
function chipStyle(doc: SpaceDoc, e: Entity, cast: boolean): CSSProperties | undefined {
  return cast ? undefined : ({ '--cat': typeColor(doc, e) } as CSSProperties)
}

function Portrait({ entity, className }: { entity: Entity; className?: string }) {
  const scheme = useContext(SchemeContext)
  const doc = useWorkspace((s) => s.doc)!
  const cast = !scheme || scheme.kind === 'cast'
  const type = doc.entityTypes[entity.typeId]
  return (
    <span className={className} aria-hidden="true" style={chipStyle(doc, entity, cast)}>
      <StoredImage
        id={entity.imageIds[0]}
        alt=""
        fallback={
          cast ? (
            <span className={styles.initials}>{initials(entity.title)}</span>
          ) : (
            <EntityIcon name={type?.icon ?? 'StickyNote'} size={18} />
          )
        }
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
  /** Shown on the right (something connected to the centre). */
  picked?: boolean
  tint: string | null
}
type CardNode = Node<CardData, 'person'>
interface LineData extends Record<string, unknown> {
  label: string
  color: string
  selected: boolean
  dashed?: boolean
  /** A bundle's shared line: its label centres the map on the middle entry. */
  trunk?: boolean
}
type LineEdge = Edge<LineData, 'tie'>

const nodeTypes = { person: memo(PersonNode), bundle: memo(BundleNode) }
const edgeTypes = { tie: TieEdge }

/**
 * Several entries joined to the centre for the same reason, in one box (one
 * line to it). Each row is clickable on its own.
 */
function BundleNode({ data }: NodeProps) {
  const { members, color, pickedId, cast } = data as unknown as {
    members: Entity[]
    color: string
    pickedId: ID | null
    cast: boolean
  }
  const actions = useContext(ActionsContext)!
  const doc = useWorkspace((s) => s.doc)!
  return (
    <div className={styles.bundle} style={{ '--tint': color } as CSSProperties}>
      <Handle
        type="target"
        position={Position.Top}
        className={styles.handle}
        isConnectable={false}
      />
      <ul>
        {members.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="nodrag"
              data-picked={e.id === pickedId || undefined}
              title={e.title}
              onClick={(ev) => {
                ev.stopPropagation()
                actions.select(e.id)
              }}
              onDoubleClick={(ev) => {
                ev.stopPropagation()
                actions.open(e.id)
              }}
            >
              <Portrait entity={e} className={styles.bundlePortrait} />
              <span className={styles.nodeText}>
                <span className={styles.nodeName}>{e.title || 'Untitled'}</span>
                <span className={styles.roleChip} style={chipStyle(doc, e, cast)}>
                  {cast
                    ? categoryOf(e) || doc.entityTypes[e.typeId]?.name
                    : doc.entityTypes[e.typeId]?.name}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Handle
        type="source"
        position={Position.Bottom}
        className={styles.handle}
        isConnectable={false}
      />
    </div>
  )
}

function MapPane({
  doc,
  characters,
  ids,
  homeIds,
  itemId,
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
  homeIds: ReadonlySet<ID>
  itemId: ID | null
  selectedId: ID | null
  linkId: ID | null
  mode: Mode
  onMode: (m: Mode) => void
  hidden: ReadonlySet<string>
  onToggle: (c: string) => void
}) {
  const actions = useContext(ActionsContext)!
  const scheme = useContext(SchemeContext)!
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

  // Lines between two members, by category — stored links, plus @mentions
  // where the scheme draws them (and no link already joins the pair).
  const ties = useMemo(() => {
    const stored = Object.values(doc.links).filter(
      (l) => isLive(l) && ids.has(l.fromId) && ids.has(l.toId) && l.fromId !== l.toId,
    )
    if (!scheme.mentions) return stored
    const joined = new Set(
      stored.flatMap((l) => [`${l.fromId}|${l.toId}`, `${l.toId}|${l.fromId}`]),
    )
    const mentions: LinkRecord[] = []
    for (const [toId, by] of mentionIndex(doc)) {
      if (!ids.has(toId)) continue
      for (const from of by) {
        if (!ids.has(from.id) || joined.has(`${from.id}|${toId}`)) continue
        joined.add(`${from.id}|${toId}`).add(`${toId}|${from.id}`)
        mentions.push({
          id: `${MENTION}${from.id}:${toId}`,
          createdAt: 0,
          updatedAt: 0,
          spaceId: doc.space.id,
          fromId: from.id,
          toId,
          kind: 'mentions',
          directed: true,
          notes: '',
        })
      }
    }
    // Planning: what's connected to a project's tasks joins the project.
    const via = scheme.tasksType
      ? [...homeIds].flatMap((p) =>
          viaTasks(doc, p, scheme.tasksType!.id)
            .filter((c) => ids.has(c.other.id))
            .map((c) => c.link),
        )
      : []
    return [...stored, ...mentions, ...via]
  }, [doc, ids, homeIds, scheme.mentions, scheme.tasksType])
  const shownTies = useMemo(
    () => ties.filter((l) => !hidden.has(scheme.categoryOf(l.kind))),
    [ties, hidden, scheme],
  )
  const usedCats = new Set(ties.map((l) => scheme.categoryOf(l.kind)))

  // The map's shape (height ÷ width), rounded so small resizes don't re-lay it out.
  const canvasRef = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(0.7)
  useEffect(() => {
    const el = canvasRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let frame = 0
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect
      // Next frame, so re-laying out doesn't feed back into this same resize
      // ("ResizeObserver loop" warning).
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (width > 0 && height > 0) setAspect(Math.round((height / width) * 5) / 5)
      })
    })
    ro.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [])

  const layoutCache = useRef(new Map<string, Map<ID, { x: number; y: number }>>())
  const { nodes, edges } = useMemo(() => {
    const typeOf = (id: ID) => doc.entities[id]?.typeId
    const typeName = (id: ID) => doc.entityTypes[typeOf(id) ?? '']?.name ?? ''
    // "Part of" between two of the same kind reads as the hierarchy it is.
    // Read from the selected one: on the parent it's "parent topic of", on
    // the sub-topic (or anywhere else) "sub-topic of".
    const labelOf = (l: LinkRecord) =>
      isHierarchy(l.kind, typeOf(l.fromId) === typeOf(l.toId))
        ? hierarchyLabel(typeName(l.fromId), l.toId === selectedId)
        : l.kind
    let visible: ID[]
    let visibleTies: LinkRecord[]
    let positions: Map<ID, { x: number; y: number }>
    const catToCenter = new Map<ID, string>()
    // Same-reason neighbours share one box and one line (focus view only).
    const bundles: Array<{
      key: string
      kind: string
      label: string
      links: LinkRecord[]
      members: ID[]
    }> = []
    if (mode === 'focus' && selectedId) {
      visibleTies = shownTies.filter((l) => l.fromId === selectedId || l.toId === selectedId)
      for (const l of visibleTies) {
        catToCenter.set(l.fromId === selectedId ? l.toId : l.fromId, scheme.categoryOf(l.kind))
      }
      // The reason, as seen from the centre: the words, and which way it points.
      const byReason = new Map<string, LinkRecord[]>()
      for (const l of visibleTies) {
        const way = !l.directed ? '' : l.fromId === selectedId ? '>' : '<'
        const key = `${l.kind.trim().toLowerCase()}${way}`
        byReason.set(key, [...(byReason.get(key) ?? []), l])
      }
      const otherEnd = (l: LinkRecord) => (l.fromId === selectedId ? l.toId : l.fromId)
      const placed = new Set<ID>()
      const singles: ID[] = []
      const slots: Array<{ key: string; size: number }> = []
      for (const [key, links] of byReason) {
        const members = [...new Set(links.map(otherEnd))].filter((id) => !placed.has(id))
        if (members.length === 0) continue
        members.forEach((id) => placed.add(id))
        if (members.length > 1) {
          const l0 = links[0]!
          const label = isHierarchy(l0.kind, typeOf(l0.fromId) === typeOf(l0.toId))
            ? `${hierarchyRole(l0.fromId === selectedId ? 'out' : 'in', typeName(selectedId))}s`
            : l0.kind
          bundles.push({ key: `bundle:${key}`, kind: l0.kind, label, links, members })
          slots.push({ key: `bundle:${key}`, size: members.length })
        } else {
          singles.push(members[0]!)
          slots.push({ key: members[0]!, size: 1 })
        }
      }
      positions = bundledFocusLayout(selectedId, slots, aspect)
      visible = [selectedId, ...singles]
    } else {
      // Every topic/project, plus what's connected to them (a source, a
      // person…); things connected to nothing on the page stay off.
      const near = new Set(homeIds)
      for (const l of shownTies) {
        if (homeIds.has(l.fromId)) near.add(l.toId)
        if (homeIds.has(l.toId)) near.add(l.fromId)
      }
      visible = characters.map((c) => c.id).filter((id) => near.has(id))
      visibleTies = shownTies.filter((l) => near.has(l.fromId) && near.has(l.toId))
      // The force layout is the slow part with a big cast: work it out once per
      // set of people and ties, not on every selection or card measurement.
      const pairs = visibleTies.map((l) => [l.fromId, l.toId] as [ID, ID])
      const key = `${selectedId}|${visible.join(',')}|${pairs.map((p) => p.join('-')).join(',')}`
      const cached = layoutCache.current.get(key)
      positions = cached ?? networkLayout(visible, pairs, selectedId)
      if (!cached) {
        if (layoutCache.current.size > 8) layoutCache.current.clear()
        layoutCache.current.set(key, positions)
      }
    }
    const nodes: CardNode[] = visible.map((id) => {
      const p = positions.get(id) ?? { x: 0, y: 0 }
      const center = id === selectedId
      const cat = catToCenter.get(id)
      // Beside the centre: is this its parent or one of its sub-topics?
      const tie =
        mode === 'focus' && selectedId && !center
          ? visibleTies.find(
              (l) =>
                (l.fromId === id && l.toId === selectedId) ||
                (l.toId === id && l.fromId === selectedId),
            )
          : undefined
      const rank =
        tie && isHierarchy(tie.kind, typeOf(id) === typeOf(selectedId!))
          ? hierarchyRole(tie.fromId === id ? 'in' : 'out', typeName(id))
          : null
      return {
        id,
        type: 'person',
        position: moved.get(id) ?? { x: p.x - (center ? 95 : 85), y: p.y - (center ? 70 : 32) },
        ...(sizes.get(id) ? { measured: sizes.get(id) } : { initialWidth: 170, initialHeight: 64 }),
        draggable: true,
        data: {
          entity: doc.entities[id]!,
          category: rank
            ? rank[0]!.toUpperCase() + rank.slice(1)
            : scheme.kind === 'cast'
              ? categoryOf(doc.entities[id]!)
              : (doc.entityTypes[doc.entities[id]!.typeId]?.name ?? ''),
          center,
          picked: id === itemId,
          tint: cat ? catColor(scheme, cat) : null,
        },
      }
    })
    // One box per bundle, listing everyone in it.
    const boxNodes: CardNode[] = bundles.map((b) => {
      const p = positions.get(b.key) ?? { x: 0, y: 0 }
      const h = sizes.get(b.key)?.height ?? 36 + b.members.length * 52
      return {
        id: b.key,
        type: 'bundle',
        position: moved.get(b.key) ?? { x: p.x - 90, y: p.y - h / 2 },
        ...(sizes.get(b.key)
          ? { measured: sizes.get(b.key) }
          : { initialWidth: 180, initialHeight: h }),
        draggable: true,
        selectable: false,
        data: {
          members: b.members.map((id) => doc.entities[id]!),
          color: lineColor(scheme, b.kind),
          pickedId: itemId,
          cast: scheme.kind === 'cast',
        },
      } as unknown as CardNode
    })
    const bundled = new Set(bundles.flatMap((b) => b.links.map((l) => l.id)))
    const crowded = mode === 'network' && visibleTies.length > 120
    const edges: LineEdge[] = [
      // The one line to a box, labelled with the shared reason.
      ...bundles.map((b) => ({
        id: `trunk:${b.key}`,
        source: selectedId!,
        target: b.key,
        type: 'tie' as const,
        data: {
          label: b.label,
          color: lineColor(scheme, b.kind),
          selected: b.links.some((l) => l.id === linkId),
          dashed: b.links.every((l) => isMention(l.id)),
          trunk: true,
        },
      })),
      ...visibleTies
        .filter((l) => !bundled.has(l.id))
        .map((l) => ({
          id: l.id,
          source: l.fromId,
          target: l.toId,
          type: 'tie' as const,
          data: {
            // A big network can't show every label legibly (they'd pile up):
            // only the selected one's lines, and the line you picked, say theirs.
            label:
              crowded && l.id !== linkId && l.fromId !== selectedId && l.toId !== selectedId
                ? ''
                : labelOf(l),
            color: lineColor(scheme, l.kind),
            selected: l.id === linkId,
            dashed: isMention(l.id),
          },
        })),
    ]
    return { nodes: [...nodes, ...boxNodes], edges }
  }, [
    mode,
    selectedId,
    shownTies,
    characters,
    doc.entities,
    doc.entityTypes,
    linkId,
    moved,
    sizes,
    aspect,
    scheme,
    homeIds,
    itemId,
  ])

  // Re-frame whenever the picture changes shape.
  useEffect(() => {
    const t = setTimeout(() => flow.fitView({ ...FIT, duration: 300 }), 30)
    return () => clearTimeout(t)
  }, [flow, mode, selectedId, nodes.length, aspect])

  return (
    <section className={styles.mapPane} aria-label={scheme.words.map}>
      <header className={styles.mapHead}>
        <h2>{scheme.words.map}</h2>
        <div className={styles.modes} role="radiogroup" aria-label="Show">
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'focus'}
            onClick={() => onMode('focus')}
          >
            {scheme.words.focus}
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
          onNodeClick={(_e, n) => (n.type as string) !== 'bundle' && actions.select(n.id)}
          onNodeDoubleClick={(_e, n) => (n.type as string) !== 'bundle' && actions.open(n.id)}
          onEdgeClick={(_e, e) =>
            e.data?.trunk ? actions.select(e.source) : actions.selectLink(e.id)
          }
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
          <div className={styles.legend} aria-label={`${scheme.words.tieTitle} types`}>
            {scheme.categories
              .filter((c) => usedCats.has(c.key))
              .map((c) => (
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
            {mode !== 'focus'
              ? scheme.words.noNetwork
              : scheme.words.onlyTasks && projectProgress(doc, selectedId).total > 0
                ? scheme.words.onlyTasks
                : scheme.words.noTies}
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
  const { entity, category, center, tint, picked } = data
  const doc = useWorkspace((s) => s.doc)!
  const scheme = useContext(SchemeContext)
  const cast = !scheme || scheme.kind === 'cast'
  return (
    <div
      className={styles.node}
      data-center={center || undefined}
      data-picked={picked || undefined}
      style={tint ? ({ '--tint': tint } as CSSProperties) : undefined}
      title={
        center
          ? 'Double-click to open its full page'
          : cast || scheme?.home.id === entity.typeId
            ? 'Click to centre the map on it'
            : 'Click to see it on the right'
      }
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
        {category && (
          <span className={styles.roleChip} style={chipStyle(doc, entity, cast)}>
            {category}
          </span>
        )}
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
        style={{
          stroke: data.color,
          strokeWidth: data.selected ? 3.5 : 2,
          ...(data.dashed ? { strokeDasharray: '5 5' } : {}),
        }}
      />
      {data.label && (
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
            // A bundle's label shows the middle entry, where the bundle is listed.
            onClick={() => (data.trunk ? actions.select(source) : actions.selectLink(id))}
          >
            {data.label}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Details on the right                                                */
/* ------------------------------------------------------------------ */

function EntryDetails({
  doc,
  entity,
  ids,
  back,
}: {
  doc: SpaceDoc
  entity: Entity
  ids: ReadonlySet<ID>
  /** Showing something connected to the centre: the way back to it. */
  back?: { title: string; go: () => void }
}) {
  const actions = useContext(ActionsContext)!
  const scheme = useContext(SchemeContext)!
  const cast = scheme.kind === 'cast'
  const tasksType = scheme.tasksType
  const all = [
    ...connectionsOf(doc, entity.id),
    ...(tasksType && entity.typeId === scheme.home.id
      ? viaTasks(doc, entity.id, tasksType.id)
      : []),
  ]
  // Topics: sub-topics get their own section (and the parent is the path
  // above the name), so they aren't repeated under Connections.
  const subs =
    !cast && entity.typeId === scheme.home.id && hasSubentries(doc, entity)
      ? subentriesOf(doc, entity)
      : null
  const ties = all.filter(
    (c) =>
      ids.has(c.other.id) && !(subs && isHierarchy(c.link.kind, c.other.typeId === entity.typeId)),
  )
  // A project's tasks are listed below, not counted as "other" connections.
  const others = all.filter(
    (c) => !ids.has(c.other.id) && !(tasksType && c.other.typeId === tasksType.id),
  )
  // Where it sits: Zoo Animals › Zebras (topics, places…).
  const path = cast ? [] : ancestors(doc, entity.id).filter((a) => a.typeId === entity.typeId)
  const typeLabel = doc.entityTypes[entity.typeId]?.name ?? ''
  const chip = cast
    ? categoryOf(entity)
    : path.length > 0
      ? `Sub-${typeLabel.toLowerCase()}`
      : typeLabel
  // Entries that @mention this one, and that it mentions (research & planning).
  const mentions = scheme.mentions
    ? [
        ...(mentionIndex(doc).get(entity.id) ?? []),
        ...[...mentionIndex(doc)]
          .filter(([, by]) => by.some((e) => e.id === entity.id))
          .map(([id]) => doc.entities[id]!),
      ].filter(
        (e, i, list) =>
          e &&
          ids.has(e.id) &&
          list.findIndex((x) => x.id === e.id) === i &&
          !ties.some((t) => t.other.id === e.id),
      )
    : []
  return (
    <div className={styles.detailBody}>
      {back && (
        <button
          type="button"
          className={styles.backLink}
          onClick={back.go}
          title={`Back to ${back.title || 'Untitled'}`}
        >
          ← Back to {back.title || 'Untitled'}
        </button>
      )}
      {(cast || entity.imageIds.length > 0) && (
        <Portrait entity={entity} className={styles.bigPortrait} />
      )}
      {path.length > 0 && (
        <nav className={styles.detailPath} aria-label="Part of">
          {path.map((p) => (
            <button key={p.id} type="button" onClick={() => actions.select(p.id)}>
              {p.title || 'Untitled'}
            </button>
          ))}
          <span aria-hidden="true">›</span>
        </nav>
      )}
      <h2 className={styles.detailTitle}>{entity.title || 'Untitled'}</h2>
      {chip && (
        <span className={styles.roleChip} style={chipStyle(doc, entity, cast)}>
          {chip}
        </span>
      )}
      {entity.summary ? (
        <p className={styles.detailText}>{readText(entity.summary)}</p>
      ) : (
        <p className={styles.muted}>
          No summary yet — add one on {cast ? 'their profile' : 'its page'}.
        </p>
      )}
      <Button variant="primary" onClick={() => actions.open(entity.id)}>
        <ArrowUpRight size={14} aria-hidden="true" /> {scheme.words.open}
      </Button>

      {subs && <SubtopicsSection doc={doc} entity={entity} subs={subs} />}

      {tasksType && entity.typeId === scheme.home.id && (
        <ProjectTasks doc={doc} project={entity} tasksType={tasksType} />
      )}

      <div className={styles.detailSection}>
        <div className={styles.detailHead}>
          <h3>{scheme.words.ties}</h3>
          <AddRelationship doc={doc} entity={entity} />
        </div>
        {ties.length === 0 ? (
          <p className={styles.muted}>
            {cast
              ? 'None yet. “Add” connects them to someone.'
              : 'None yet. “Add” connects it to something.'}
          </p>
        ) : (
          <TieRows
            rows={ties.map(({ link, other, direction }) => ({
              key: link.id,
              name: other.title,
              color: lineColor(scheme, link.kind),
              reason: isHierarchy(link.kind, other.typeId === entity.typeId)
                ? hierarchyRole(direction, doc.entityTypes[entity.typeId]?.name ?? '')
                : connectionRole(
                    link.kind,
                    direction,
                    entity.title,
                    link.directed,
                    !cast &&
                      !(
                        doc.entityTypes[entity.typeId]?.presetKey === 'person' &&
                        doc.entityTypes[other.typeId]?.presetKey === 'person'
                      ),
                  ),
              go: () => actions.selectLink(link.id),
            }))}
          />
        )}
        {mentions.length > 0 && (
          <TieRows
            label="Mentions"
            rows={mentions.map((m) => ({
              key: m.id,
              name: m.title,
              color: lineColor(scheme, 'mentions'),
              reason: 'mention',
              go: () => actions.select(m.id),
            }))}
          />
        )}
        {others.length > 0 && (
          <p className={styles.muted}>
            Also connected to {others.length} other {others.length === 1 ? 'entry' : 'entries'} —
            see the full {cast ? 'profile' : 'page'}.
          </p>
        )}
      </div>
    </div>
  )
}

/** Map details: sub-topics, with "+ Add" and ✕ like Connections. */
function SubtopicsSection({
  doc,
  entity,
  subs,
}: {
  doc: SpaceDoc
  entity: Entity
  subs: Entity[]
}) {
  const actions = useContext(ActionsContext)!
  const scheme = useContext(SchemeContext)!
  const remove = useRemoveSubentry(doc, entity)
  const kind = doc.entityTypes[entity.typeId]?.name.toLowerCase() ?? 'topic'
  return (
    <div className={styles.detailSection}>
      <div className={styles.detailHead}>
        <h3>
          Sub-{kind}s {subs.length > 0 && <span className={styles.count}>{subs.length}</span>}
        </h3>
        <AddSubentry doc={doc} entity={entity} />
      </div>
      {subs.length === 0 ? (
        <p className={styles.muted}>None yet. “Add” chooses {kind}s that sit inside this one.</p>
      ) : (
        <ul className={styles.tieList}>
          {subs.map((t) => (
            <li key={t.id} className={styles.subRow}>
              <button type="button" onClick={() => actions.select(t.id)}>
                <span
                  className={styles.dot}
                  style={{ background: lineColor(scheme, 'part of') }}
                  aria-hidden="true"
                />
                <span className={styles.tieName} title={t.title}>
                  {t.title || 'Untitled'}
                </span>
              </button>
              <RemoveSubentry title={t.title} onClick={() => remove(t)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface TieRow {
  key: string
  name: string
  color: string
  reason: string
  go: () => void
}

/** Connection rows: one per entry, each with its reason (DESIGN-SYSTEM §5). */
function TieRows({ rows, label }: { rows: TieRow[]; label?: string }) {
  const one = (r: TieRow, withReason: boolean) => (
    <li key={r.key}>
      <button type="button" onClick={r.go}>
        <span className={styles.dot} style={{ background: r.color }} aria-hidden="true" />
        <span className={styles.tieName} title={r.name}>
          {r.name}
        </span>
        {withReason && <span className={styles.tieRole}>{r.reason}</span>}
      </button>
    </li>
  )
  return (
    <ul className={styles.tieList} aria-label={label}>
      {rows.map((r) => one(r, true))}
    </ul>
  )
}

/** Planning: the project's own tasks, tickable here, with a quick add. */
function ProjectTasks({
  doc,
  project,
  tasksType,
}: {
  doc: SpaceDoc
  project: Entity
  tasksType: EntityType
}) {
  const { perform } = useActions()
  const [draft, setDraft] = useState('')
  const tasks = connectionsOf(doc, project.id)
    .filter((c) => c.other.typeId === tasksType.id)
    .map((c) => c.other)
    .filter((t, i, list) => list.findIndex((x) => x.id === t.id) === i)
  const done = (t: Entity) => t.fields.find((f) => f.key === 'done')?.value === true
  const open = tasks.filter((t) => !done(t)).length

  function add() {
    const title = draft.trim()
    if (!title) return
    perform(`New ${tasksType.name.toLowerCase()}`, (ctx, d) =>
      createLinkedEntity(
        d!,
        { typeId: tasksType.id, title, key: 'project', toId: project.id },
        ctx,
      ),
    )
    setDraft('')
  }

  return (
    <div className={styles.detailSection}>
      <div className={styles.detailHead}>
        <h3>
          {tasksType.pluralName}{' '}
          {tasks.length > 0 && (
            <span className={styles.count}>
              {open} of {tasks.length} left
            </span>
          )}
        </h3>
      </div>
      {tasks.length > 0 && (
        <ul className={styles.taskList}>
          {[...tasks]
            .sort((a, b) => Number(done(a)) - Number(done(b)))
            .map((t) => (
              <li key={t.id} data-done={done(t) || undefined}>
                <input
                  type="checkbox"
                  checked={done(t)}
                  aria-label={`Done: ${t.title}`}
                  onChange={(e) =>
                    perform(e.target.checked ? 'Tick off task' : 'Untick task', (ctx, d) =>
                      setFieldByKey(
                        d!,
                        t.id,
                        { key: 'done', label: 'Done', kind: 'checkbox' },
                        e.target.checked,
                        ctx,
                      ),
                    )
                  }
                />
                <Link to={entryPath(doc, t.id)} title={t.title}>
                  {t.title || 'Untitled'}
                </Link>
              </li>
            ))}
        </ul>
      )}
      <div className={styles.taskAdd}>
        <Plus size={14} aria-hidden="true" />
        <MentionLine
          value={draft}
          onChange={setDraft}
          onEnter={add}
          placeholder={`Add a ${tasksType.name.toLowerCase()} — Enter to add`}
          aria-label={`New ${tasksType.name.toLowerCase()} in ${project.title}`}
        />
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
  const scheme = useContext(SchemeContext)!
  const cast = scheme.kind === 'cast'
  const w = scheme.words
  const from = doc.entities[link.fromId]
  const to = doc.entities[link.toId]
  const cat =
    scheme.categories.find((c) => c.key === scheme.categoryOf(link.kind)) ??
    scheme.categories.at(-1)!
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
        <span>{w.tieTitle}</span>
        <input
          className={styles.input}
          value={link.kind}
          aria-label={w.tieTitle}
          onChange={(e) =>
            edit(
              `Rename ${w.tie}`,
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
        <MentionTextarea
          className={styles.textarea}
          value={link.description ?? ''}
          placeholder={`What is this ${w.tie}, in a sentence or two?`}
          onChange={(description) => edit(`Describe ${w.tie}`, { description }, 'desc')}
        />
      </label>
      {cast && (
        <>
          <label className={styles.field}>
            <span>History</span>
            <MentionTextarea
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
        </>
      )}
      <label className={styles.field}>
        <span>Notes</span>
        <MentionTextarea
          className={styles.textarea}
          value={link.notes ?? ''}
          placeholder="Anything else to remember"
          onChange={(notes) => edit(`${w.tieTitle} notes`, { notes }, 'notes')}
        />
      </label>
      <Button
        variant="secondary"
        onClick={() => {
          perform(`Remove ${w.tie}`, (_ctx, d) => removeLink(d!, link.id))
          onClose()
          toast(`${w.tieTitle} removed`, { action: { label: 'Undo', run: () => undo() } })
        }}
      >
        <Trash2 size={14} aria-hidden="true" /> Remove {w.tie}
      </Button>
    </div>
  )
}
