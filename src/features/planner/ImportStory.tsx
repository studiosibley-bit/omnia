/**
 * Import a story (D102): choose the files, check what Omnia found, and it
 * makes the story's chapters and the characters and places you mark. The
 * rest — scenes, parts, who's in which chapter — is yours to set up.
 */
import { FileUp } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import {
  createImportedStory,
  findNames,
  knownNames,
  splitStory,
  type FoundName,
  type NameKind,
  type SplitStory,
} from '../../core/storyImport'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { pickFiles } from '../../ui/download'
import { plural } from '../../ui/format'
import { Segmented } from '../../ui/Segmented'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { importFile } from '../writing/exchange'
import styles from './ImportStory.module.css'

const ACCEPT =
  '.docx,.md,.markdown,.txt,.text,.html,.htm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain,text/html'

const KIND_OPTIONS = [
  { value: 'character', label: 'Character' },
  { value: 'place', label: 'Place' },
  { value: 'skip', label: 'Skip' },
] as const

interface Found {
  title: string
  kind: 'novel' | 'short-story'
  story: SplitStory
  names: FoundName[]
}

/** A button that opens the importer. */
export function ImportStoryButton({
  variant = 'secondary',
}: {
  variant?: 'primary' | 'secondary' | 'ghost'
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <FileUp size={15} aria-hidden="true" /> Import a story
      </Button>
      <ImportStoryDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

export function ImportStoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const doc = useWorkspace((s) => s.doc)!
  const { perform, saveImage } = useActions()
  const navigate = useNavigate()
  const [reading, setReading] = useState(false)
  const [found, setFound] = useState<Found | null>(null)

  function close() {
    onOpenChange(false)
    setFound(null)
  }

  async function choose() {
    const files = (await pickFiles(ACCEPT)).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    )
    if (!files.length) return
    setReading(true)
    try {
      const read = []
      for (const file of files) {
        const got = await importFile(file, (img) => saveImage(doc.space.id, img))
        read.push({ name: file.name, content: got.content })
      }
      const story = splitStory(read)
      if (!story.chapters.length) {
        toast('There was no writing in that file.', { tone: 'error' })
        return
      }
      const names = findNames(
        story.chapters.map((c) => c.text),
        knownNames(doc),
      )
      const title = files.length === 1 ? read[0]!.name.replace(/\.[^.]+$/, '') : 'Imported story'
      setFound({
        title,
        kind: !story.found && story.words < 20000 ? 'short-story' : 'novel',
        story,
        names,
      })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That file couldn’t be read.', { tone: 'error' })
    } finally {
      setReading(false)
    }
  }

  function make() {
    if (!found) return
    const r = perform('Import story', (ctx, d) =>
      createImportedStory(
        d!,
        {
          title: found.title.trim() || 'Imported story',
          kind: found.kind,
          story: found.story,
          names: found.names.filter((n) => n.name.trim()),
        },
        ctx,
      ),
    )
    if (!r) return
    close()
    const { characters, places, chapters } = r.made
    const parts = [plural(chapters, 'chapter')]
    if (characters) parts.push(plural(characters, 'new character'))
    if (places) parts.push(plural(places, 'new place'))
    toast(`Imported “${found.title.trim() || 'Imported story'}”: ${parts.join(', ')}.`)
    navigate(`/space/${doc.space.id}/story/${r.projectId}`)
  }

  const setName = (i: number, changes: Partial<FoundName>) =>
    setFound(
      (f) => f && { ...f, names: f.names.map((n, j) => (j === i ? { ...n, ...changes } : n)) },
    )

  if (!found)
    return (
      <Dialog
        open={open}
        onOpenChange={(o) => (o ? onOpenChange(true) : close())}
        title="Import a story"
        width="md"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" onClick={choose} disabled={reading}>
              <FileUp size={15} aria-hidden="true" /> {reading ? 'Reading…' : 'Choose files…'}
            </Button>
          </>
        }
      >
        <div className={styles.intro}>
          <p>
            Bring in a story you’ve already written. Omnia splits it into chapters, finds the names
            in it, and lets you pick which are characters and places. Scenes and everything else are
            yours to set up afterwards.
          </p>
          <ul>
            <li>
              <strong>Word</strong> (.docx), <strong>text</strong> (.txt) or{' '}
              <strong>Markdown</strong> (.md). From Google Docs, use File → Download → Microsoft
              Word.
            </li>
            <li>
              One file, or one file per chapter — choose them all at once. They’re read in name
              order.
            </li>
            <li>
              Chapters are found from headings and lines like “Chapter 3”. Each chapter’s words go
              into its own document, scene breaks and all.
            </li>
          </ul>
          <p className={styles.muted}>Your file isn’t changed, and nothing leaves this computer.</p>
        </div>
      </Dialog>
    )

  const { story } = found
  const picked = found.names.filter((n) => n.kind !== 'skip')
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Check what Omnia found"
      width="lg"
      onSubmit={make}
      footer={
        <>
          <Button variant="ghost" onClick={() => setFound(null)}>
            Back
          </Button>
          <Button variant="primary" type="submit">
            Make the story
          </Button>
        </>
      }
    >
      <div className={styles.review}>
        <div className={styles.row}>
          <TextField
            label="Story title"
            value={found.title}
            onChange={(e) => setFound({ ...found, title: e.target.value })}
          />
          <div className={styles.kind}>
            <span className={styles.label}>It’s a</span>
            <Segmented
              label="Kind of story"
              options={[
                { value: 'novel', label: 'Novel' },
                { value: 'short-story', label: 'Short story' },
              ]}
              value={found.kind}
              onChange={(kind) => setFound({ ...found, kind })}
            />
          </div>
        </div>

        <section>
          <p className={styles.summary}>
            {plural(story.chapters.length, 'chapter')} · {story.words.toLocaleString()} words
          </p>
          {!story.found && (
            <p className={styles.muted}>
              No chapter headings were found, so each file comes in as one chapter. You can split it
              up later.
            </p>
          )}
          {story.notes.map((n) => (
            <p key={n} className={styles.muted}>
              {n}
            </p>
          ))}
          <details className={styles.chapters}>
            <summary>See the chapters</summary>
            <ol>
              {story.chapters.map((c, i) => (
                <li key={i}>
                  {c.title} <span className={styles.muted}>{c.words.toLocaleString()} words</span>
                </li>
              ))}
            </ol>
          </details>
        </section>

        <section className={styles.names}>
          <h3 className={styles.heading}>Names in the story</h3>
          {found.names.length === 0 ? (
            <p className={styles.muted}>
              No names turned up often enough to suggest. You can add characters and places
              afterwards.
            </p>
          ) : (
            <>
              <p className={styles.muted}>
                These are guesses — choose what each one is. Skipped names are left out; you can add
                them later. {plural(picked.length, 'name')} will be added.
              </p>
              <ul className={styles.list}>
                {found.names.map((n, i) => (
                  <li key={i} className={styles.name} data-skip={n.kind === 'skip' || undefined}>
                    <div className={styles.nameText}>
                      {n.existingId ? (
                        <span className={styles.nameFixed}>{n.name}</span>
                      ) : (
                        <input
                          className={styles.nameInput}
                          aria-label="Name"
                          value={n.name}
                          onChange={(e) => setName(i, { name: e.target.value })}
                        />
                      )}
                      <span className={styles.muted}>
                        {n.existingId
                          ? 'Already in your world — it won’t be added again'
                          : `${plural(n.count, 'mention')}`}
                        {n.also.length > 0 && ` · also “${n.also.join('”, “')}”`}
                      </span>
                    </div>
                    <Segmented
                      label={`What is ${n.name}?`}
                      options={KIND_OPTIONS}
                      value={n.kind}
                      onChange={(kind: NameKind) => setName(i, { kind })}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </Dialog>
  )
}
