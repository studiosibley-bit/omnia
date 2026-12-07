/**
 * A text box that understands @-mentions.
 *
 * Type "@" and part of a name to link to an entry (or create one). Mentions
 * show as tinted chips with the entry's current name; ⌘/Ctrl-click one to open
 * it. Under the hood it's still a plain <textarea> — the chips are drawn by a
 * mirror layer behind it — so typing, IME, spell-check and the outliner's
 * keyboard handling all behave exactly like a normal text box.
 */
import { Plus } from 'lucide-react'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import {
  activeQuery,
  fromShown,
  insertMention,
  reconcile,
  toShown,
  type MentionSpan,
} from '../../core/mentions'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { EntityIcon } from '../../ui/icons'
import { useMentions, type MentionItem } from './MentionContext'
import styles from './MentionTextarea.module.css'

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  /** Stored text (with mention tokens). */
  value: string
  onChange: (stored: string) => void
  singleLine?: boolean
  onEnter?: () => void
}

export type MentionOption =
  | { kind: 'entry'; item: MentionItem }
  | { kind: 'create'; title: string; typeId: string; typeName: string }
type Option = MentionOption

/** What "@" + `query` offers: matching entries, then "Create “…” as …" for each type. */
export function mentionOptions(api: ReturnType<typeof useMentions>, query: string): Option[] {
  const found = api.search(query).map((item) => ({ kind: 'entry' as const, item }))
  const q = query.trim()
  const exact = found.some((o) =>
    [o.item.title, o.item.alias ?? ''].some((n) => n.toLowerCase() === q.toLowerCase()),
  )
  const creates =
    q && !exact
      ? api.createTypes().map((t) => ({
          kind: 'create' as const,
          title: q,
          typeId: t.id,
          typeName: t.name,
        }))
      : []
  return [...found, ...creates]
}

export const MentionTextarea = forwardRef<HTMLTextAreaElement, Props>(function MentionTextarea(
  { value, onChange, onKeyDown, onClick, className, ...rest },
  forwarded,
) {
  const api = useMentions()
  const ref = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(forwarded, () => ref.current!, [])

  const shown = useMemo(() => toShown(value, api.titleOf), [value, api])
  const [query, setQuery] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const pendingCaret = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (pendingCaret.current === null || !ref.current) return
    ref.current.setSelectionRange(pendingCaret.current, pendingCaret.current)
    pendingCaret.current = null
  })

  const options: Option[] = useMemo(
    () => (query ? mentionOptions(api, query.query) : []),
    [query, api],
  )

  function updateQuery(text: string, caret: number, spans: readonly MentionSpan[]) {
    const q = activeQuery(text, caret, spans)
    // Only a different search starts the list from the top again. (onSelect
    // also fires on arrow keys; resetting then made ↓ / ↑ do nothing.)
    const same = q && query && q.start === query.start && q.query === query.query
    setQuery(q)
    if (!same) setActive(0)
  }

  function handleChange(nextShown: string) {
    const spans = reconcile(shown.text, shown.spans, nextShown)
    onChange(fromShown(nextShown, spans))
    const caret = ref.current?.selectionStart ?? nextShown.length
    updateQuery(nextShown, caret, spans)
  }

  function choose(option: Option) {
    if (!query) return
    const caret = ref.current?.selectionStart ?? shown.text.length
    let id: string | null
    let label: string
    if (option.kind === 'entry') {
      id = option.item.id
      label = option.item.title
    } else {
      id = api.create(option.title, option.typeId)
      label = option.title
    }
    if (!id) return
    const r = insertMention(shown.text, shown.spans, query.start, caret, id, label)
    pendingCaret.current = r.caret
    setQuery(null)
    onChange(fromShown(r.text, r.spans))
    ref.current?.focus()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (query && options.length > 0 && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const d = e.key === 'ArrowDown' ? 1 : -1
        setActive((a) => (a + d + options.length) % options.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        choose(options[active]!)
        return
      }
    }
    if (query && e.key === 'Escape') {
      e.preventDefault()
      setQuery(null)
      return
    }
    onKeyDown?.(e)
  }

  const hasMentions = shown.spans.length > 0

  return (
    <div className={styles.wrap} data-mentions={hasMentions || undefined}>
      {hasMentions && (
        <div className={`${className ?? ''} ${styles.mirror}`} aria-hidden="true">
          {renderMirror(shown.text, shown.spans, api.isLive)}
          {'​'}
        </div>
      )}
      <AutoTextarea
        ref={ref}
        {...rest}
        className={`${className ?? ''} ${hasMentions ? styles.overlay : ''}`}
        value={shown.text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={(e) => {
          setQuery(null)
          rest.onBlur?.(e)
        }}
        onSelect={(e) => {
          const el = e.currentTarget
          if (query) updateQuery(el.value, el.selectionStart, shown.spans)
        }}
        onClick={(e) => {
          // Click a mention to open it (a click, not a drag-selection).
          const el = e.currentTarget
          if (el.selectionStart === el.selectionEnd) {
            const at = el.selectionStart
            const hit = shown.spans.find((s) =>
              e.metaKey || e.ctrlKey ? at >= s.start && at <= s.end : at > s.start && at < s.end,
            )
            if (hit && api.isLive(hit.id)) {
              e.preventDefault()
              api.open(hit.id)
              return
            }
          }
          onClick?.(e)
        }}
        role={query && options.length ? 'combobox' : undefined}
        aria-expanded={query && options.length ? true : undefined}
        aria-autocomplete={query ? 'list' : undefined}
      />
      {query && options.length > 0 && ref.current && (
        <Suggestions
          anchor={ref.current}
          caret={query.start}
          options={options}
          active={active}
          onHover={setActive}
          onChoose={choose}
        />
      )}
    </div>
  )
})

function renderMirror(
  text: string,
  spans: readonly MentionSpan[],
  isLive: (id: string) => boolean,
) {
  const out: React.ReactNode[] = []
  let at = 0
  spans.forEach((s, i) => {
    out.push(text.slice(at, s.start))
    out.push(
      <mark key={i} className={styles.mention} data-missing={!isLive(s.id) || undefined}>
        {text.slice(s.start, s.end)}
      </mark>,
    )
    at = s.end
  })
  out.push(text.slice(at))
  return out
}

/* ---------- The suggestion popup ---------- */

function Suggestions({
  anchor,
  caret,
  options,
  active,
  onHover,
  onChoose,
}: {
  anchor: HTMLTextAreaElement
  caret: number
  options: Option[]
  active: number
  onHover: (i: number) => void
  onChoose: (o: Option) => void
}) {
  const pos = caretPosition(anchor, caret)
  return (
    <MentionPopup
      pos={pos}
      options={options}
      active={active}
      onHover={onHover}
      onChoose={onChoose}
    />
  )
}

/** The list of entries to mention, drawn at `pos` (below or above the words, never over them). */
export function MentionPopup({
  pos,
  options,
  active,
  onHover,
  onChoose,
}: {
  pos: { left: number; top?: number; bottom?: number }
  options: Option[]
  active: number
  onHover: (i: number) => void
  onChoose: (o: Option) => void
}) {
  const pointer = useRef<{ x: number; y: number } | null>(null)
  return createPortal(
    <ul
      className={`${styles.popup} nodrag nopan nowheel`}
      role="listbox"
      aria-label="Mention an entry"
      style={{ left: pos.left, top: pos.top, bottom: pos.bottom }}
      // Keep focus in the text box, and keep these clicks to the list: it's
      // drawn outside, but React passes its events up to whatever holds the
      // text box (a map card would take the click and stop editing).
      onMouseDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {options.map((o, i) => (
        <li
          key={o.kind === 'entry' ? o.item.id : `create-${o.typeId}`}
          role="option"
          aria-selected={i === active}
          className={styles.option}
          // Only a real mouse movement picks an option — not a list that opens under a resting pointer.
          onMouseMove={(e) => {
            const was = pointer.current
            pointer.current = { x: e.clientX, y: e.clientY }
            if (!was || (was.x === e.clientX && was.y === e.clientY)) return
            if (i !== active) onHover(i)
          }}
          onClick={() => onChoose(o)}
        >
          {o.kind === 'entry' ? (
            <>
              <EntityIcon
                name={o.item.icon}
                size={15}
                style={{ color: `var(--color-cat-${o.item.color})` }}
              />
              <span className={styles.optionTitle}>
                {o.item.title}
                {o.item.alias && <span className={styles.optionAlias}> · “{o.item.alias}”</span>}
              </span>
              <span className={styles.optionMeta}>{o.item.typeName}</span>
            </>
          ) : (
            <>
              <Plus size={15} className={styles.optionMeta} aria-hidden="true" />
              <span className={styles.optionTitle}>
                Create “{o.title}” <span className={styles.optionMeta}>as {o.typeName}</span>
              </span>
            </>
          )}
        </li>
      ))}
    </ul>,
    document.body,
  )
}

/** Where on screen a character position in a textarea is (mirror-element technique). */
function caretPosition(
  el: HTMLTextAreaElement,
  index: number,
): { left: number; top?: number; bottom?: number } {
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const prop of [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'letterSpacing',
    'lineHeight',
    'paddingTop',
    'paddingLeft',
    'paddingRight',
    'borderTopWidth',
    'borderLeftWidth',
    'boxSizing',
    'textTransform',
    'wordSpacing',
  ] as const) {
    mirror.style[prop] = style[prop]
  }
  mirror.style.position = 'absolute'
  mirror.style.visibility = 'hidden'
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.overflowWrap = 'break-word'
  mirror.style.width = `${el.clientWidth}px`
  mirror.textContent = el.value.slice(0, index)
  const marker = document.createElement('span')
  marker.textContent = '​'
  mirror.appendChild(marker)
  document.body.appendChild(mirror)
  // The text box may be drawn smaller or larger than its own size (a zoomed map).
  const scale = el.offsetHeight ? rect.height / el.offsetHeight : 1
  const lineHeight = (parseFloat(style.lineHeight) || 20) * scale
  const left = rect.left + marker.offsetLeft * scale
  const lineTop = rect.top + marker.offsetTop * scale
  mirror.remove()
  const below = lineTop + lineHeight + 4
  // Never over the words being typed (DESIGN-SYSTEM §8): below the line if
  // there's room, otherwise above it.
  return below + 260 <= window.innerHeight
    ? { left: Math.min(left, window.innerWidth - 300), top: below }
    : { left: Math.min(left, window.innerWidth - 300), bottom: window.innerHeight - lineTop + 4 }
}
