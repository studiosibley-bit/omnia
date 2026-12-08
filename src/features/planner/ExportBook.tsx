/**
 * Export the book (D115, writer's review P2-6): pick the file, the look
 * (standard manuscript format, a reading copy, or the story's own page setup),
 * the front matter and how chapters are headed. The choices stay with the
 * story, so the next export starts from them.
 */
import { useState } from 'react'
import { CHAPTER_STYLES, DEFAULT_BOOK_EXPORT, LOOKS } from '../../core/bookExport'
import type { SpaceDoc } from '../../core/doc'
import { toEpub } from '../../core/epub'
import { manuscriptDocument, storyWritingKind, type SceneDocs } from '../../core/manuscript'
import type { BookExport, ChapterStyle, Project, StoryPlan } from '../../core/model/types'
import { updateProject } from '../../core/ops'
import { storySetup } from '../../core/writing'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { saveFile } from '../../ui/download'
import { Segmented } from '../../ui/Segmented'
import { TextArea, TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { exportDocument } from '../writing/exchange'
import styles from './Manuscript.module.css'

export type BookFormat = 'pdf' | 'docx' | 'epub' | 'print'

const FORMATS: ReadonlyArray<{ value: BookFormat; label: string }> = [
  { value: 'pdf', label: 'PDF' },
  { value: 'docx', label: 'Word' },
  { value: 'epub', label: 'ePub' },
  { value: 'print', label: 'Print' },
]

export function ExportBook({
  doc,
  story,
  plan,
  docs,
  initialFormat = 'pdf',
  onClose,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  docs: SceneDocs
  initialFormat?: BookFormat
  onClose: () => void
}) {
  const { perform, loadImage } = useActions()
  const [format, setFormat] = useState<BookFormat>(initialFormat)
  const [o, setO] = useState<BookExport>({ ...DEFAULT_BOOK_EXPORT, ...story.bookExport })
  const set = (changes: Partial<BookExport>) => setO((x) => ({ ...x, ...changes }))
  const epub = format === 'epub'
  const title = story.title || 'Untitled story'

  async function run() {
    const clean: BookExport = {
      ...o,
      author: o.author?.trim() || undefined,
      contact: o.contact?.trim() || undefined,
      dedication: o.dedication?.trim() || undefined,
    }
    // Kept with the story for next time.
    perform('Export settings', (ctx, d) => updateProject(d!, story.id, { bookExport: clean }, ctx))
    onClose()
    const whole = manuscriptDocument(
      plan,
      story.title,
      storyWritingKind(story.kind),
      // An ePub's look is the reader's: only the words and front matter go.
      { setup: storySetup(doc, story), book: epub ? { ...clean, look: 'reading' } : clean },
      docs,
    )
    try {
      if (epub) {
        const bytes = toEpub({
          title,
          author: clean.author,
          content: whole.content,
          id: story.id,
          now: Date.now(),
        })
        await saveFile(bytes, `${title}.epub`, 'application/epub+zip')
      } else await exportDocument(whole, format, loadImage)
    } catch {
      toast('That export didn’t work. Please try again.', { tone: 'error' })
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Export the book"
      description={`“${title}”, every scene in reading order.`}
      width="md"
      onSubmit={() => void run()}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            {format === 'print' ? 'Print' : 'Export'}
          </Button>
        </>
      }
    >
      <div className={styles.exportForm}>
        <Segmented label="File" options={FORMATS} value={format} onChange={setFormat} />

        {epub ? (
          <p className={styles.hint}>
            An ePub opens in Apple Books, Google Play Books, Kobo, or on a Kindle (send it with Send
            to Kindle). The reader picks the font and size; pictures are left out.
          </p>
        ) : (
          <fieldset className={styles.looks}>
            <legend className={styles.exportLabel}>Look</legend>
            {LOOKS.map((l) => (
              <label key={l.value} className={styles.look}>
                <input
                  type="radio"
                  name="look"
                  checked={o.look === l.value}
                  onChange={() => set({ look: l.value })}
                />
                <span>
                  <strong>{l.label}</strong>
                  <span className={styles.hint}>{l.about}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <label className={styles.check}>
          <input
            type="checkbox"
            checked={o.titlePage}
            onChange={(e) => set({ titlePage: e.target.checked })}
          />
          A title page
        </label>
        <TextField
          label="Author name"
          value={o.author ?? ''}
          placeholder="As it should appear on the book"
          hint={
            o.look === 'standard' && !epub
              ? 'On the title page, and your surname in the header of every page.'
              : undefined
          }
          onChange={(e) => set({ author: e.target.value })}
        />
        {o.look === 'standard' && !epub && o.titlePage && (
          <TextArea
            label="Contact details"
            value={o.contact ?? ''}
            placeholder={'Address\nEmail · phone\nAgent, if you have one'}
            hint="Top left of the title page, under your name."
            onChange={(e) => set({ contact: e.target.value })}
          />
        )}
        <TextArea
          label="Dedication (optional)"
          value={o.dedication ?? ''}
          placeholder="For…"
          rows={2}
          onChange={(e) => set({ dedication: e.target.value })}
        />
        <label className={styles.exportField}>
          <span className={styles.exportLabel}>Chapter headings</span>
          <select
            className={styles.exportSelect}
            value={o.chapterStyle}
            onChange={(e) => set({ chapterStyle: e.target.value as ChapterStyle })}
          >
            {CHAPTER_STYLES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={o.sceneTitles}
            onChange={(e) => set({ sceneTitles: e.target.checked })}
          />
          Scene titles before each scene
        </label>
      </div>
    </Dialog>
  )
}
