import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { createMap } from '../../core/maps'
import type { MapStyle } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/TextField'
import styles from './MapPage.module.css'

const STYLES: Array<{ style: MapStyle; label: string; description: string }> = [
  {
    style: 'branches',
    label: 'Branches from a centre',
    description:
      'Start with one idea. Tab grows a branch, Enter adds the next idea, and it tidies itself.',
  },
  {
    style: 'whiteboard',
    label: 'Whiteboard',
    description: 'An open board. Put cards anywhere and draw lines between them.',
  },
]

/** Choose how the map works once, up front — like choosing a space's kind. */
export function NewMapDialog({
  open,
  onOpenChange,
  spaceId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  spaceId: string
}) {
  const [title, setTitle] = useState('')
  const [style, setStyle] = useState<MapStyle>('branches')
  const { perform } = useActions()
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      setTitle('')
      setStyle('branches')
    }
  }, [open])

  function submit() {
    const r = perform('New map', (ctx, d) => createMap(d!, { title, style }, ctx))
    if (!r) return
    onOpenChange(false)
    navigate(`/space/${spaceId}/map/${r.map.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New map"
      description="A map is for thinking out loud: ideas, people, places — and how they connect."
      width="md"
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Create map
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="e.g. Book one plot"
        autoFocus
        maxLength={120}
      />
      <fieldset className={styles.styles}>
        <legend className={styles.legend}>How should it work?</legend>
        {STYLES.map((s) => (
          <label key={s.style} className={styles.style} data-selected={s.style === style}>
            <input
              type="radio"
              name="map-style"
              value={s.style}
              checked={s.style === style}
              onChange={() => setStyle(s.style)}
              aria-label={s.label}
              className="visually-hidden"
            />
            <span className={styles.picture} aria-hidden="true">
              {s.style === 'branches' ? <BranchesPicture /> : <WhiteboardPicture />}
            </span>
            <span className={styles.styleLabel}>{s.label}</span>
            <span className={styles.styleDesc}>{s.description}</span>
            {s.style === style && <Check size={16} className={styles.check} aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
    </Dialog>
  )
}

function BranchesPicture() {
  return (
    <svg viewBox="0 0 160 72" width="100%" height="72">
      <g fill="none" strokeWidth="2" strokeLinecap="round">
        <path d="M95 36 C110 36 110 16 124 16" stroke="var(--color-cat-blue)" />
        <path d="M95 36 C110 36 110 36 124 36" stroke="var(--color-cat-teal)" />
        <path d="M95 36 C110 36 110 56 124 56" stroke="var(--color-cat-green)" />
        <path d="M65 36 C50 36 50 24 36 24" stroke="var(--color-cat-amber)" />
        <path d="M65 36 C50 36 50 48 36 48" stroke="var(--color-cat-rose)" />
      </g>
      <rect x="62" y="28" width="36" height="16" rx="5" fill="var(--color-accent-fill)" />
      {[16, 36, 56].map((y) => (
        <rect
          key={y}
          x="124"
          y={y - 6}
          width="26"
          height="12"
          rx="4"
          fill="var(--color-surface-raised)"
          stroke="var(--color-border-strong)"
        />
      ))}
      {[24, 48].map((y) => (
        <rect
          key={y}
          x="10"
          y={y - 6}
          width="26"
          height="12"
          rx="4"
          fill="var(--color-surface-raised)"
          stroke="var(--color-border-strong)"
        />
      ))}
    </svg>
  )
}

function WhiteboardPicture() {
  const cards: Array<[number, number]> = [
    [18, 10],
    [96, 6],
    [56, 40],
    [118, 46],
  ]
  return (
    <svg viewBox="0 0 160 72" width="100%" height="72">
      <g stroke="var(--color-text-faint)" strokeWidth="1.5" strokeDasharray="4 3" fill="none">
        <path d="M48 17 L96 13" />
        <path d="M36 24 L62 40" />
        <path d="M86 47 L118 53" />
      </g>
      {cards.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="30"
          height="14"
          rx="4"
          fill="var(--color-surface-raised)"
          stroke="var(--color-border-strong)"
        />
      ))}
    </svg>
  )
}
