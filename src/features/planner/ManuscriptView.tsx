/**
 * The Manuscript tab (D52 → D55 → D69): the story read as one book, scene by
 * scene in outline order, with each scene's writing from the Writing Studio.
 *
 *   [words · goal]  [Export ▾]  [Continuity (3)]
 *   Contents  |  the pages  |  continuity checks (when open)
 *
 * "Write" opens a scene in the Writing Studio, where its words, formatting and
 * version history live. Moving a scene in the outline moves its writing.
 *
 * Read / Write (D110): in Write mode every scene can be written right here, one
 * after another (see ManuscriptWriter).
 */
import type { Editor } from '@tiptap/core'
import { ClipboardList, Download, Maximize2, PenLine, Search, ShieldCheck } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { breakdown, breakdownWorld, type Breakdown } from '../../core/breakdown'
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
import { scenesInOrder } from '../../core/plans'
import { continuedCues, scriptLines } from '../../core/screenplay'
import { changedLines, storyLabels } from '../../core/production'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import { namesIn, toHtml, withCurrentNames } from '../../core/richText'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { saveFile } from '../../ui/download'
import { toast } from '../../ui/toast'
import { isScript, pageSetupOf, storySetup } from '../../core/writing'
import { browserStorage, loadManuscriptWrite, saveManuscriptWrite } from '../../app/preferences'
import { Toolbar } from '../writing/editor/Toolbar'
import { MentionCard, MentionSuggest } from '../writing/editor/MentionSuggest'
import { SceneWriter } from './ManuscriptWriter'
import { BookVersions } from './BookVersions'
import { useNearScenes } from './useNearScenes'
import { ExportBook, type BookFormat } from './ExportBook'
import { ReplaceAcross } from '../writing/ReplaceAcross'
import { BreakdownDialog } from '../writing/BreakdownDialog'
import { exportDocument, type ExportFormat as WholeFormat } from '../writing/exchange'
import { plural } from '../../ui/format'
import { Menu, type MenuItem } from '../../ui/Menu'
import { Segmented } from '../../ui/Segmented'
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

  /* Write mode (D110): prose stories only; scripts are written scene by scene. */
  const script = isScript(storyWritingKind(story.kind))
  const writable = !script
  const sceneNumbers = !!storySetup(doc, story).sceneNumbers
  // Scene numbers run on across the whole script, or keep their locked ones (D125).
  const setup = storySetup(doc, story)
  const locked = !!setup.numbersLocked
  const revision = setup.revision?.level ?? 0
  const sceneLabelsOf = useMemo(() => {
    const written = sections.map((s) => {
      const w = docs.get(s.ref.scene.id)
      return w?.words ? w.content : null
    })
    return storyLabels(written, locked)
  }, [sections, docs, locked])
  // A version of the whole book (D127): every scene, in order, with its writing.
  const bookScenes = useMemo(
    () =>
      sections.map((s) => {
        const w = docs.get(s.ref.scene.id)
        return {
          title: `${s.ref.number}. ${readText(s.ref.scene.text) || 'Untitled scene'}`,
          docId: w?.id,
          content: w?.content,
        }
      }),
    [sections, docs],
  )
  const titleOf = useCallback(
    (id: ID) => doc.documents[id]?.title || 'A scene no longer in the story',
    [doc],
  )
  const [writeMode, setWriteMode] = useState(() => loadManuscriptWrite(browserStorage()))
  const writing = writeMode && writable
  const chooseWrite = (on: boolean) => {
    setWriteMode(on)
    saveManuscriptWrite(browserStorage(), on)
  }
  // The documents as stored (the editors show current names themselves).
  const stored = useMemo(() => sceneDocuments(doc), [doc])
  const pagesRef = useRef<HTMLDivElement>(null)
  const sceneIds = useMemo(() => sections.map((s) => s.ref.scene.id), [sections])
  const near = useNearScenes(pagesRef, writing, sceneIds)
  const order = useRef(sceneIds)
  useLayoutEffect(() => {
    order.current = sceneIds
  }, [sceneIds])
  // Every scene editor that exists, and the one last written in (for the toolbar).
  const editors = useRef(new Map<ID, Editor>())
  const [active, setActive] = useState<Editor | null>(null)
  const [focusNext, setFocusNext] = useState<ID | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [exporting, setExporting] = useState<BookFormat | null>(null)
  const [breakdownShown, setBreakdownShown] = useState<Breakdown | null>(null)
  const onEditor = useCallback((id: ID, ed: Editor | null, gone?: Editor) => {
    if (ed) {
      editors.current.set(id, ed)
      ed.on('focus', () => setActive(ed))
      if (ed.isFocused) setActive(ed)
    } else {
      if (editors.current.get(id) === gone) editors.current.delete(id)
      setActive((a) => (a === gone ? null : a))
    }
  }, [])
  /** An arrow key past a scene's edge: on into the nearest scene with an editor that way. */
  const onEdge = useCallback((id: ID, dir: 1 | -1) => {
    const list = order.current
    for (let i = list.indexOf(id) + dir; i >= 0 && i < list.length; i += dir) {
      const ed = editors.current.get(list[i]!)
      if (!ed) continue
      ed.commands.focus(dir === 1 ? 'start' : 'end')
      return true
    }
    return false
  }, [])
  /** A scene with nothing written yet: start its document and write it here. */
  function startHere(sceneId: ID) {
    const r = perform('Write scene', (ctx, d) => ensureSceneDocument(d!, story.id, sceneId, ctx))
    if (r) setFocusNext(sceneId)
  }
  const total = sections.reduce((n, s) => n + s.words, 0)
  const goal = plan.wordGoal ?? 0
  const pct = goal ? Math.min(100, Math.round((total / goal) * 100)) : 0

  /** Open a scene's writing in the Writing Studio (making its document the first time). */
  function write(sceneId: ID) {
    const r = perform('Write scene', (ctx, d) => ensureSceneDocument(d!, story.id, sceneId, ctx))
    if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
  }

  const goTo = (id: ID) => {
    // While writing, jump straight there: gliding past every scene would open
    // and close an editor for each one on the way (D110).
    document
      .getElementById(`ms-${id}`)
      ?.scrollIntoView({ behavior: writing ? 'auto' : 'smooth', block: 'start' })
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

  const wholeItems: MenuItem[] = isScript(storyWritingKind(story.kind))
    ? [
        { label: 'PDF (.pdf)', onSelect: () => exportWhole('pdf', false) },
        { label: 'Word document (.docx)', onSelect: () => exportWhole('docx', false) },
        { label: 'Final Draft (.fdx)', onSelect: () => exportWhole('fdx', false) },
        { label: 'Fountain (.fountain)', onSelect: () => exportWhole('fountain', false) },
      ]
    : // A book: PDF, Word, ePub or print, with its look and front matter (D115).
      [
        { label: 'PDF…', opensDialog: true, onSelect: () => setExporting('pdf') },
        { label: 'Word document…', opensDialog: true, onSelect: () => setExporting('docx') },
        { label: 'ePub (e-readers)…', opensDialog: true, onSelect: () => setExporting('epub') },
      ]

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
        {writable && (
          <Segmented
            label="Read or write the book"
            options={[
              { value: 'read', label: 'Read' },
              { value: 'write', label: 'Write' },
            ]}
            value={writing ? 'write' : 'read'}
            onChange={(v) => chooseWrite(v === 'write')}
          />
        )}
        <BookVersions
          scenes={bookScenes}
          script={script}
          titleOf={titleOf}
          disabled={total === 0}
        />
        <Menu
          align="end"
          trigger={
            <Button variant="secondary" size="sm" disabled={total === 0}>
              <Download size={14} aria-hidden="true" /> Export
            </Button>
          }
          items={wholeItems
            .concat(
              // A script only goes out in screenplay format (D124): Fountain is its plain text.
              (script ? [] : FORMATS).flatMap((f) => [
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
            .concat([
              isScript(storyWritingKind(story.kind))
                ? { label: 'Print…', onSelect: () => exportWhole('print', false) }
                : { label: 'Print…', opensDialog: true, onSelect: () => setExporting('print') },
            ])}
        />
        <Button
          variant="secondary"
          size="sm"
          disabled={total === 0}
          title="Find and replace across the whole story"
          onClick={() => setReplacing(true)}
        >
          <Search size={14} aria-hidden="true" /> Replace
        </Button>
        {isScript(storyWritingKind(story.kind)) && (
          <Button
            variant="secondary"
            size="sm"
            disabled={sections.length === 0}
            title="Who and where is in every scene, for planning a shoot"
            onClick={() =>
              setBreakdownShown(
                breakdown(
                  scenesInOrder(plan.outline).map(({ scene }) => ({
                    lines: scriptLines(docs.get(scene.id)?.content),
                    title: scene.text.trim() || 'Untitled scene',
                    cast: [...(scene.povId ? [scene.povId] : []), ...(scene.cast ?? [])],
                    placeId: scene.placeId,
                  })),
                  breakdownWorld(doc),
                ),
              )
            }
          >
            <ClipboardList size={14} aria-hidden="true" /> Breakdown
          </Button>
        )}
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

        <div
          className={styles.pages}
          data-mode="read"
          data-writing={writing || undefined}
          data-script={script || undefined}
          ref={pagesRef}
        >
          {writing && sections.length > 0 && (
            <div className={styles.writeBar}>
              {active ? (
                <Toolbar editor={active} spaceId={doc.space.id} />
              ) : (
                <p className={styles.hint}>
                  Click into any scene to write. ↑ and ↓ carry on into the next scene. Each scene
                  saves to its own document.
                </p>
              )}
            </div>
          )}
          {writing && active && <MentionSuggest editor={active} />}
          {writing && active && <MentionCard editor={active} />}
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
            // A script reads as a screenplay: its lines keep their elements, and a speaker
            // continuing after action shows (CONT'D), as in the editor (D124).
            const text =
              written && written.words
                ? toHtml(
                    written.content,
                    script
                      ? {
                          contd: continuedCues(scriptLines(written.content)),
                          numbers: sceneNumbers ? sceneLabelsOf[i] : undefined,
                          changed: changedLines(written.content, revision),
                        }
                      : {},
                  )
                : ''
            return (
              <section
                key={sc.id}
                id={`ms-${sc.id}`}
                data-scene={sc.id}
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
                  {writing ? (
                    stored.get(sc.id) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Open it in the Writing Studio, for comments, versions and notes"
                        onClick={() => write(sc.id)}
                      >
                        Open
                      </Button>
                    )
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => write(sc.id)}>
                      <PenLine size={13} aria-hidden="true" /> {s.words ? 'Write' : 'Start writing'}
                    </Button>
                  )}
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
                {/* Scripts run on from heading to heading; books get a scene break. */}
                {!script && i > 0 && s.headings.length === 0 && text && (
                  <p className={styles.break} aria-hidden="true">
                    * * *
                  </p>
                )}
                {writing ? (
                  stored.get(sc.id) ? (
                    <SceneWriter
                      sceneId={sc.id}
                      label={`Scene ${s.ref.number}: ${title}`}
                      document={stored.get(sc.id)!}
                      html={text}
                      near={near.has(sc.id)}
                      settings={pageSetupOf(doc, stored.get(sc.id)!)}
                      autoFocus={focusNext === sc.id}
                      onEditor={onEditor}
                      onEdge={onEdge}
                    />
                  ) : (
                    <p className={styles.unwritten}>
                      {sc.summary ? `${readText(sc.summary)} ` : ''}
                      <button
                        type="button"
                        className={styles.startHere}
                        onClick={() => startHere(sc.id)}
                      >
                        Start writing it here
                      </button>
                    </p>
                  )
                ) : text ? (
                  // Our own writing, turned to HTML with every piece of text escaped (core/richText).
                  <div
                    className={script ? styles.script : styles.prose}
                    dangerouslySetInnerHTML={{ __html: text }}
                  />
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
      {replacing && (
        <ReplaceAcross doc={doc} storyId={story.id} onClose={() => setReplacing(false)} />
      )}
      {breakdownShown && (
        <BreakdownDialog
          title={story.title}
          breakdown={breakdownShown}
          onClose={() => setBreakdownShown(null)}
        />
      )}
      {exporting && (
        <ExportBook
          doc={doc}
          story={story}
          plan={plan}
          docs={docs}
          initialFormat={exporting}
          onClose={() => setExporting(null)}
        />
      )}
    </div>
  )
}
