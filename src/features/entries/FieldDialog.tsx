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
import { SIMPLE_KINDS, type FieldSuggestion } from '../../core/fieldSuggestions'
import type { FieldKind } from '../../core/model/types'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Segmented } from '../../ui/Segmented'
import { TextArea, TextField } from '../../ui/TextField'
import styles from './FieldDialog.module.css'

const KIND_ICON: Record<FieldKind, LucideIcon> = {
  text: Type,
  longText: AlignLeft,
  number: Hash,
  date: CalendarDays,
  select: CircleDot,
  tags: Tags,
  checkbox: SquareCheck,
  url: Link2,
  entityRef: Share2,
  outline: ListTree,
}

export interface FieldDraft {
  label: string
  kind: FieldKind
  options?: string[]
}

/**
 * Add a field — pick a ready-made one that suits this kind of entry, or name
 * your own (D37). Editing renames a field (and its choices, for choice fields).
 */
export function FieldDialog({
  open,
  onOpenChange,
  initial,
  suggestions = [],
  typeName,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing; the kind can't change after creation. */
  initial?: FieldDraft
  /** Ready-made fields for this kind of entry (adding only) — always all of them. */
  suggestions?: FieldSuggestion[]
  /** e.g. "People", for the heading over the suggestions. */
  typeName?: string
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

  function save(draft: FieldDraft) {
    onSave(draft)
    onOpenChange(false)
  }

  function submit() {
    const name = label.trim()
    if (!editing && !name) return
    const opts = options
      .split('\n')
      .map((o) => o.trim())
      .filter((o, i, all) => o && all.indexOf(o) === i)
    save({
      label: name || initial?.label || 'New field',
      kind,
      ...(kind === 'select' ? { options: opts } : {}),
    })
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
          <Button variant="primary" type="submit" disabled={!editing && !label.trim()}>
            {editing ? 'Save' : 'Add field'}
          </Button>
        </>
      }
    >
      {!editing && suggestions.length > 0 && (
        <section aria-label="Suggested fields">
          <h3 className={styles.legend}>{typeName ? `Useful for ${typeName}` : 'Suggested'}</h3>
          <div className={styles.suggestions}>
            {suggestions.map((s) => {
              const Icon = KIND_ICON[s.kind]
              return (
                <button
                  key={s.label}
                  type="button"
                  className={styles.suggestion}
                  onClick={() => save({ label: s.label, kind: s.kind })}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span className={styles.kindText}>
                    <span className={styles.kindLabel}>{s.label}</span>
                    <span className={styles.kindHint}>{s.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {!editing && <h3 className={styles.legend}>Something else</h3>}
      <TextField
        label={editing ? 'Field name' : 'Name'}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={editing ? undefined : 'e.g. Favourite food'}
        autoFocus={editing}
        onFocus={(e) => editing && e.currentTarget.select()}
        maxLength={80}
      />
      {!editing && (
        <Segmented
          label="What it holds"
          options={SIMPLE_KINDS.map((k) => ({ value: k.kind, label: k.label }))}
          value={SIMPLE_KINDS.some((k) => k.kind === kind) ? kind : 'text'}
          onChange={setKind}
        />
      )}

      {editing && kind === 'select' && (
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
