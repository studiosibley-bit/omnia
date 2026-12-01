import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type TextareaHTMLAttributes,
} from 'react'

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  value: string
  onChange: (value: string) => void
  /** Enter doesn't add a line; it calls onEnter instead (for titles). */
  singleLine?: boolean
  onEnter?: () => void
}

/** A borderless textarea that grows with its content — the editing surface for entries. */
export const AutoTextarea = forwardRef<HTMLTextAreaElement, Props>(function AutoTextarea(
  { value, onChange, singleLine, onEnter, onKeyDown, rows = 1, ...rest },
  forwarded,
) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(forwarded, () => ref.current!, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  // When the box gets narrower or wider (a window resize, a panel opening), its
  // text wraps differently — measure again so no line is ever cut off.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let width = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return
      width = el.clientWidth
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      onChange={(e) =>
        onChange(singleLine ? e.target.value.replace(/[\r\n]+/g, ' ') : e.target.value)
      }
      onKeyDown={(e) => {
        // The caller goes first (e.g. Enter picking an @-suggestion).
        onKeyDown?.(e)
        if (e.defaultPrevented) return
        if (singleLine && e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onEnter?.()
        }
      }}
      {...rest}
    />
  )
})
