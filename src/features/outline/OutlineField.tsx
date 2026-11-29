import { forwardRef } from 'react'
import { newId } from '../../core/ids'
import type { Entity, Field, ID, Outline } from '../../core/model/types'
import { isOutline } from '../../core/outline'
import { setFieldByKey, setFieldValue } from '../../core/ops'
import { useActions } from '../../state/react'
import { OutlineEditor, type OutlineEditorHandle } from './OutlineEditor'

const BODY_DEF = { key: 'body', label: 'Body', kind: 'outline' } as const

/**
 * An outline stored in one of an entry's fields, wired to saving and undo.
 * With no `field`, edits create the entry's main "body" outline on first use.
 */
export const OutlineField = forwardRef<
  OutlineEditorHandle,
  {
    entity: Entity
    field: Field | undefined
    label: string
    zoomId?: ID | null
    onZoom?: (id: ID | null) => void
    numbered?: boolean
    placeholder?: string
    onExitTop?: () => void
  }
>(function OutlineField({ entity, field, ...rest }, ref) {
  const { perform, undo, redo } = useActions()
  const value: Outline = field && isOutline(field.value) ? field.value : { nodes: [] }

  return (
    <OutlineEditor
      ref={ref}
      {...rest}
      value={value}
      newId={newId}
      onUndo={() => undo()}
      onRedo={() => redo()}
      onChange={(next, label, coalesceKey) =>
        perform(
          label,
          (ctx, d) =>
            field
              ? setFieldValue(d!, entity.id, field.id, next, ctx)
              : setFieldByKey(d!, entity.id, BODY_DEF, next, ctx),
          coalesceKey ? { coalesceKey } : undefined,
        )
      }
    />
  )
})
