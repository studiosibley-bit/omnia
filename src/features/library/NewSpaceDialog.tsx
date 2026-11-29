import { Check } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import type { SpaceKind } from '../../core/model/types'
import { createSpace } from '../../core/ops'
import { PRESETS, SPACE_KIND_INFO } from '../../core/presets'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { SPACE_KIND_ICONS } from '../../ui/icons'
import { TextField } from '../../ui/TextField'
import styles from './NewSpaceDialog.module.css'

const KINDS: SpaceKind[] = ['story', 'planning', 'research']

const PLACEHOLDERS: Record<SpaceKind, string> = {
  story: 'e.g. The Tidelands',
  planning: 'e.g. Garden & home projects',
  research: 'e.g. Victorian lighthouses',
}

export function NewSpaceDialog({
  open,
  onOpenChange,
  initialKind = 'story',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialKind?: SpaceKind
}) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<SpaceKind>(initialKind)
  const { perform } = useActions()
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      setTitle('')
      setKind(initialKind)
    }
  }, [open, initialKind])

  function submit() {
    const result = perform('Create space', (ctx) => createSpace({ title, kind }, ctx))
    if (!result) return
    onOpenChange(false)
    navigate(`/space/${result.space.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New space"
      description="A space holds everything for one world or one area of your life."
      width="md"
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Create space
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={PLACEHOLDERS[kind]}
        autoFocus
        maxLength={120}
      />

      <fieldset className={styles.kinds}>
        <legend className={styles.legend}>What is it for?</legend>
        {KINDS.map((k) => {
          const info = SPACE_KIND_INFO[k]
          const Icon = SPACE_KIND_ICONS[k]
          const selected = k === kind
          return (
            <label
              key={k}
              className={styles.kind}
              data-selected={selected}
              style={{ '--cat': `var(--color-cat-${info.color})` } as CSSProperties}
            >
              <input
                type="radio"
                name="space-kind"
                value={k}
                checked={selected}
                onChange={() => setKind(k)}
                className="visually-hidden"
              />
              <span className={styles.kindIcon}>
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className={styles.kindText}>
                <span className={styles.kindLabel}>{info.label}</span>
                <span className={styles.kindDesc}>{info.description}</span>
                <span className={styles.kindTypes}>
                  Starts with{' '}
                  {PRESETS[k]
                    .map((p) => p.pluralName)
                    .slice(0, 4)
                    .join(', ')}
                  …
                </span>
              </span>
              {selected && <Check size={16} className={styles.check} aria-hidden="true" />}
            </label>
          )
        })}
      </fieldset>
    </Dialog>
  )
}
