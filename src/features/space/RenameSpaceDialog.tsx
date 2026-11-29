import { useEffect, useState } from 'react'
import type { Space } from '../../core/model/types'
import { updateSpace } from '../../core/ops'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/TextField'

/** Rename a space (from the library card or the space's own menu). */
export function RenameSpaceDialog({
  space,
  onClose,
}: {
  space: Space | null
  onClose: () => void
}) {
  const [title, setTitle] = useState('')
  const { perform } = useActions()
  useEffect(() => {
    if (space) setTitle(space.title)
  }, [space])

  return (
    <Dialog
      open={space !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Rename space"
      onSubmit={() => {
        if (space) perform('Rename space', (ctx) => updateSpace(space, { title }, ctx))
        onClose()
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            Rename
          </Button>
        </>
      }
    >
      <TextField
        label="Name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        maxLength={120}
      />
    </Dialog>
  )
}
