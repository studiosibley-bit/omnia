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

/*
 * Fitting a box to its text means measuring it, and measuring right after
 * another box changed size makes the browser lay the page out again. With
 * hundreds of boxes (a full-length book's outline: 380 lines) that froze the
 * page for over a second (review P1-8, D109). So boxes that need fitting are
 * gathered up and fitted together, before the page is drawn: every box reset,
 * then every box measured (one layout), then every height set.
 */
const waiting = new Set<HTMLTextAreaElement>()

function fitLater(el: HTMLTextAreaElement) {
  if (waiting.size === 0) queueMicrotask(fitAll)
  waiting.add(el)
}

function fitAll() {
  const els = [...waiting].filter((el) => el.isConnected)
  waiting.clear()
  for (const el of els) el.style.height = 'auto'
  const heights = els.map((el) => el.scrollHeight)
  els.forEach((el, i) => {
    el.style.height = `${heights[i]}px`
  })
}

/** A borderless textarea that grows with its content — the editing surface for entries. */
export const AutoTextarea = forwardRef<HTMLTextAreaElement, Props>(function AutoTextarea(
  { value, onChange, singleLine, onEnter, onKeyDown, rows = 1, ...rest },
  forwarded,
) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(forwarded, () => ref.current!, [])

  useLayoutEffect(() => {
    if (ref.current) fitLater(ref.current)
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
      fitLater(el)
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
