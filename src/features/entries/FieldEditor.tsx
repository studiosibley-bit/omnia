import { ExternalLink, Plus, X } from 'lucide-react'
import { useState, type CSSProperties, type InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { parseFictionalDate } from '../../core/dates'
import { dayToIso, isoToDay, longDay, parseRealDate } from '../../core/realDates'
import type { SpaceDoc } from '../../core/doc'
import { fieldRefs } from '../../core/graph'
import type { Entity, EntityType, FictionalDate, Field, FieldValue } from '../../core/model/types'
import { addLink, createEntity, removeLink, setFieldValue } from '../../core/ops'
import { applyPatches, typesForNew } from '../../core/doc'
import { toast } from '../../ui/toast'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { EntityIcon } from '../../ui/icons'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { OutlineField } from '../outline/OutlineField'
import { EntityPicker } from './EntityPicker'
import { TagInput } from './TagInput'
import styles from './fields.module.css'

interface Props {
  doc: SpaceDoc
  entity: Entity
  field: Field
  /** id of the label element, for aria-labelledby */
  labelId: string
}

/** The value editor for one field, chosen by the field's kind. */
export function FieldEditor({ doc, entity, field, labelId }: Props) {
  const { perform } = useActions()
  const set = (value: FieldValue) =>
    perform(`Edit ${field.label}`, (ctx, d) => setFieldValue(d!, entity.id, field.id, value, ctx), {
      coalesceKey: `field:${entity.id}:${field.id}`,
    })
  const common = { 'aria-labelledby': labelId, className: styles.input }

  switch (field.kind) {
    case 'text':
      return (
        <MentionTextarea
          {...common}
          singleLine
          value={asString(field.value)}
          onChange={set}
          placeholder="Empty"
        />
      )

    case 'longText':
      return (
        <MentionTextarea
          {...common}
          className={`${styles.input} ${styles.long}`}
          value={asString(field.value)}
          onChange={set}
          placeholder="Write something…"
        />
      )

    case 'number':
      return (
        <DraftInput
          {...common}
          inputMode="decimal"
          value={typeof field.value === 'number' ? String(field.value) : ''}
          placeholder="Empty"
          onCommit={(text) => {
            const t = text.trim().replace(/,/g, '')
            if (t === '') set(null)
            else if (Number.isFinite(Number(t))) set(Number(t))
          }}
        />
      )

    case 'date': {
      const date = field.value as FictionalDate | null
      // Planning and research use real calendar dates ("tomorrow", "fri", "14 March");
      // story worlds keep free-form fictional dates ("412 AE").
      const real = doc.space.kind !== 'story'
      const parse = (text: string): FictionalDate | null => {
        const t = text.trim()
        if (!t) return null
        if (real) {
          const day = parseRealDate(t)
          if (day !== null) return { label: t, sort: day, iso: dayToIso(day) }
        }
        return parseFictionalDate(t)
      }
      return (
        <DraftInput
          {...common}
          value={date?.label ?? ''}
          placeholder={
            real ? 'Try “tomorrow”, “fri” or “14 March”' : 'Any date, e.g. Spring 412 AE'
          }
          onCommit={(text) => set(parse(text))}
          onDone={() => {
            // Once you leave the field, "fri" is written out as the actual date.
            if (date?.iso) {
              const day = isoToDay(date.iso)
              if (day !== null && date.label !== longDay(day)) set({ ...date, label: longDay(day) })
            }
          }}
        />
      )
    }

    case 'tags':
      return (
        <TagInput
          label={field.label}
          tags={Array.isArray(field.value) ? field.value : []}
          onChange={(tags) => set(tags)}
          placeholder="Add…"
        />
      )

    case 'select': {
      const value = asString(field.value)
      const options = field.options ?? []
      return (
        <select
          {...common}
          className={`${styles.input} ${styles.select}`}
          value={value}
          onChange={(e) => set(e.target.value)}
          data-empty={value === '' || undefined}
        >
          <option value="">—</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {value && !options.includes(value) && <option value={value}>{value}</option>}
        </select>
      )
    }

    case 'checkbox':
      return (
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            aria-labelledby={labelId}
            checked={field.value === true}
            onChange={(e) => set(e.target.checked)}
          />
          <span>{field.value === true ? 'Yes' : 'No'}</span>
        </label>
      )

    case 'url': {
      const url = asString(field.value)
      const safe = safeUrl(url)
      return (
        <div className={styles.urlRow}>
          <AutoTextarea
            {...common}
            singleLine
            value={url}
            onChange={set}
            placeholder="https://…"
            spellCheck={false}
          />
          {safe && (
            <a
              href={safe}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.urlOpen}
              aria-label="Open link in browser"
            >
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      )
    }

    case 'entityRef':
      return <RefEditor doc={doc} entity={entity} field={field} />

    case 'outline':
      return <OutlineField entity={entity} field={field} label={field.label} />
  }
}

/** Entry-reference fields: the value is stored as links tagged with this field (D8). */
function RefEditor({ doc, entity, field }: { doc: SpaceDoc; entity: Entity; field: Field }) {
  const { perform } = useActions()
  const refs = fieldRefs(doc, entity.id, field.id)
  const exclude = new Set([entity.id, ...refs.map((r) => r.other.id)])
  const createType = typeForRef(doc, entity, field)

  return (
    <div className={styles.refs}>
      {refs.map(({ link, other }) => {
        const type = doc.entityTypes[other.typeId]
        return (
          <span
            key={link.id}
            className={styles.ref}
            style={{ '--cat': `var(--color-cat-${type?.color ?? 'violet'})` } as CSSProperties}
          >
            <EntityIcon name={type?.icon ?? 'StickyNote'} size={13} />
            <Link to={`/space/${doc.space.id}/entry/${other.id}`}>{other.title || 'Untitled'}</Link>
            <button
              type="button"
              className={styles.tagRemove}
              aria-label={`Remove ${other.title} from ${field.label}`}
              onClick={() =>
                perform(`Remove from ${field.label}`, (_ctx, d) => removeLink(d!, link.id))
              }
            >
              <X size={12} />
            </button>
          </span>
        )
      })}
      <EntityPicker
        doc={doc}
        exclude={exclude}
        label={`Choose an entry for ${field.label}`}
        onPick={(toId) =>
          perform(`Set ${field.label}`, (ctx, d) =>
            addLink(d!, { fromId: entity.id, toId, kind: field.label, fieldId: field.id }, ctx),
          )
        }
        // Any kind of entry can be made right here — the field's own kind
        // first ("Project" → a project), then people, then the rest.
        createTypes={typesForNew(doc, createType?.id)}
        onCreate={(title, typeId) => {
          const t = doc.entityTypes[typeId ?? createType?.id ?? '']
          if (!t) return
          perform(`Create ${title}`, (ctx, d) => {
            const made = createEntity(d!, { typeId: t.id, title }, ctx)
            const link = addLink(
              applyPatches(d!, made.patches),
              {
                fromId: entity.id,
                toId: made.entity.id,
                kind: field.label,
                fieldId: field.id,
              },
              ctx,
            )
            return [...made.patches, ...link.patches]
          })
          toast(`Created “${title}” as a ${t.name.toLowerCase()}`)
        }}
        trigger={
          <button type="button" className={styles.refAdd}>
            <Plus size={13} aria-hidden="true" /> {refs.length === 0 ? 'Choose…' : 'Add'}
          </button>
        }
      />
    </div>
  )
}

/**
 * An input that keeps exactly what you type while focused (so "1." or a
 * trailing space survive), committing a parsed value on every keystroke.
 */
function DraftInput({
  value,
  onCommit,
  onDone,
  ...rest
}: { value: string; onCommit: (text: string) => void; onDone?: () => void } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
>) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      {...rest}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(e) => {
        setDraft(e.target.value)
        onCommit(e.target.value)
      }}
      onBlur={() => {
        setDraft(null)
        onDone?.()
      }}
    />
  )
}

function asString(v: FieldValue): string {
  return typeof v === 'string' ? v : ''
}

/** Only open http(s) and mailto links — never javascript: or file: URLs. */
export function safeUrl(text: string): string | null {
  const t = text.trim()
  if (!t) return null
  // A bare email address opens the email app.
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return `mailto:${t}`
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  try {
    const url = new URL(withScheme)
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

/**
 * When you type a new name into an entry-link field, what should it become?
 * "Leader" → a Character (or Person), "Headquarters" → a Location, "Part of" →
 * the same type as this entry, "Project" → a Project. Otherwise: same type.
 */
export function typeForRef(doc: SpaceDoc, entity: Entity, field: Field): EntityType | undefined {
  const live = Object.values(doc.entityTypes).filter((t) => t.deletedAt === undefined)
  const first = (...keys: string[]) =>
    keys.map((k) => live.find((t) => t.presetKey === k)).find((t) => t !== undefined)
  const own = doc.entityTypes[entity.typeId]
  switch (field.key) {
    case 'leader':
    case 'owner':
      return first('character', 'person') ?? own
    case 'where':
      return first('location', 'place') ?? own
    case 'project':
      return first('project') ?? own
    default:
      return own
  }
}
