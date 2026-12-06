import { ArrowRight, BookOpen, ChevronDown, Copy, FileText, Plus, Search } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../../core/doc'
import { readText } from '../../core/mentions'
import { dateSort, dueDay, fieldByKey, isDone } from '../../core/fields'
import { dayNumber, relativeDay } from '../../core/realDates'
import type { Entity, EntityType, WritingDoc } from '../../core/model/types'
import { createProject, updateSpace } from '../../core/ops'
import { SPACE_KIND_INFO } from '../../core/presets'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Menu } from '../../ui/Menu'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { ImageSlot, StoredImage, TintedCover } from '../../ui/ImageSlot'
import { Panel } from '../../ui/Panel'
import { displayValue, initials } from '../entries/display'
import { DoneToggle } from '../entries/layouts/ChecklistLayout'
import { catStyle } from '../entries/parts'
import { useCreateEntry } from '../entries/useCreateEntry'
import { usePalette } from '../palette/CommandPalette'
import { NewDocumentDialog } from '../writing/WritingHome'
import { titleOf } from '../../core/manuscript'
import { WritingSummary } from './WritingSummary'
import { ImportStoryButton } from '../planner/ImportStory'
import styles from './SpaceHome.module.css'
import { storiesOf } from '../../core/projectLinks'

/**
 * A story world's main button: straight to its story (one story), a list of
 * its stories (several, most recently worked on first), or "Start a story".
 */
function StoriesButton({ doc }: { doc: SpaceDoc }) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const base = `/space/${doc.space.id}`
  const stories = storiesOf(doc).sort((a, b) => b.updatedAt - a.updatedAt)

  if (stories.length === 0) {
    return (
      <Button
        variant="primary"
        onClick={() => {
          const r = perform('New story', (ctx, d) =>
            createProject(d!, { title: 'Untitled story', kind: 'novel' }, ctx),
          )
          if (r) navigate(`${base}/story/${r.project.id}`)
        }}
      >
        <Plus size={16} aria-hidden="true" /> Start a story
      </Button>
    )
  }
  if (stories.length === 1) {
    const s = stories[0]!
    return (
      <Button variant="primary" onClick={() => navigate(`${base}/story/${s.id}`)}>
        <BookOpen size={16} aria-hidden="true" /> Go to {s.title || 'your story'}
      </Button>
    )
  }
  return (
    <Menu
      trigger={
        <Button variant="primary">
          <BookOpen size={16} aria-hidden="true" /> Your stories
          <ChevronDown size={14} aria-hidden="true" />
        </Button>
      }
      items={stories.map((s) => ({
        label: s.title || 'Untitled story',
        onSelect: () => navigate(`${base}/story/${s.id}`),
      }))}
    />
  )
}

type Activity =
  | { kind: 'entry'; at: number; entry: Entity }
  | { kind: 'document'; at: number; document: WritingDoc }

/** A space's home: what's here, what changed, and the quickest ways to add more. */
export function SpaceHome() {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const openPalette = usePalette((s) => s.setOpen)
  const createEntry = useCreateEntry()
  const [newDocument, setNewDocument] = useState(false)

  const { counts, recent, live, documents } = useMemo(() => {
    const live = liveEntities(doc)
    const counts = new Map<string, number>()
    for (const e of live) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1)
    const documents = Object.values(doc.documents).filter(
      (d) => d.deletedAt === undefined && d.role === 'document' && !d.template,
    )
    // Entries and writing together, newest first (audit L4).
    const recent: Activity[] = [
      ...live.map((e) => ({ kind: 'entry' as const, at: e.updatedAt, entry: e })),
      ...documents.map((d) => ({ kind: 'document' as const, at: d.updatedAt, document: d })),
    ]
      .sort((a, b) => b.at - a.at)
      .slice(0, 6)
    return { counts, recent, live, documents }
  }, [doc])

  const types = entityTypesInOrder(doc)
  const info = SPACE_KIND_INFO[doc.space.kind]
  const base = `/space/${doc.space.id}`
  // Quick create: the types you use most, then the rest in their usual order.
  const quick = [...types]
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.order - b.order)
    .slice(0, 5)
  const lastEdit = recent[0]?.at ?? doc.space.updatedAt

  return (
    <>
      {doc.space.copyOf && <CopyNotice doc={doc} />}
      <div className={styles.dashboard}>
        {/* ---------- Banner ---------- */}
        <ImageSlot
          className={styles.hero}
          spaceId={doc.space.id}
          imageId={doc.space.coverImageId}
          label={`cover for ${doc.space.title}`}
          maxSize={1800}
          onChange={(coverImageId) =>
            perform(coverImageId ? 'Change cover' : 'Remove cover', (ctx) =>
              updateSpace(doc.space, { coverImageId }, ctx),
            )
          }
          // A plain tint until a cover is added: the kind's thin line icon here read as a glitch (P5).
          placeholder={<TintedCover color={doc.space.color} />}
        />
        <div className={styles.heroText}>
          <p className={styles.kind}>{info.label}</p>
          <h1 className={styles.title}>
            <SpaceTitle doc={doc} />
          </h1>
          <p className={styles.sub}>
            {plural(live.length, 'entry', 'entries')}
            {documents.length > 0 && ` · ${plural(documents.length, 'document')}`} · last edited{' '}
            {timeAgo(lastEdit)}
          </p>
          <div className={styles.heroActions}>
            {doc.space.kind === 'story' ? (
              <>
                <StoriesButton doc={doc} />
                <ImportStoryButton />
              </>
            ) : (
              quick[0] && (
                <Button
                  variant="primary"
                  onClick={() => createEntry(doc.space.id, quick[0]!.id, quick[0]!.name)}
                >
                  <Plus size={16} aria-hidden="true" /> New {quick[0].name.toLowerCase()}
                </Button>
              )
            )}
            <Button variant="secondary" onClick={() => openPalette(true)}>
              <Search size={15} aria-hidden="true" /> Search
            </Button>
          </div>
        </div>

        {/* ---------- Quick create ---------- */}
        <Panel title="Quick create" className={styles.quick}>
          <ul className={styles.quickList}>
            <li>
              <button
                type="button"
                className={styles.quickItem}
                onClick={() => setNewDocument(true)}
              >
                <FileText size={16} aria-hidden="true" />
                New document
              </button>
            </li>
            {quick.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={styles.quickItem}
                  style={catStyle(t.color)}
                  onClick={() => createEntry(doc.space.id, t.id, t.name)}
                >
                  <EntityIcon name={t.icon} size={16} />
                  New {t.name.toLowerCase()}
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <NewDocumentDialog open={newDocument} onOpenChange={setNewDocument} />

        <WritingSummary doc={doc} />

        {/* ---------- Collections ---------- */}
        <section className={styles.collections} aria-labelledby="collections-title">
          <header className={styles.sectionHeader}>
            <h2 id="collections-title">Collections</h2>
          </header>
          <ul className={styles.collectionGrid}>
            {types.map((t) => (
              <CollectionCard
                key={t.id}
                doc={doc}
                type={t}
                count={counts.get(t.id) ?? 0}
                to={`${base}/type/${t.id}`}
              />
            ))}
          </ul>
        </section>

        {/* ---------- Activity & what matters next ---------- */}
        <Panel title="Recent activity" className={styles.activity}>
          {recent.length === 0 ? (
            <p className={styles.muted}>Nothing yet. Everything you add or edit shows up here.</p>
          ) : (
            <ul className={styles.rows}>
              {recent.map((a) => {
                if (a.kind === 'document') {
                  const d = a.document
                  const title = titleOf(doc, d) || 'Untitled'
                  const created = d.updatedAt - d.createdAt < 2000
                  return (
                    <li key={d.id}>
                      <Link to={`${base}/write/${d.id}`} className={styles.row}>
                        <span className={styles.rowIcon}>
                          <FileText size={14} />
                        </span>
                        <span
                          className={styles.rowText}
                          title={`${created ? 'Started' : 'Wrote in'} ${title}`}
                        >
                          {created ? 'Started' : 'Wrote in'} <strong>{title}</strong>
                        </span>
                        <span className={styles.rowMeta}>{timeAgo(d.updatedAt)}</span>
                      </Link>
                    </li>
                  )
                }
                const e = a.entry
                const t = doc.entityTypes[e.typeId]
                const created = e.updatedAt - e.createdAt < 2000
                return (
                  <li key={e.id}>
                    <Link
                      to={`${base}/entry/${e.id}`}
                      className={styles.row}
                      style={catStyle(t?.color)}
                    >
                      <span className={styles.rowIcon}>
                        <EntityIcon name={t?.icon ?? 'StickyNote'} size={14} />
                      </span>
                      <span
                        className={styles.rowText}
                        title={`${created ? 'Added' : 'Edited'} ${e.title || 'Untitled'}`}
                      >
                        {created ? 'Added' : 'Edited'} <strong>{e.title || 'Untitled'}</strong>
                      </span>
                      <span className={styles.rowMeta}>{timeAgo(e.updatedAt)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <FocusPanel doc={doc} live={live} base={base} />
        <NotesPanel doc={doc} live={live} base={base} />
      </div>
    </>
  )
}

function CollectionCard({
  doc,
  type,
  count,
  to,
}: {
  doc: SpaceDoc
  type: EntityType
  count: number
  to: string
}) {
  // The newest entry with a picture lends the collection its cover.
  const withImage = liveEntities(doc)
    .filter((e) => e.typeId === type.id && e.imageIds[0])
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]
  return (
    <li>
      <Link to={to} className={styles.card} style={catStyle(type.color)}>
        <div className={styles.cardCover}>
          <StoredImage
            id={withImage?.imageIds[0]}
            alt=""
            className={styles.cardImage}
            fallback={
              <TintedCover color={type.color}>
                <EntityIcon name={type.icon} size={28} strokeWidth={1.5} />
              </TintedCover>
            }
          />
        </div>
        <div className={styles.cardBody}>
          <span className={styles.cardTitle}>{type.pluralName}</span>
          <span className={styles.cardMeta}>
            <span className={styles.dot} aria-hidden="true" />
            {count === 0 ? 'Empty' : plural(count, 'entry', 'entries')}
          </span>
        </div>
      </Link>
    </li>
  )
}

/** Planning: what's due next. Stories: the cast. */
function FocusPanel({ doc, live, base }: { doc: SpaceDoc; live: Entity[]; base: string }) {
  const taskType = Object.values(doc.entityTypes).find(
    (t) => t.presetKey === 'task' && t.deletedAt === undefined,
  )
  if (taskType) {
    const open = live
      .filter((e) => e.typeId === taskType.id && !isDone(e))
      .sort(
        (a, b) =>
          (dueDay(a) ?? Infinity) - (dueDay(b) ?? Infinity) ||
          (dateSort(a, 'due') ?? Infinity) - (dateSort(b, 'due') ?? Infinity) ||
          b.updatedAt - a.updatedAt,
      )
      .slice(0, 6)
    return (
      <Panel
        title="Up next"
        className={styles.focus}
        action={
          <Link to={`${base}/type/${taskType.id}`}>
            All tasks <ArrowRight size={14} aria-hidden="true" />
          </Link>
        }
      >
        {open.length === 0 ? (
          <p className={styles.muted}>Nothing to do. Add a task from Quick create.</p>
        ) : (
          <ul className={styles.rows}>
            {open.map((t) => {
              const day = dueDay(t)
              const due = fieldByKey(t, 'due')
              const late = day !== null && day < dayNumber(new Date())
              return (
                <li key={t.id} className={styles.taskRow}>
                  <DoneToggle entity={t} />
                  <Link
                    to={`${base}/entry/${t.id}`}
                    className={styles.rowText}
                    title={t.title || undefined}
                  >
                    {t.title || 'Untitled'}
                  </Link>
                  {day !== null ? (
                    <span className={styles.rowMeta} data-late={late || undefined}>
                      {relativeDay(day)}
                    </span>
                  ) : (
                    due &&
                    displayValue(due) && <span className={styles.rowMeta}>{displayValue(due)}</span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    )
  }

  const cast = Object.values(doc.entityTypes).find(
    (t) => t.layout === 'profile' && t.deletedAt === undefined,
  )
  if (!cast) return null
  const people = live
    .filter((e) => e.typeId === cast.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8)
  return (
    <Panel
      title={cast.pluralName}
      className={styles.focus}
      action={
        <Link to={`${base}/type/${cast.id}`}>
          View all <ArrowRight size={14} aria-hidden="true" />
        </Link>
      }
    >
      {people.length === 0 ? (
        <p className={styles.muted}>No {cast.pluralName.toLowerCase()} yet.</p>
      ) : (
        <ul className={styles.cast}>
          {people.map((p) => (
            <li key={p.id}>
              <Link
                to={`${base}/entry/${p.id}`}
                className={styles.castItem}
                style={catStyle(cast.color)}
              >
                <span className={styles.avatar}>
                  <StoredImage
                    id={p.imageIds[0]}
                    alt=""
                    className={styles.avatarImage}
                    fallback={<span>{initials(p.title)}</span>}
                  />
                </span>
                <span className={styles.castName} title={p.title || undefined}>
                  {p.title || 'Untitled'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function NotesPanel({ doc, live, base }: { doc: SpaceDoc; live: Entity[]; base: string }) {
  const noteType = Object.values(doc.entityTypes).find(
    (t) => t.presetKey === 'note' && t.deletedAt === undefined,
  )
  if (!noteType) return null
  const notes = live
    .filter((e) => e.typeId === noteType.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 4)
  return (
    <Panel
      title={noteType.pluralName}
      className={styles.notes}
      action={
        <Link to={`${base}/type/${noteType.id}`}>
          View all <ArrowRight size={14} aria-hidden="true" />
        </Link>
      }
    >
      {notes.length === 0 ? (
        <p className={styles.muted}>No notes yet.</p>
      ) : (
        <ul className={styles.rows}>
          {notes.map((n) => {
            const body = n.fields.find((f) => f.key === 'body')
            const preview = body ? displayValue(body) : readText(n.summary)
            return (
              <li key={n.id}>
                <Link to={`${base}/entry/${n.id}`} className={styles.note}>
                  <span className={styles.noteTitle}>{n.title || 'Untitled'}</span>
                  {preview && (
                    <span className={styles.notePreview} title={preview}>
                      {preview}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/** The space's name, renamed in place: click, type, Enter (Escape puts it back). */
function SpaceTitle({ doc }: { doc: SpaceDoc }) {
  const { perform } = useActions()
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const value = draft ?? doc.space.title

  function save() {
    const title = (draft ?? '').replace(/\s+/g, ' ').trim()
    setDraft(null)
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    if (title && title !== doc.space.title) {
      perform('Rename space', (ctx, d) => updateSpace(d!.space, { title }, ctx))
    }
  }

  return (
    // Wraps instead of cutting a long name off (S6): the hidden copy sizes the box.
    <span className={styles.titleWrap} data-value={value}>
      <textarea
        className={styles.titleInput}
        value={value}
        rows={1}
        aria-label="Space name"
        title="Click to rename"
        spellCheck={false}
        onFocus={(e) => {
          setDraft(doc.space.title)
          e.currentTarget.select()
        }}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
          if (e.key === 'Escape') {
            cancelled.current = true
            e.currentTarget.blur()
          }
        }}
      />
    </span>
  )
}

/** A copy of another space says so, until dismissed (S6, D85). */
function CopyNotice({ doc }: { doc: SpaceDoc }) {
  const { perform } = useActions()
  const copy = doc.space.copyOf!
  const when = new Date(copy.at).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
  return (
    <div className={styles.copyNotice} role="note">
      <Copy size={16} aria-hidden="true" />
      <p>
        {copy.how === 'snapshot'
          ? `This is a copy of “${copy.title}” as it was on ${when}, restored from a snapshot.`
          : `This is a copy of “${copy.title}”, made on ${when}.`}{' '}
        The original is unchanged, and changes here don’t touch it.
      </p>
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          perform('Dismiss copy note', (ctx, d) =>
            updateSpace(d!.space, { copyOf: undefined }, ctx),
          )
        }
      >
        Got it
      </Button>
    </div>
  )
}
