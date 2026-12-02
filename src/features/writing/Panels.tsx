/**
 * The Writing Studio's side panel (D67): the document's outline, its details
 * and settings, and its version history. Opened and closed from the header.
 */
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { History, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type {
  DocRevision,
  RichContent,
  WritingDoc,
  WritingKind,
  WritingSettings,
} from '../../core/model/types'
import { countWords, toPlainText } from '../../core/richText'
import { settingsOf, updateDocument, WRITING_KINDS } from '../../core/writing'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import styles from './Writing.module.css'

export type PanelTab = 'outline' | 'details' | 'history'

export function SidePanel({
  tab,
  onTab,
  editor,
  document: d,
}: {
  tab: PanelTab
  onTab: (t: PanelTab) => void
  editor: Editor | null
  document: WritingDoc
}) {
  return (
    <aside className={styles.panel} aria-label="Document panel">
      <Segmented
        label="Panel"
        options={[
          { value: 'outline', label: 'Outline' },
          { value: 'details', label: 'Details' },
          { value: 'history', label: 'History' },
        ]}
        value={tab}
        onChange={onTab}
      />
      <div className={styles.panelBody}>
        {tab === 'outline' && editor && <OutlinePanel editor={editor} />}
        {tab === 'details' && <DetailsPanel document={d} />}
        {tab === 'history' && editor && <HistoryPanel editor={editor} document={d} />}
      </div>
    </aside>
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
  if (!heads.length)
    return (
      <p className={styles.panelHint}>
        Headings you add (Title, Heading, Subheading) show here, so you can jump between sections.
      </p>
    )
  return (
    <ol className={styles.outline}>
      {heads.map((h) => (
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
            {h.text}
          </button>
        </li>
      ))}
    </ol>
  )
}

/** What kind of document it is, how it looks, and its goal. */
function DetailsPanel({ document: d }: { document: WritingDoc }) {
  const { perform } = useActions()
  const s = settingsOf(d)
  const set = (changes: WritingSettings) =>
    perform('Document settings', (ctx, doc) =>
      updateDocument(doc!, d.id, { settings: { ...d.settings, ...changes } }, ctx),
    )
  return (
    <div className={styles.details}>
      <label className={styles.field}>
        <span>Kind</span>
        <select
          className={styles.input}
          value={d.kind}
          onChange={(e) =>
            perform('Change kind', (ctx, doc) =>
              updateDocument(doc!, d.id, { kind: e.target.value as WritingKind }, ctx),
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
      <label className={styles.field}>
        <span>Typeface</span>
        <select
          className={styles.input}
          value={s.font}
          onChange={(e) => set({ font: e.target.value })}
        >
          <option value="serif">Serif — for books and essays</option>
          <option value="sans">Sans — clean and modern</option>
          <option value="courier">Courier — typewriter, scripts</option>
        </select>
      </label>
      <div className={styles.fieldRow}>
        <label className={styles.field}>
          <span>Size</span>
          <select
            className={styles.input}
            value={s.size}
            onChange={(e) => set({ size: Number(e.target.value) })}
          >
            {[10, 11, 12, 13, 14, 16, 18].map((n) => (
              <option key={n} value={n}>
                {n} pt
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Line spacing</span>
          <select
            className={styles.input}
            value={s.lineHeight}
            onChange={(e) => set({ lineHeight: Number(e.target.value) })}
          >
            {[1, 1.15, 1.4, 1.6, 1.7, 2].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'Single' : n === 2 ? 'Double' : n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.field}>
        <span>Page width</span>
        <Segmented
          label="Page width"
          options={[
            { value: 'narrow', label: 'Narrow' },
            { value: 'medium', label: 'Medium' },
            { value: 'wide', label: 'Wide' },
          ]}
          value={s.width ?? 'medium'}
          onChange={(width) => set({ width })}
        />
      </div>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={!!s.indent}
          onChange={(e) => set({ indent: e.target.checked })}
        />
        Indent paragraphs like a book (no space between them)
      </label>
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
    </div>
  )
}
