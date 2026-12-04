/**
 * A text size box: type any size, or pick one of the set sizes from the list.
 * Used by the toolbar and Page setup, so both offer the same sizes.
 */
import { ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { parseTextSize, TEXT_SIZES } from '../core/pageSetup'
import styles from './SizeField.module.css'

export function SizeField({
  value,
  onChange,
  label = 'Text size',
  emptyLabel,
  compact,
}: {
  value: number | undefined
  /** undefined: back to the default (only when `emptyLabel` is given). */
  onChange: (size: number | undefined) => void
  label?: string
  /** Offer a "no size of its own" choice, shown with this name (e.g. "Default"). */
  emptyLabel?: string
  /** The toolbar's smaller look. */
  compact?: boolean
}) {
  const shown = value === undefined ? '' : String(value)
  const [text, setText] = useState(shown)
  // When the size changes from outside (another selection, the list), show it.
  const [was, setWas] = useState(shown)
  if (was !== shown) {
    setWas(shown)
    setText(shown)
  }

  const commit = () => {
    if (!text.trim()) {
      if (emptyLabel) onChange(undefined)
      else setText(shown)
      return
    }
    const n = parseTextSize(text)
    if (n === undefined) return setText(shown)
    setText(String(n))
    if (n !== value) onChange(n)
  }

  return (
    <span className={styles.box} data-compact={compact || undefined}>
      <input
        className={styles.input}
        aria-label={label}
        inputMode="decimal"
        value={text}
        placeholder={emptyLabel ?? ''}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Escape') {
            setText(shown)
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            // Step to the next set size up or down.
            e.preventDefault()
            const cur = parseTextSize(text) ?? value ?? 12
            const next =
              e.key === 'ArrowUp'
                ? TEXT_SIZES.find((s) => s > cur)
                : [...TEXT_SIZES].reverse().find((s) => s < cur)
            if (next !== undefined) {
              setText(String(next))
              onChange(next)
            }
          }
        }}
      />
      {!compact && <span className={styles.unit}>pt</span>}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className={styles.toggle} aria-label={`${label}: set sizes`}>
          <ChevronDown size={14} aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className={styles.list} align="end" sideOffset={4}>
            {emptyLabel && (
              <DropdownMenu.Item className={styles.item} onSelect={() => onChange(undefined)}>
                {emptyLabel}
              </DropdownMenu.Item>
            )}
            {TEXT_SIZES.map((s) => (
              <DropdownMenu.Item
                key={s}
                className={styles.item}
                data-current={s === value || undefined}
                onSelect={() => onChange(s)}
              >
                {s}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </span>
  )
}
