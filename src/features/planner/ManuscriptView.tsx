/**
 * The Manuscript tab (D52 → D55 → D69): the story read as one book, scene by
 * scene in outline order, with each scene's writing from the Writing Studio.
 *
 *   [words · goal]  [Export ▾]  [Continuity (3)]
 *   Contents  |  the pages  |  continuity checks (when open)
 *
 * "Write" opens a scene in the Writing Studio, where its words, formatting and
 * version history live. Moving a scene in the outline moves its writing.
 */
import { Download, Maximize2, PenLine, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { continuityIssues } from '../../core/continuity'
import {
  ensureSceneDocument,
  exportManuscript,
  manuscriptDocument,
  manuscriptSections,
  storyWritingKind,
  sceneDocuments,
  startWriting,
  type ExportFormat,
} from '../../core/manuscript'
import { readText } from '../../core/mentions'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import { namesIn, toHtml, withCurrentNames } from '../../core/richText'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { saveFile } from '../../ui/download'
import { toast } from '../../ui/toast'
import { isScript, storySetup } from '../../core/writing'
import { exportDocument, type ExportFormat as WholeFormat } from '../writing/exchange'
import { plural } from '../../ui/format'
import { Menu } from '../../ui/Menu'
import { ContinuityPanel } from './ContinuityPanel'
import type { PlanEdit } from './usePlanEdit'
import styles from './Manuscript.module.css'

const FORMATS: Array<{ format: ExportFormat; label: string; mime: string }> = [
  { format: 'html', label: 'Web page (opens in Word or Pages)', mime: 'text/html' },
  { format: 'md', label: 'Markdown', mime: 'text/markdown' },
  { format: 'txt', label: 'Plain text', mime: 'text/plain' },
]

export function ManuscriptView({
  doc,
  story,
  plan,
  edit,
  checksOpen,
  onChecks,
  onOpenElement,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  edit: PlanEdit
  checksOpen: boolean
  onChecks: (open: boolean) => void
  onOpenElement: (id: ID) => void
}) {
  const { perform, loadImage } = useActions()
  const navigate = useNavigate()
  const [flash, setFlash] = useState<ID | null>(null)
  // Each scene's writing is its document in the Writing Studio (D69).
  // Mentions carry each entry's current name, on screen and in every export (B1).
  const docs = useMemo(() => {
    const names = namesIn(doc)
    const out = sceneDocuments(doc)
    for (const [id, d] of out) out.set(id, { ...d, content: withCurrentNames(d.content, names) })
    return out
  }, [doc])
  const sections = useMemo(() => manuscriptSections(plan, docs), [plan, docs])
  const issues = useMemo(() => continuityIssues(doc, plan), [doc, plan])
  const total = sections.reduce((n, s) => n + s.words, 0)
  const goal = plan.wordGoal ?? 0
  const pct = goal ? Math.min(100, Math.round((total / goal) * 100)) : 0

  /** Open a scene's writing in the Writing Studio (making its document the first time). */
  function write(sceneId: ID) {
    const r = perform('Write scene', (ctx, d) => ensureSceneDocument(d!, story.id, sceneId, ctx))
    if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
  }

  const goTo = (id: ID) => {
    document.getElementById(`ms-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setFlash(id)
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600)
  }

  /** Word, PDF or Fountain, laid out like the writing itself (D73). */
  function exportWhole(format: WholeFormat, sceneTitles: boolean) {
    const whole = manuscriptDocument(
      plan,
      story.title,
      storyWritingKind(story.kind),
      { sceneTitles, setup: storySetup(doc, story) },
      docs,
    )
    void exportDocument(whole, format, loadImage).catch(() =>
      toast('That export didn’t work. Please try again.', { tone: 'error' }),
    )
  }

  function download(format: ExportFormat, sceneTitles: boolean) {
    const f = FORMATS.find((x) => x.format === format)!
    const text = exportManuscript(plan, story.title, format, { sceneTitles }, docs)
    void saveFile(
      new TextEncoder().encode(text),
      `${story.title || 'Manuscript'}.${format}`,
      f.mime,
    )
  }

  return (
    <div className={styles.ms}>
      <div className={styles.bar}>
        <div className={styles.count}>
          <strong>{total.toLocaleString()}</strong> {total === 1 ? 'word' : 'words'}
          <label className={styles.goal}>
            of
            <input
              type="number"
              min={0}
              step={1000}
              value={goal || ''}
              placeholder="goal"
              aria-label="Word goal for the whole story"
              onChange={(e) =>
                edit(
                  'Word goal',
                  () => ({ wordGoal: Math.max(0, Number(e.target.value) || 0) || undefined }),
                  `goal:${plan.id}`,
                )
              }
            />
          </label>
          {goal > 0 && (
            <span
              className={styles.goalBar}
              role="progressbar"
              aria-label="Toward the word goal"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${pct}%` }} />
            </span>
          )}
          {goal > 0 && (
            <span className={styles.hint}>{pct === 0 && total > 0 ? 'under 1%' : `${pct}%`}</span>
          )}
        </div>
        <Menu
          align="end"
          trigger={
            <Button variant="secondary" size="sm" disabled={total === 0}>
              <Download size={14} aria-hidden="true" /> Export
            </Button>
          }
          items={[
            { label: 'PDF (.pdf)', onSelect: () => exportWhole('pdf', false) },
            { label: 'Word document (.docx)', onSelect: () => exportWhole('docx', false) },
            {
              label: 'Word document, with scene titles',
              onSelect: () => exportWhole('docx', true),
            },
            ...(isScript(storyWritingKind(story.kind))
              ? [{ label: 'Fountain (.fountain)', onSelect: () => exportWhole('fountain', false) }]
              : []),
          ]
            .concat(
              FORMATS.flatMap((f) => [
                { label: f.label, onSelect: () => download(f.format, false) },
                ...(f.format === 'html'
                  ? [
                      {
                        label: 'Web page, with scene titles',
                        onSelect: () => download('html', true),
                      },
                    ]
                  : []),
              ]),
            )
            .concat([{ label: 'Print…', onSelect: () => exportWhole('print', false) }])}
        />
        <Button
          variant={checksOpen ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={checksOpen}
          onClick={() => onChecks(!checksOpen)}
        >
          <ShieldCheck size={14} aria-hidden="true" /> Continuity
          {issues.length > 0 && <span className={styles.badge}>{issues.length}</span>}
        </Button>
      </div>

      <div className={styles.body} data-checks={checksOpen || undefined}>
        <nav className={styles.contents} aria-label="Contents">
          {sections.length === 0 ? (
            <p className={styles.hint}>No scenes yet.</p>
          ) : (
            <ol>
              {sections.map((s) => (
                <li key={s.ref.scene.id}>
                  {s.headings.map((h, i) => (
                    <span
                      key={i}
                      className={styles.contentsHead}
                      data-level={h.level}
                      title={h.text}
                    >
                      {h.text}
                    </span>
                  ))}
                  <button type="button" onClick={() => goTo(s.ref.scene.id)}>
                    <span className={styles.contentsTitle} title={readText(s.ref.scene.text)}>
                      {s.ref.number}. {readText(s.ref.scene.text) || 'Untitled scene'}
                    </span>
                    <span className={styles.contentsWords}>{s.words || '—'}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </nav>

        <div className={styles.pages} data-mode="read">
          {sections.length === 0 && (
            <div className={styles.empty}>
              <p>Nothing written yet. Start with a blank page, or add scenes in the Outline.</p>
              <Button
                variant="primary"
                onClick={() => {
                  const r = perform('Start writing', (ctx, d) => startWriting(d!, story.id, ctx))
                  if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
                }}
              >
                <PenLine size={15} aria-hidden="true" /> Start writing
              </Button>
            </div>
          )}
          {sections.map((s, i) => {
            const sc = s.ref.scene
            const title = readText(sc.text) || 'Untitled scene'
            const written = docs.get(sc.id)
            const html = written && written.words ? toHtml(written.content) : ''
            return (
              <section
                key={sc.id}
                id={`ms-${sc.id}`}
                className={styles.scene}
                data-flash={flash === sc.id || undefined}
                aria-label={`Scene ${s.ref.number}`}
              >
                {s.headings.map((h, k) =>
                  h.level === 1 ? (
                    <h2 key={k} className={styles.h1}>
                      {h.text}
                    </h2>
                  ) : (
                    <h3 key={k} className={styles.h2}>
                      {h.text}
                    </h3>
                  ),
                )}
                <header className={styles.sceneHead}>
                  <span className={styles.sceneTitle}>
                    {s.ref.number}. {title}
                  </span>
                  <span className={styles.hint}>
                    {s.words ? plural(s.words, 'word') : 'Not written yet'}
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => write(sc.id)}>
                    <PenLine size={13} aria-hidden="true" /> {s.words ? 'Write' : 'Start writing'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    aria-label={`Plan scene ${s.ref.number}`}
                    title="The scene’s plan"
                    onClick={() => onOpenElement(sc.id)}
                  >
                    <Maximize2 size={13} />
                  </Button>
                </header>
                {i > 0 && s.headings.length === 0 && html && (
                  <p className={styles.break} aria-hidden="true">
                    * * *
                  </p>
                )}
                {html ? (
                  // Our own writing, turned to HTML with every piece of text escaped (core/richText).
                  <div className={styles.prose} dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                  <p className={styles.unwritten}>
                    {sc.summary ? readText(sc.summary) : `“${title}” isn’t written yet.`}
                  </p>
                )}
              </section>
            )
          })}
        </div>

        {checksOpen && (
          <aside className={styles.side}>
            <ContinuityPanel doc={doc} plan={plan} onScene={goTo} />
          </aside>
        )}
      </div>
    </div>
  )
}
