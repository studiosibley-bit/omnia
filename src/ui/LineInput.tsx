import { forwardRef, type TextareaHTMLAttributes } from 'react'
import { AutoTextarea } from './AutoTextarea'
import styles from './LineInput.module.css'

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  value: string
  onChange: (value: string) => void
  /** Enter (the text never holds line breaks; long text wraps instead). */
  onEnter?: () => void
}

/**
 * A one-line box for typing a sentence: it looks like an input, but long text
 * wraps onto the next line and the box grows, so you can always read what you
 * wrote. Enter adds/saves.
 */
export const LineInput = forwardRef<HTMLTextAreaElement, Props>(function LineInput(
  { className, onEnter, ...rest },
  ref,
) {
  return (
    <AutoTextarea
      ref={ref}
      {...rest}
      singleLine
      onEnter={onEnter}
      className={`${styles.line} ${className ?? ''}`}
    />
  )
})
