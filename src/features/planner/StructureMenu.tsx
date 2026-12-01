/**
 * The story's structure (D48): rename its units ("Chapter" → "Issue"), add its
 * own (Episode, Level…), and save its shape as a template for other stories.
 */
import { LayoutTemplate, Plus, Rows3, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { newId } from '../../core/ids'
import type { PlanUnit, StoryPlan } from '../../core/model/types'
import {
  BUILTIN_UNITS,
  frameworkFromPlan,
  saveFramework,
  setUnits,
  unitsOf,
  updatePlan,
} from '../../core/plans'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Menu } from '../../ui/Menu'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import styles from './Planner.module.css'

export function StructureMenu({
  plan,
  storyTitle,
  trigger,
}: {
  plan: StoryPlan
  storyTitle: string
  /** Replaces the "Structure" button (the overview's outline panel uses its own). */
  trigger?: ReactNode
}) {
  const [dialog, setDialog] = useState<'units' | 'save' | null>(null)
  return (
    <>
      <Menu
        align="end"
        trigger={
          trigger ?? (
            <Button variant="ghost" size="sm" aria-label="Structure" title="Structure">
              <Rows3 size={14} aria-hidden="true" /> Structure
            </Button>
          )
        }
        items={[
          {
            label: 'Units & names…',
            icon: Rows3,
            opensDialog: true,
            onSelect: () => setDialog('units'),
          },
          {
            label: 'Save as a template…',
            icon: LayoutTemplate,
            opensDialog: true,
            onSelect: () => setDialog('save'),
          },
        ]}
      />
      <UnitsDialog plan={plan} open={dialog === 'units'} onClose={() => setDialog(null)} />
      <SaveTemplateDialog
        plan={plan}
        storyTitle={storyTitle}
        open={dialog === 'save'}
        onClose={() => setDialog(null)}
      />
    </>
  )
}

/** Built-in units (rename them) and the story's own units (add, rename, remove). */
function UnitsDialog({
  plan,
  open,
  onClose,
}: {
  plan: StoryPlan
  open: boolean
  onClose: () => void
}) {
  const { perform } = useActions()
  const [rows, setRows] = useState<Array<PlanUnit & { custom: boolean }>>([])
  const [wasOpen, setWasOpen] = useState(false)
  if (open && !wasOpen) {
    setWasOpen(true)
    setRows(
      unitsOf(plan)
        .filter((u) => u.key !== 'note')
        .map((u) => ({ key: u.key, label: u.label, custom: u.custom })),
    )
  }
  if (!open && wasOpen) setWasOpen(false)

  function save() {
    perform('Edit units', (ctx, d) => updatePlan(d!, plan.id, setUnits(rows), ctx))
    onClose()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Units & names"
      description="What this story is made of. Rename any unit, or add your own — units can sit inside each other in any order; scenes are where the writing goes."
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save
          </Button>
        </>
      }
    >
      <ul className={styles.unitRows}>
        {rows.map((r, i) => (
          <li key={r.key}>
            <input
              value={r.label}
              aria-label={`Name for ${BUILTIN_UNITS.find((b) => b.key === r.key)?.label ?? 'unit'}`}
              placeholder={BUILTIN_UNITS.find((b) => b.key === r.key)?.label ?? 'Unit name'}
              onChange={(e) =>
                setRows((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
              }
            />
            {r.custom ? (
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Remove ${r.label || 'unit'}`}
                onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
              >
                <X size={14} />
              </Button>
            ) : (
              <span className={styles.unitBuiltin}>
                {BUILTIN_UNITS.find((b) => b.key === r.key)!.label !== r.label
                  ? `was ${BUILTIN_UNITS.find((b) => b.key === r.key)!.label}`
                  : 'built in'}
              </span>
            )}
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        onClick={() => setRows((r) => [...r, { key: `u-${newId()}`, label: '', custom: true }])}
      >
        <Plus size={14} aria-hidden="true" /> Add a unit
      </Button>
    </Dialog>
  )
}

function SaveTemplateDialog({
  plan,
  storyTitle,
  open,
  onClose,
}: {
  plan: StoryPlan
  storyTitle: string
  open: boolean
  onClose: () => void
}) {
  const { perform } = useActions()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [wasOpen, setWasOpen] = useState(false)
  if (open && !wasOpen) {
    setWasOpen(true)
    setName(`${storyTitle || 'My'} structure`)
    setDescription('')
  }
  if (!open && wasOpen) setWasOpen(false)

  function save() {
    const f = frameworkFromPlan(plan, name, description, `saved-${newId()}`)
    perform('Save template', (ctx, d) => saveFramework(d!, f, ctx))
    toast(`Saved “${f.name}” — it’s offered when you plan a new story here`)
    onClose()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Save as a template"
      description="Keeps this story's acts, chapters and other units — with their titles and hints, not its scenes — to start other stories from."
      onSubmit={save}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Save template
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={name}
        autoFocus
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label="What it's good for (optional)"
        value={description}
        maxLength={140}
        onChange={(e) => setDescription(e.target.value)}
      />
    </Dialog>
  )
}
