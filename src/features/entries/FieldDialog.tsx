import {
  AlignLeft,
  CalendarDays,
  CircleDot,
  Hash,
  Link2,
  ListTree,
  Share2,
  SquareCheck,
  Tags,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FieldKind } from '../../core/model/types'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextArea, TextField } from '../../ui/TextField'
import styles from './FieldDialog.module.css'

export const FIELD_KIND_INFO: Record<FieldKind, { label: string; hint: string; icon: LucideIcon }> =
  {
    text: { label: 'Short text', hint: 'A name, a phrase, a number with units', icon: Type },
    longText: { label: 'Long text', hint: 'Paragraphs of description or notes', icon: AlignLeft },
    number: { label: 'Number', hint: 'Age, population, height…', icon: Hash },
    date: { label: 'Date', hint: 'Real or fictional — written your way', icon: CalendarDays },
    select: { label: 'Choice', hint: 'Pick one from a list you define', icon: CircleDot },
    tags: { label: 'List', hint: 'Several short values, like tags', icon: Tags },
    checkbox: { label: 'Checkbox', hint: 'Yes or no', icon: SquareCheck },
    url: { label: 'Web link', hint: 'A website or email address', icon: Link2 },
    entityRef: { label: 'Entry link', hint: 'Point to other entries in this space', icon: Share2 },
    outline: { label: 'Bullets', hint: 'Nested bullet points, like Workflowy', icon: ListTree },
  }

const KIND_ORDER: FieldKind[] = [
  'text',
  'longText',
  'number',
  'date',
  'select',
  'tags',
  'checkbox',
  'url',
  'entityRef',
  'outline',
]

export interface FieldDraft {
  label: string
  kind: FieldKind
  options?: string[]
}

/** Add a field, or edit an existing field's name and choices. */
export function FieldDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing; the kind can't change after creation. */
  initial?: FieldDraft
  onSave: (draft: FieldDraft) => void
}) {
  const editing = initial !== undefined
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<FieldKind>('text')
  const [options, setOptions] = useState('')

  useEffect(() => {
    if (!open) return
    setLabel(initial?.label ?? '')
    setKind(initial?.kind ?? 'text')
    setOptions((initial?.options ?? []).join('\n'))
  }, [open, initial])

  function submit() {
    const opts = options
      .split('\n')
      .map((o) => o.trim())
      .filter((o, i, all) => o && all.indexOf(o) === i)
    onSave({
      label: label.trim() || FIELD_KIND_INFO[kind].label,
      kind,
      ...(kind === 'select' ? { options: opts } : {}),
    })
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Edit field' : 'Add a field'}
      width="md"
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            {editing ? 'Save' : 'Add field'}
          </Button>
        </>
      }
    >
      <TextField
        label="Field name"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={FIELD_KIND_INFO[kind].label}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        maxLength={80}
      />

      {!editing && (
        <fieldset className={styles.kinds}>
          <legend className={styles.legend}>Kind</legend>
          {KIND_ORDER.map((k) => {
            const info = FIELD_KIND_INFO[k]
            const Icon = info.icon
            return (
              <label key={k} className={styles.kind} data-selected={k === kind}>
                <input
                  type="radio"
                  name="field-kind"
                  value={k}
                  checked={k === kind}
                  onChange={() => setKind(k)}
                  className="visually-hidden"
                />
                <Icon size={16} aria-hidden="true" />
                <span className={styles.kindText}>
                  <span className={styles.kindLabel}>{info.label}</span>
                  <span className={styles.kindHint}>{info.hint}</span>
                </span>
              </label>
            )
          })}
        </fieldset>
      )}

      {kind === 'select' && (
        <TextArea
          label="Choices"
          hint="One per line."
          value={options}
          onChange={(e) => setOptions(e.target.value)}
          rows={5}
        />
      )}
    </Dialog>
  )
}
