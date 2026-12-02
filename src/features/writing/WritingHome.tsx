/**
 * The Writing Studio's home in a space (D67): start a document of any kind,
 * and find the ones you have.
 */
import { FileText, Plus, Search, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { ID, WritingKind } from '../../core/model/types'
import { toPlainText } from '../../core/richText'
import { createDocument, kindInfo, liveDocuments, WRITING_KINDS } from '../../core/writing'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/TextField'
import { KindIcon } from './KindIcon'
import styles from './Writing.module.css'

const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function WritingHome() {
  const doc = useWorkspace((s) => s.doc)!
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const base = `/space/${doc.space.id}`
  const docs = useMemo(
    () => liveDocuments(doc).filter((d) => d.role === 'document' && !d.archived),
    [doc],
  )
  const q = query.trim().toLowerCase()
  const found = q
    ? docs.filter(
        (d) =>
          d.title.toLowerCase().includes(q) || toPlainText(d.content).toLowerCase().includes(q),
      )
    : docs
  const recent = [...found].sort(
    (a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt),
  )

  return (
    <div className={styles.home}>
      <header className={styles.homeHead}>
        <div>
          <h1 className={styles.homeTitle}>Writing</h1>
          <p className={styles.homeLede}>
            Novels, scripts, essays, articles, journals, notes — anything you write, kept here and
            saved as you go.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" /> New document
        </Button>
      </header>

      <label className={styles.homeSearch}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="Search titles and words…"
          aria-label="Search your writing"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {docs.length === 0 ? (
        <div className={styles.homeEmpty}>
          <FileText size={28} aria-hidden="true" />
          <h2>Nothing written here yet</h2>
          <p>Start a document — choose what kind it is, and it’s set up for you.</p>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden="true" /> New document
          </Button>
        </div>
      ) : (
        <ul className={styles.docGrid} aria-label="Documents">
          {recent.map((d) => {
            const info = kindInfo(d.kind)
            const project = d.projectId ? doc.projects[d.projectId] : undefined
            const snippet = toPlainText(d.content).replace(/\s+/g, ' ').trim().slice(0, 140)
            return (
              <li key={d.id}>
                <Link to={`${base}/write/${d.id}`} className={styles.docCard}>
                  <span className={styles.docKind}>
                    <KindIcon kind={d.kind} size={13} aria-hidden="true" /> {info.label}
                    {d.favorite && (
                      <Star size={12} className={styles.starOn} aria-label="Favourite" />
                    )}
                  </span>
                  <span className={styles.docTitle}>{d.title || 'Untitled'}</span>
                  <span className={styles.docSnippet}>{snippet || 'Empty'}</span>
                  <span className={styles.docMeta}>
                    {d.words.toLocaleString()} words · {ago(d.updatedAt)}
                    {project && ` · ${project.title || 'Untitled'}`}
                  </span>
                </Link>
              </li>
            )
          })}
          {found.length === 0 && <p className={styles.homeLede}>Nothing matches “{query}”.</p>}
        </ul>
      )}

      <NewDocumentDialog open={creating} onOpenChange={setCreating} />
    </div>
  )
}

/** Choose a kind (and optionally a project), and start writing. */
export function NewDocumentDialog({
  open,
  onOpenChange,
  projectId: fixedProject,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: ID | null
}) {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<WritingKind>('novel')
  const [projectId, setProjectId] = useState<ID | ''>(fixedProject ?? '')
  const projects = Object.values(doc.projects).filter((p) => !p.deletedAt)

  function submit() {
    const r = perform('New document', (ctx, d) =>
      createDocument(d!, { title: title.trim(), kind, projectId: projectId || null }, ctx),
    )
    if (!r) return
    onOpenChange(false)
    setTitle('')
    navigate(`/space/${doc.space.id}/write/${r.document.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New document"
      description="Each kind comes set up for that sort of writing; you can change its settings any time."
      width="lg"
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Start writing
          </Button>
        </>
      }
    >
      <TextField
        label="Title"
        value={title}
        autoFocus
        maxLength={160}
        placeholder="Untitled"
        onChange={(e) => setTitle(e.target.value)}
      />
      <fieldset className={styles.kinds}>
        <legend className={styles.kindsLegend}>What are you writing?</legend>
        {WRITING_KINDS.map((k) => (
          <label
            key={k.kind}
            className={styles.kindOption}
            data-selected={k.kind === kind || undefined}
          >
            <input
              type="radio"
              name="kind"
              value={k.kind}
              checked={k.kind === kind}
              onChange={() => setKind(k.kind)}
              className="visually-hidden"
            />
            <KindIcon kind={k.kind} size={18} aria-hidden="true" />
            <span className={styles.kindLabel}>{k.label}</span>
            <span className={styles.kindDesc}>{k.description}</span>
          </label>
        ))}
      </fieldset>
      {fixedProject === undefined && projects.length > 0 && (
        <label className={styles.field}>
          <span>Where</span>
          <select
            className={styles.input}
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">On its own (not in a project)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                In {p.title || 'Untitled'}
              </option>
            ))}
          </select>
        </label>
      )}
    </Dialog>
  )
}
