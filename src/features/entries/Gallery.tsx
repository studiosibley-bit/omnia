/**
 * A profile's pictures (D43): portraits, outfits, objects, inspiration. The
 * first one is the portrait (shown in the banner and on the map); any picture
 * can be made the portrait. Click one to see it large.
 */
import { ImagePlus, Star, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Entity } from '../../core/model/types'
import { updateEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { StoredImage } from '../../ui/ImageSlot'
import { ImageError, prepareImage } from '../../ui/images'
import { toast } from '../../ui/toast'
import { Block } from './parts'
import styles from './Gallery.module.css'

export function Gallery({
  entity,
  spaceId,
  story = true,
}: {
  entity: Entity
  spaceId: string
  /** Outside story worlds the hint talks about real people (E5, D94). */
  story?: boolean
}) {
  const { perform } = useActions()
  return (
    <PictureGrid
      ids={entity.imageIds}
      spaceId={spaceId}
      title={entity.title || 'Picture'}
      firstLabel="Portrait"
      empty={
        story
          ? 'Portraits, clothing, objects, places — anything that helps you picture them. The first one becomes the portrait.'
          : 'A photo, or anything that helps you remember them. The first one shows at the top.'
      }
      onChange={(label, next) =>
        perform(label, (ctx, d) => updateEntity(d!, entity.id, { imageIds: next }, ctx))
      }
    />
  )
}

/**
 * A block of pictures: add several at once, view one large, remove with undo,
 * and (when `firstLabel` is set) choose which one comes first.
 */
export function PictureGrid({
  ids,
  spaceId,
  title,
  empty,
  firstLabel,
  onChange,
}: {
  ids: string[]
  spaceId: string
  /** For the large view. */
  title: string
  empty: string
  /** e.g. "Portrait": the first picture is special and any can be moved first. */
  firstLabel?: string
  onChange: (label: string, next: string[]) => void
}) {
  const { saveImage, undo } = useActions()
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const setIds = onChange

  async function add(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const added: string[] = []
    for (const file of Array.from(files)) {
      try {
        added.push(await saveImage(spaceId, await prepareImage(file, 1800)))
      } catch (err) {
        toast(err instanceof ImageError ? err.message : `“${file.name}” couldn’t be added.`, {
          tone: 'error',
        })
      }
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    if (added.length) setIds(added.length > 1 ? 'Add pictures' : 'Add picture', [...ids, ...added])
  }

  return (
    <Block
      className={styles.dropArea}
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
        void add(e.dataTransfer.files)
      }}
      title="Pictures"
      count={ids.length}
      action={
        <Button
          size="sm"
          variant="ghost"
          onClick={() => input.current?.click()}
          disabled={busy}
          title="Or drop pictures here"
        >
          <ImagePlus size={14} aria-hidden="true" /> {busy ? 'Adding…' : 'Add pictures'}
        </Button>
      }
    >
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose pictures"
        onChange={(e) => void add(e.target.files)}
      />
      {ids.length === 0 ? (
        <p className={styles.empty}>{empty} You can also drop pictures here.</p>
      ) : (
        <ul className={styles.grid}>
          {ids.map((id, i) => (
            <li key={id} className={styles.tile}>
              <button
                type="button"
                className={styles.thumb}
                aria-label={`View picture ${i + 1}`}
                onClick={() => setViewing(id)}
              >
                <StoredImage id={id} alt="" fallback={null} />
              </button>
              {i === 0 && firstLabel && <span className={styles.badge}>{firstLabel}</span>}
              <span className={styles.tools}>
                {i > 0 && firstLabel && (
                  <button
                    type="button"
                    aria-label={`Make this the ${firstLabel.toLowerCase()}`}
                    title={`Make this the ${firstLabel.toLowerCase()}`}
                    onClick={() =>
                      setIds(`Change ${firstLabel.toLowerCase()}`, [
                        id,
                        ...ids.filter((x) => x !== id),
                      ])
                    }
                  >
                    <Star size={13} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Remove picture"
                  title="Remove picture"
                  onClick={() => {
                    setIds(
                      'Remove picture',
                      ids.filter((x) => x !== id),
                    )
                    toast('Picture removed', { action: { label: 'Undo', run: () => undo() } })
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
        title={title}
        width="lg"
        footer={
          <Button variant="ghost" onClick={() => setViewing(null)}>
            <X size={14} aria-hidden="true" /> Close
          </Button>
        }
      >
        {viewing && (
          <div className={styles.large}>
            <StoredImage id={viewing} alt={title} fallback={null} />
          </div>
        )}
      </Dialog>
    </Block>
  )
}
