/**
 * The Manuscript tab (D52 → D55): the story, written scene by scene and read
 * as one.
 *
 *   [words · goal]  [Write | Read]  [Export ▾]  [Continuity (3)]
 *   Contents  |  the pages  |  continuity checks (when open)
 *
 * Each scene's words are kept with the scene, so moving a scene in the
 * outline moves its words. Versions: one is kept automatically when you come
 * back to a scene after a while, and you can keep one any time; restoring one
 * keeps what was there too.
 */
import { Download, History, Maximize2, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { continuityIssues } from '../../core/continuity'
import { newId } from '../../core/ids'
import {
  exportManuscript,
  keepVersion,
  manuscriptSections,
  restoreVersion,
  writeDraft,
  type ExportFormat,
} from '../../core/manuscript'
import { plainText } from '../../core/mentions'
import type { ID, PlanNode, Project, StoryPlan } from '../../core/model/types'
import { findPlanNode, setNodeFields, wordCount } from '../../core/plans'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { saveFile } from '../../ui/download'
import { plural } from '../../ui/format'
import { Menu } from '../../ui/Menu'
import { toast } from '../../ui/toast'
import { ContinuityPanel } from './ContinuityPanel'
import type { PlanEdit } from './usePlanEdit'
import styles from './Manuscript.module.css'

const FORMATS: Array<{ format: ExportFormat; label: string; mime: string }> = [
  { format: 'html', label: 'Web page (opens in Word or Pages)', mime: 'text/html' },
  { format: 'md', label: 'Markdown', mime: 'text/markdown' },
  { format: 'txt', label: 'Plain text', mime: 'text/plain' },
]

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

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
  const { undo } = useActions()
  const [mode, setMode] = useState<'write' | 'read'>('write')
  const [flash, setFlash] = useState<ID | null>(null)
  const sections = useMemo(() => manuscriptSections(plan), [plan])
  const issues = useMemo(() => continuityIssues(doc, plan), [doc, plan])
  const total = sections.reduce((n, s) => n + s.words, 0)
  const goal = plan.wordGoal ?? 0
  const pct = goal ? Math.min(100, Math.round((total / goal) * 100)) : 0

  const setScene = (
    id: ID,
    label: string,
    change: (n: PlanNode) => Partial<PlanNode>,
    key?: string,
  ) =>
    edit(
      label,
      (p) => {
        const n = findPlanNode(p.outline.nodes, id)
        return n ? { outline: setNodeFields(p.outline, id, change(n)) } : {}
      },
      key,
    )

  const goTo = (id: ID) => {
    document.getElementById(`ms-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setFlash(id)
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600)
  }

  function download(format: ExportFormat, sceneTitles: boolean) {
    const f = FORMATS.find((x) => x.format === format)!
    const text = exportManuscript(plan, story.title, format, { sceneTitles })
    saveFile(new TextEncoder().encode(text), `${story.title || 'Manuscript'}.${format}`, f.mime)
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
          {goal > 0 && <span className={styles.hint}>{pct}%</span>}
        </div>
        <div className={styles.modes} role="radiogroup" aria-label="Manuscript mode">
          {(['write', 'read'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
            >
              {m === 'write' ? 'Write' : 'Read'}
            </button>
          ))}
        </div>
        <Menu
          align="end"
          trigger={
            <Button variant="secondary" size="sm" disabled={total === 0}>
              <Download size={14} aria-hidden="true" /> Export
            </Button>
          }
          items={FORMATS.flatMap((f) => [
            { label: f.label, onSelect: () => download(f.format, false) },
            ...(f.format === 'html'
              ? [{ label: 'Web page, with scene titles', onSelect: () => download('html', true) }]
              : []),
          ])}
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
            <p className={styles.hint}>Add scenes in the Outline to start writing.</p>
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
                    <span className={styles.contentsTitle} title={plainText(s.ref.scene.text)}>
                      {s.ref.number}. {plainText(s.ref.scene.text) || 'Untitled scene'}
                    </span>
                    <span className={styles.contentsWords}>{s.words || '—'}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </nav>

        <div className={styles.pages} data-mode={mode}>
          {sections.map((s, i) => {
            const sc = s.ref.scene
            const title = plainText(sc.text) || 'Untitled scene'
            const versions = [...(sc.revisions ?? [])].reverse()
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
                {mode === 'read' ? (
                  <>
                    {i > 0 && s.headings.length === 0 && (
                      <p className={styles.break} aria-hidden="true">
                        * * *
                      </p>
                    )}
                    {(sc.draft ?? '').trim() ? (
                      plainText(sc.draft ?? '')
                        .split(/\n\s*\n/)
                        .filter((p) => p.trim())
                        .map((p, k) => (
                          <p key={k} className={styles.prose}>
                            {p.trim()}
                          </p>
                        ))
                    ) : (
                      <p className={styles.unwritten}>
                        Scene {s.ref.number}, “{title}”, isn’t written yet.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <header className={styles.sceneHead}>
                      <span className={styles.sceneTitle}>
                        {s.ref.number}. {title}
                      </span>
                      <span className={styles.hint}>{plural(s.words, 'word')}</span>
                      <Menu
                        align="end"
                        trigger={
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Versions of scene ${s.ref.number}`}
                          >
                            <History size={14} aria-hidden="true" />
                            {versions.length > 0 && versions.length}
                          </Button>
                        }
                        items={[
                          {
                            label: 'Keep this version',
                            onSelect: () => {
                              setScene(sc.id, 'Keep version', (n) =>
                                keepVersion(n, Date.now(), newId),
                              )
                              toast(`Kept a version of scene ${s.ref.number}`)
                            },
                          },
                          ...versions.map((v) => ({
                            label: `Restore ${when(v.at)} · ${plural(wordCount(v.text), 'word')}${v.note ? ` (${v.note.toLowerCase()})` : ''}`,
                            onSelect: () => {
                              setScene(sc.id, 'Restore version', (n) =>
                                restoreVersion(n, v.id, Date.now(), newId),
                              )
                              toast('Restored — what was there is kept as a version', {
                                action: { label: 'Undo', run: () => undo() },
                              })
                            },
                          })),
                        ]}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={`Open scene ${s.ref.number}`}
                        title="Open the scene"
                        onClick={() => onOpenElement(sc.id)}
                      >
                        <Maximize2 size={13} />
                      </Button>
                    </header>
                    <AutoTextarea
                      className={styles.text}
                      value={sc.draft ?? ''}
                      aria-label={`Scene ${s.ref.number} draft`}
                      placeholder={sc.summary ? plainText(sc.summary) : 'Write the scene…'}
                      onChange={(draft) =>
                        setScene(
                          sc.id,
                          'Write',
                          (n) => writeDraft(n, draft, Date.now(), newId),
                          `draft:${sc.id}`,
                        )
                      }
                    />
                  </>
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
