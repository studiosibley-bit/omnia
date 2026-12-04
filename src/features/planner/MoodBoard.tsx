/**
 * The story's mood board (D59): pictures, colours and words that feel like the
 * story, pinned together in one place. Add pictures (or drop them on the
 * board), a colour, or a line of words; caption anything; move things along;
 * click a picture to see it large. Pictures already given to the story's
 * characters and places are offered to add (L11). Kept with the story (not a
 * version of it).
 */
import { ChevronLeft, ChevronRight, ImagePlus, Palette, Quote, Trash2, X } from 'lucide-react'
import { useRef, useState, type CSSProperties } from 'react'
import type { SpaceDoc } from '../../core/doc'
import { newId } from '../../core/ids'
import type { MoodItem, Project } from '../../core/model/types'
import { updateProject } from '../../core/ops'
import { storyPictureIdeas } from '../../core/pictures'
import { currentPlan } from '../../core/plans'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { StoredImage } from '../../ui/ImageSlot'
import { ImageError, prepareImage } from '../../ui/images'
import { LineInput } from '../../ui/LineInput'
import { toast } from '../../ui/toast'
import { PictureIdeas } from './PictureIdeas'
import styles from './MoodBoard.module.css'

export function MoodBoard({ doc, story }: { doc: SpaceDoc; story: Project }) {
  const { perform, saveImage, undo } = useActions()
  const items = story.moodboard ?? []
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [viewing, setViewing] = useState<MoodItem | null>(null)
  const [color, setColor] = useState('#a8732a')
  // Pictures of the story's characters and places, not on the board yet (L11).
  const plan = currentPlan(doc, story.id)
  const ideas = plan
    ? storyPictureIdeas(
        doc,
        plan,
        items.flatMap((m) => (m.imageId ? [m.imageId] : [])),
      )
    : []

  const save = (label: string, next: MoodItem[], key?: string) =>
    perform(
      label,
      (ctx, d) => updateProject(d!, story.id, { moodboard: next }, ctx),
      key ? { coalesceKey: key } : undefined,
    )
  const change = (id: string, changes: Partial<MoodItem>, key?: string) =>
    save(
      'Edit mood board',
      items.map((m) => (m.id === id ? { ...m, ...changes } : m)),
      key,
    )

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const added: MoodItem[] = []
    for (const f of Array.from(files)) {
      try {
        added.push({
          id: newId(),
          kind: 'image',
          imageId: await saveImage(doc.space.id, await prepareImage(f, 1800)),
        })
      } catch (err) {
        toast(err instanceof ImageError ? err.message : `“${f.name}” couldn’t be added.`, {
          tone: 'error',
        })
      }
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    if (added.length) save(added.length > 1 ? 'Add pictures' : 'Add picture', [...items, ...added])
  }

  const move = (i: number, by: number) => {
    const j = i + by
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    save('Move on mood board', next)
  }

  return (
    <div
      className={styles.board}
      data-over={over || undefined}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        void addFiles(e.dataTransfer.files)
      }}
    >
      <div className={styles.bar}>
        <p className={styles.lede}>
          Pictures, colours and words that feel like {story.title || 'this story'}. Drop pictures
          anywhere on the board.
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => input.current?.click()}
          disabled={busy}
        >
          <ImagePlus size={14} aria-hidden="true" /> {busy ? 'Adding…' : 'Pictures'}
        </Button>
        <span className={styles.colorAdd}>
          <input
            type="color"
            value={color}
            aria-label="Colour to add"
            onChange={(e) => setColor(e.target.value)}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => save('Add colour', [...items, { id: newId(), kind: 'color', color }])}
          >
            <Palette size={14} aria-hidden="true" /> Colour
          </Button>
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => save('Add words', [...items, { id: newId(), kind: 'words', text: '' }])}
        >
          <Quote size={14} aria-hidden="true" /> Words
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Choose pictures"
          onChange={(e) => void addFiles(e.target.files)}
        />
      </div>

      <PictureIdeas
        ideas={ideas}
        label="From the story’s characters and places"
        onAdd={(idea) =>
          save('Add picture', [
            ...items,
            { id: newId(), kind: 'image', imageId: idea.imageId, text: idea.entity.title },
          ])
        }
      />

      {items.length === 0 ? (
        <div className={styles.empty}>
          <p>
            Nothing here yet. Add pictures of places and faces, the colours of the story, a line of
            dialogue or a quote that sets the tone.
          </p>
        </div>
      ) : (
        <ul className={styles.grid}>
          {items.map((m, i) => (
            <li key={m.id} className={styles.item} data-kind={m.kind}>
              {m.kind === 'image' && (
                <button
                  type="button"
                  className={styles.picture}
                  aria-label={m.text ? `View picture: ${m.text}` : 'View picture'}
                  onClick={() => setViewing(m)}
                >
                  <StoredImage
                    id={m.imageId}
                    alt=""
                    fallback={<span className={styles.missing} />}
                  />
                </button>
              )}
              {m.kind === 'color' && (
                <span
                  className={styles.swatch}
                  style={{ '--swatch': m.color } as CSSProperties}
                  aria-label={`Colour ${m.color}`}
                  role="img"
                >
                  <code>{m.color}</code>
                </span>
              )}
              {m.kind === 'words' ? (
                <LineInput
                  className={styles.words}
                  value={m.text ?? ''}
                  autoFocus={!m.text}
                  placeholder="A line, a quote, a feeling…"
                  aria-label="Words on the mood board"
                  onChange={(text) => change(m.id, { text }, `mood:${m.id}`)}
                />
              ) : (
                <LineInput
                  className={styles.caption}
                  value={m.text ?? ''}
                  placeholder="Add a caption"
                  aria-label="Caption"
                  onChange={(text) => change(m.id, { text }, `mood:${m.id}`)}
                />
              )}
              <span className={styles.tools}>
                <button
                  type="button"
                  aria-label="Move earlier"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Move later"
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ChevronRight size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Remove from the mood board"
                  onClick={() => {
                    save(
                      'Remove from mood board',
                      items.filter((x) => x.id !== m.id),
                    )
                    toast('Removed from the mood board', {
                      action: { label: 'Undo', run: () => undo() },
                    })
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={viewing !== null}
        onOpenChange={(o) => !o && setViewing(null)}
        title={viewing?.text || story.title || 'Mood board'}
        width="lg"
        footer={
          <Button variant="ghost" onClick={() => setViewing(null)}>
            <X size={14} aria-hidden="true" /> Close
          </Button>
        }
      >
        {viewing?.imageId && (
          <div className={styles.large}>
            <StoredImage id={viewing.imageId} alt={viewing.text ?? ''} fallback={null} />
          </div>
        )}
      </Dialog>
    </div>
  )
}
