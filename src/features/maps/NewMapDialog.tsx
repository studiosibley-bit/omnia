import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { createMap } from '../../core/maps'
import { ATLAS_LOOKS, createAtlas } from '../../core/atlas'
import type { AtlasLook, ID, MapStyle } from '../../core/model/types'
import { storiesOf } from '../../core/projectLinks'
import { useActions, useWorkspace } from '../../state/react'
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
  {
    style: 'atlas',
    label: 'Drawn map',
    description:
      'A real map of your world: towns, roads, rivers, mountains — and your characters and places on it.',
  },
]

/** Choose how the map works once, up front — like choosing a space's kind. */
export function NewMapDialog({
  open,
  onOpenChange,
  spaceId,
  storyId = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  spaceId: string
  /** Opened from a story's page: the map is for that story unless changed (D90). */
  storyId?: ID | null
}) {
  const [title, setTitle] = useState('')
  const [style, setStyle] = useState<MapStyle>('branches')
  const [look, setLook] = useState<AtlasLook>('illustrated')
  const [story, setStory] = useState<ID | ''>(storyId ?? '')
  const { perform } = useActions()
  const navigate = useNavigate()
  const projects = useWorkspace((s) => s.doc?.projects)
  const stories = projects ? storiesOf({ projects }) : []
  // Drawn maps are for worldbuilding: only story spaces offer them (D64).
  const isStory = useWorkspace((s) => s.doc?.space.kind === 'story')
  const choices = STYLES.filter((s) => s.style !== 'atlas' || isStory)

  useEffect(() => {
    if (open) {
      setTitle('')
      setStyle('branches')
      setLook('illustrated')
      setStory(storyId ?? '')
    }
  }, [open, storyId])

  function submit() {
    const r = perform('New map', (ctx, d) =>
      style === 'atlas' && isStory
        ? createAtlas(d!, { title, look, storyId: story || null }, ctx)
        : createMap(d!, { title, style, storyId: story || null }, ctx),
    )
    if (!r) return
    onOpenChange(false)
    navigate(`/space/${spaceId}/map/${r.map.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New map"
      description={
        style === 'atlas'
          ? 'Draw the world: towns, roads, rivers and rooms — and pin your places and people on it.'
          : 'A map is for thinking out loud: ideas, people, places — and how they connect.'
      }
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
      <fieldset className={styles.styles} data-count={choices.length}>
        <legend className={styles.legend}>How should it work?</legend>
        {choices.map((s) => (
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
              {s.style === 'branches' ? (
                <BranchesPicture />
              ) : s.style === 'atlas' ? (
                <AtlasPicture />
              ) : (
                <WhiteboardPicture />
              )}
            </span>
            <span className={styles.styleLabel}>{s.label}</span>
            <span className={styles.styleDesc}>{s.description}</span>
            {s.style === style && <Check size={16} className={styles.check} aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
      {style === 'atlas' && isStory && (
        <label className={styles.lookField}>
          <span>Look</span>
          <select value={look} onChange={(e) => setLook(e.target.value as AtlasLook)}>
            {ATLAS_LOOKS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label} — {l.description}
              </option>
            ))}
          </select>
        </label>
      )}
      {stories.length > 0 && (
        <label className={styles.lookField}>
          <span>Story</span>
          <select value={story} onChange={(e) => setStory(e.target.value)}>
            <option value="">No story — for the whole space</option>
            {stories.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title || 'Untitled story'}
              </option>
            ))}
          </select>
        </label>
      )}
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

function AtlasPicture() {
  return (
    <svg viewBox="0 0 160 72" width="100%" height="72">
      <rect x="6" y="4" width="148" height="64" rx="6" fill="#ece0c3" />
      <path
        d="M10 52 C40 40 60 60 90 46 S140 30 150 36"
        fill="none"
        stroke="#2f7fc1"
        strokeWidth="3"
      />
      <path
        d="M22 22 L60 34 L104 24 L132 52"
        fill="none"
        stroke="#6d7480"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <path d="M40 30 l8 -12 l8 12 z M52 30 l7 -10 l7 10 z" fill="#b5a68f" stroke="#7d7163" />
      <rect x="98" y="16" width="12" height="10" fill="#d89a6a" stroke="#b8693a" />
      <circle cx="132" cy="52" r="4" fill="#c4416f" />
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
