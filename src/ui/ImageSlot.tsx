import { ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { ID } from '../core/model/types'
import { useActions } from '../state/react'
import { ImageError, prepareImage } from './images'
import styles from './ImageSlot.module.css'
import { toast } from './toast'

/* ---------- Loading pictures (cached object URLs) ---------- */

const urlCache = new Map<ID, Promise<string | null>>()

/** The display URL for a stored picture, or null while loading / if missing. */
export function useImageUrl(id: ID | null | undefined): string | null {
  const { loadImage } = useActions()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!id) {
      setUrl(null)
      return
    }
    let alive = true
    let pending = urlCache.get(id)
    if (!pending) {
      pending = loadImage(id).then((img) =>
        img ? URL.createObjectURL(new Blob([img.data], { type: img.mime })) : null,
      )
      urlCache.set(id, pending)
    }
    void pending.then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [id, loadImage])
  return id ? url : null
}

/** A stored picture, or `fallback` (the tinted cover) when there isn't one. */
export function StoredImage({
  id,
  alt,
  fallback,
  className,
}: {
  id: ID | null | undefined
  alt: string
  fallback: ReactNode
  className?: string
}) {
  const url = useImageUrl(id)
  return url ? <img src={url} alt={alt} className={className} draggable={false} /> : <>{fallback}</>
}

/* ---------- The editable slot ---------- */

/**
 * A picture area you can click (or drop a file onto) to add or change the
 * image. With no image it shows `placeholder` — the tinted cover.
 */
export function ImageSlot({
  spaceId,
  imageId,
  onChange,
  label,
  maxSize,
  placeholder,
  className,
  style,
  compact = false,
  children,
}: {
  spaceId: ID
  imageId: ID | null | undefined
  onChange: (id: ID | null) => void
  /** What the picture is of, e.g. "portrait of Maren" (for screen readers). */
  label: string
  /** Longest side in pixels after shrinking. */
  maxSize: number
  placeholder: ReactNode
  className?: string
  style?: CSSProperties
  /** Smaller controls for small slots. */
  compact?: boolean
  /** Content shown over the picture (e.g. a title banner with the picture behind it). */
  children?: ReactNode
}) {
  const { saveImage } = useActions()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  async function use(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const prepared = await prepareImage(file, maxSize)
      onChange(await saveImage(spaceId, prepared))
    } catch (err) {
      toast(err instanceof ImageError ? err.message : 'That picture couldn’t be added.', {
        tone: 'error',
      })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div
      className={`${styles.slot} ${className ?? ''}`}
      style={style}
      data-over={over || undefined}
      data-busy={busy || undefined}
      data-has-image={imageId ? true : undefined}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        void use(e.dataTransfer.files[0])
      }}
    >
      <StoredImage id={imageId} alt={label} fallback={placeholder} className={styles.image} />
      {children && <div className={styles.content}>{children}</div>}
      <div className={styles.controls} data-compact={compact || undefined}>
        <button
          type="button"
          className={styles.control}
          onClick={() => input.current?.click()}
          disabled={busy}
          title="Or drop a picture on it"
        >
          <ImagePlus size={14} aria-hidden="true" />
          {busy ? 'Adding…' : imageId ? 'Change' : compact ? 'Add' : 'Add image'}
        </button>
        {imageId && (
          <button
            type="button"
            className={styles.control}
            onClick={() => onChange(null)}
            aria-label={`Remove ${label}`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="visually-hidden"
        tabIndex={-1}
        aria-label={`Choose ${label}`}
        onChange={(e) => void use(e.target.files?.[0])}
      />
    </div>
  )
}

/** The tinted cover used whenever there's no picture. */
export function TintedCover({
  color,
  children,
  className,
}: {
  color: string
  children?: ReactNode
  className?: string
}) {
  return (
    <div
      className={`${styles.tint} ${className ?? ''}`}
      style={{ '--cat': `var(--color-cat-${color})` } as CSSProperties}
      aria-hidden="true"
    >
      {children}
    </div>
  )
}
