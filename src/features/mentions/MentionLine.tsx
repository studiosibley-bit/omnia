import { forwardRef, type TextareaHTMLAttributes } from 'react'
import lineStyles from '../../ui/LineInput.module.css'
import { MentionTextarea } from './MentionTextarea'

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  value: string
  onChange: (value: string) => void
  onEnter?: () => void
}

/**
 * The one-line "add" box (like LineInput) with "@": mention an entry, or
 * create one right there. The value keeps the mention, so whatever is made
 * from it is connected to them.
 */
export const MentionLine = forwardRef<HTMLTextAreaElement, Props>(function MentionLine(
  { className, ...rest },
  ref,
) {
  return (
    <MentionTextarea
      ref={ref}
      {...rest}
      singleLine
      className={`${lineStyles.line} ${className ?? ''}`}
    />
  )
})
