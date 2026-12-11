/**
 * The Writing Studio's side panel (D67): the document's outline, its details
 * and settings, and its version history. Opened and closed from the header.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { GitCompare, History, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type {
  DocRevision,
  RichContent,
  WritingDoc,
  WritingKind,
  WritingSettings,
} from '../../core/model/types'
import { countWords, toPlainText } from '../../core/richText'
import {
  changeKind,
  isScript,
  pageSetupOf,
  setPageSetup,
  setupStoryOf,
  updateDocument,
  WRITING_KINDS,
} from '../../core/writing'
import { isScriptElement, speakersOf } from '../../core/screenplay'
import { linesOf } from './editor/screenplay'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Segmented } from '../../ui/Segmented'
import { PageSetupFields } from './PageSetup'
import { CommentsPanel, type CommentDraft } from './CommentsPanel'
import { CompareDialog } from './CompareDialog'
import { toast } from '../../ui/toast'
import type { SpaceDoc } from '../../core/doc'
import { sceneOf } from '../../core/manuscript'
import type { StoryPlan } from '../../core/model/types'
import { findPlanNode } from '../../core/plans'
import { useNavigate } from 'react-router'
import { HubSceneDetails } from '../planner/HubSceneDetails'
import { usePlanEdit } from '../planner/usePlanEdit'
import styles from './Writing.module.css'

export type PanelTab = 'outline' | 'scene' | 'details' | 'comments' | 'history'

export function SidePanel({
  tab,
  onTab,
  editor,
  document: d,
  draft,
  onDraftDone,
  doc,
}: {
  /** The space, for a scene's plan (the Scene tab shows only for a scene's writing). */
  doc: SpaceDoc
  tab: PanelTab
  onTab: (t: PanelTab) => void
  editor: Editor | null
  document: WritingDoc
  draft: CommentDraft | null
  onDraftDone: () => void
}) {
  const open = (d.comments ?? []).filter((c) => !c.resolved).length
  const scene = sceneOf(doc, d)
  // A document that isn't a scene has no Scene tab; show its outline instead.
  const shown: PanelTab = tab === 'scene' && !scene ? 'outline' : tab
  return (
    <aside className={styles.panel} aria-label="Document panel">
      <Segmented
        label="Panel"
        options={[
          { value: 'outline', label: 'Outline' },
          ...(scene ? [{ value: 'scene' as const, label: 'Scene' }] : []),
          { value: 'details', label: 'Details' },
          { value: 'comments', label: open ? `Comments ${open}` : 'Comments' },
          { value: 'history', label: 'History' },
        ]}
        value={shown}
        onChange={onTab}
      />
      <div className={styles.panelBody}>
        {shown === 'outline' && editor && <OutlinePanel editor={editor} />}
        {shown === 'scene' && scene && (
          <ScenePanel
            doc={doc}
            plan={scene.plan}
            sceneId={scene.node.id}
            projectId={d.projectId!}
          />
        )}
        {shown === 'details' && <DetailsPanel doc={doc} document={d} />}
        {shown === 'comments' && editor && (
          <CommentsPanel editor={editor} document={d} draft={draft} onDraftDone={onDraftDone} />
        )}
        {shown === 'history' && editor && <HistoryPanel editor={editor} document={d} />}
      </div>
    </aside>
  )
}

/**
 * The scene this writing is for (audit L2): its summary, place, time, cast,
 * purpose and notes, editable right here — the same details as the story's
 * Overview. The full scene plan opens in the planner.
 */
function ScenePanel({
  doc,
  plan,
  sceneId,
  projectId,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  sceneId: string
  projectId: string
}) {
  const edit = usePlanEdit(plan.id)
  const navigate = useNavigate()
  const scene = findPlanNode(plan.outline.nodes, sceneId)
  return (
    <HubSceneDetails
      doc={doc}
      plan={plan}
      scene={scene}
      edit={edit}
      inWriting
      onOpen={(id) => navigate(`/space/${doc.space.id}/story/${projectId}?el=${id}`)}
      onCleared={() => {}}
    />
  )
}

/** The headings of the document; click one to go there. */
function OutlinePanel({ editor }: { editor: Editor }) {
  const heads = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const out: Array<{ level: number; text: string; pos: number }> = []
      e.state.doc.descendants((n, pos) => {
        if (n.type.name === 'heading' || n.type.name === 'sceneHeading') {
          if (n.textContent.trim())
            out.push({ level: Number(n.attrs.level ?? 1), text: n.textContent, pos })
          return false
        }
        return n.type.name !== 'paragraph'
      })
      return out
    },
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  const speakers = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      (e.state.doc.firstChild && isScriptElement(e.state.doc.firstChild.type.name)) ||
      e.state.doc.content.content.some((n) => n.type.name === 'character')
        ? speakersOf(linesOf(e.state.doc))
        : null,
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  if (!heads.length && !speakers)
    return (
      <p className={styles.panelHint}>
        Headings you add (Title, Heading, Subheading) show here, so you can jump between sections.
      </p>
    )
  return (
    <>
      {speakers && <h3 className={styles.panelHead}>Scenes</h3>}
      {speakers && !heads.length && <p className={styles.panelHint}>Scene headings show here.</p>}
      <ol className={styles.outline}>
        {heads.map((h, n) => (
          <li key={h.pos} data-level={h.level}>
            <button
              type="button"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .setTextSelection(h.pos + 1)
                  .scrollIntoView()
                  .run()
                editor.view.domAtPos(h.pos + 1)
              }}
            >
              {speakers ? `${n + 1}. ${h.text}` : h.text}
            </button>
          </li>
        ))}
      </ol>
      {speakers && speakers.length > 0 && (
        <>
          <h3 className={styles.panelHead}>Who speaks</h3>
          <ul className={styles.speakers}>
            {speakers.map((sp) => (
              <li key={sp.name}>
                <span>{sp.name}</span>
                <span className={styles.navWords}>
                  {sp.speeches} {sp.speeches === 1 ? 'speech' : 'speeches'}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** What kind of document it is, how it looks, and its goal. */
function DetailsPanel({ doc, document: d }: { doc: SpaceDoc; document: WritingDoc }) {
  const { perform } = useActions()
  // A story's writing shares one page setup (D77): changing it here changes every scene.
  const story = setupStoryOf(doc, d)
  const s = pageSetupOf(doc, d)
  const set = (changes: WritingSettings) =>
    perform(
      story ? 'Story page setup' : 'Document settings',
      (ctx, x) => setPageSetup(x!, d.id, changes, ctx),
      // Typing in a field (a header, a margin) is one change, not one per key.
      {
        coalesceKey: `settings:${story?.id ?? d.id}:${Object.keys(changes).join()}`,
      },
    )
  return (
    <div className={styles.details}>
      <label className={styles.field}>
        <span>Format</span>
        <select
          className={styles.input}
          value={d.kind}
          onChange={(e) =>
            perform('Change kind', (ctx, doc) =>
              changeKind(doc!, d.id, e.target.value as WritingKind, ctx),
            )
          }
        >
          {WRITING_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {!isScript(d.kind) && (
        <label className={styles.field}>
          <span>Width while writing</span>
          <select
            className={styles.input}
            value={s.width ?? 'reading'}
            onChange={(e) => set({ width: e.target.value as WritingSettings['width'] })}
          >
            <option value="reading">Reading column — about 70 characters a line</option>
            <option value="full">Full — the whole writing area</option>
            <option value="wide">Wide column</option>
            <option value="medium">Medium column</option>
            <option value="narrow">Narrow column</option>
          </select>
          <span className={styles.panelHint}>
            {s.view === 'page'
              ? 'For Continuous view. In Page layout the paper and margins set the line length.'
              : 'How long the lines are in Continuous view. A column shows best with this panel closed.'}
          </span>
        </label>
      )}
      {story && (
        <p className={styles.panelHint}>
          Paper, type, margins, header and footer are shared by all the writing in “
          {story.title || 'Untitled story'}” — changing them here changes every scene.
        </p>
      )}
      <PageSetupFields settings={s} onChange={set} script={isScript(d.kind)} />
      <label className={styles.field}>
        <span>Word goal</span>
        <input
          className={styles.input}
          type="number"
          min={0}
          step={100}
          value={d.goal ?? ''}
          placeholder="e.g. 2500"
          onChange={(e) =>
            perform(
              'Word goal',
              (ctx, doc) =>
                updateDocument(doc!, d.id, { goal: Number(e.target.value) || undefined }, ctx),
              { coalesceKey: `goal:${d.id}` },
            )
          }
        />
      </label>
      <div className={styles.field}>
        <span>Status</span>
        <Segmented
          label="Status"
          options={[
            { value: 'draft', label: 'Drafting' },
            { value: 'revising', label: 'Revising' },
            { value: 'done', label: 'Done' },
          ]}
          value={d.status ?? 'draft'}
          onChange={(status) =>
            perform('Document status', (ctx, doc) => updateDocument(doc!, d.id, { status }, ctx))
          }
        />
      </div>
      <label className={styles.field}>
        <span>Tags</span>
        <input
          className={styles.input}
          defaultValue={(d.tags ?? []).join(', ')}
          placeholder="e.g. draft two, research"
          onBlur={(e) => {
            const tags = [
              ...new Set(
                e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              ),
            ]
            if (tags.join() !== (d.tags ?? []).join())
              perform('Tags', (ctx, doc) => updateDocument(doc!, d.id, { tags }, ctx))
          }}
        />
      </label>
      <p className={styles.panelHint}>
        Created {new Date(d.createdAt).toLocaleDateString()} · last written{' '}
        {new Date(d.updatedAt).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}
      </p>
    </div>
  )
}

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

/** Saved versions: keep one now, look at any, and restore one (what's there is kept first). */
function HistoryPanel({ editor, document: d }: { editor: Editor; document: WritingDoc }) {
  const { listRevisions, keepRevision, deleteRevision, flush } = useActions()
  const [revs, setRevs] = useState<DocRevision[] | null>(null)
  const [label, setLabel] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  // Comparing a version with the words now (D127): the version, and the words as they stand.
  const [comparing, setComparing] = useState<{ rev: DocRevision; now: RichContent } | null>(null)
  const load = useCallback(() => void listRevisions(d.id).then(setRevs), [d.id, listRevisions])
  useEffect(load, [load])

  async function keep() {
    editor.commands.blur() // saves the latest words first
    await flush()
    await keepRevision(d.id, { label: label.trim() || undefined })
    setLabel('')
    load()
    toast('Kept this version')
  }

  async function restore(rev: DocRevision) {
    editor.commands.blur()
    await flush()
    await keepRevision(d.id, { label: 'Before restoring an earlier version', auto: true })
    editor
      .chain()
      .focus()
      .setContent(rev.content as RichContent, { emitUpdate: true })
      .run()
    load()
    toast(`Restored the version from ${when(rev.createdAt)} — ⌘Z undoes it`)
  }

  return (
    <div className={styles.history}>
      <form
        className={styles.keep}
        onSubmit={(e) => {
          e.preventDefault()
          void keep()
        }}
      >
        <input
          className={styles.input}
          value={label}
          placeholder="Name this version (optional)"
          aria-label="Version name"
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button type="submit" size="sm" variant="secondary">
          <History size={14} aria-hidden="true" /> Keep version
        </Button>
      </form>
      <p className={styles.panelHint}>
        Versions are also kept automatically every 20 minutes of writing and when you come back
        after a break.
      </p>
      {revs === null ? null : revs.length === 0 ? (
        <p className={styles.panelHint}>No versions yet.</p>
      ) : (
        <ol className={styles.revs}>
          {revs.map((r) => {
            const words = r.words ?? countWords(r.content)
            const diff = words - d.words
            return (
              <li key={r.id} className={styles.rev}>
                <button
                  type="button"
                  className={styles.revHead}
                  aria-expanded={open === r.id}
                  onClick={() => setOpen(open === r.id ? null : r.id)}
                >
                  <span className={styles.revWhen}>
                    {r.label ?? (r.auto ? 'Kept automatically' : 'Kept')}
                  </span>
                  <span className={styles.revMeta}>
                    {when(r.createdAt)} · {words.toLocaleString()} words
                    {diff !== 0 && ` (${diff > 0 ? '+' : ''}${diff.toLocaleString()} vs now)`}
                  </span>
                </button>
                {open === r.id && (
                  <>
                    <p className={styles.revPreview}>
                      {toPlainText(r.content).slice(0, 600) || 'Empty'}
                    </p>
                    <div className={styles.revActions}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setComparing({ rev: r, now: editor.getJSON() as RichContent })
                        }
                      >
                        <GitCompare size={13} aria-hidden="true" /> Compare with now
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void restore(r)}>
                        <RotateCcw size={13} aria-hidden="true" /> Restore this version
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label="Delete this version"
                        title="Delete this version"
                        onClick={() => void deleteRevision(r.id).then(load)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {comparing && (
        <CompareDialog
          title={d.title}
          before={comparing.rev.content}
          after={comparing.now}
          beforeLabel={`${comparing.rev.label ?? (comparing.rev.auto ? 'Kept automatically' : 'Kept')} · ${when(comparing.rev.createdAt)}`}
          script={isScript(d.kind)}
          onClose={() => setComparing(null)}
          actions={
            <Button
              variant="secondary"
              onClick={() => {
                const r = comparing.rev
                setComparing(null)
                void restore(r)
              }}
            >
              <RotateCcw size={14} aria-hidden="true" /> Restore this version
            </Button>
          }
        />
      )}
    </div>
  )
}
