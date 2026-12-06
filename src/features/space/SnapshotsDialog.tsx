import { Camera, Download, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { safeName } from '../../core/exchange'
import type { SnapshotRecord, Space } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { saveFile } from '../../ui/download'
import { timeAgo } from '../../ui/format'
import { toast } from '../../ui/toast'
import styles from './SnapshotsDialog.module.css'

type Meta = Omit<SnapshotRecord, 'data'>

/**
 * Saved copies of a space, taken automatically once a day (and whenever you
 * ask). Restoring makes a separate copy, so the current space is never touched.
 */
export function SnapshotsDialog({
  space,
  open,
  onOpenChange,
}: {
  space: Space
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { listSnapshots, takeSnapshot, restoreSnapshot, snapshotBytes } = useActions()
  const navigate = useNavigate()
  const [items, setItems] = useState<Meta[] | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = () => listSnapshots(space.id).then(setItems)
  useEffect(() => {
    if (open) void listSnapshots(space.id).then(setItems)
  }, [open, space.id, listSnapshots])

  async function snapNow() {
    setBusy(true)
    await takeSnapshot(space.id, 'manual')
    await refresh()
    setBusy(false)
    toast('Snapshot saved')
  }

  async function restore(id: string) {
    setBusy(true)
    const copy = await restoreSnapshot(id)
    setBusy(false)
    if (copy) {
      onOpenChange(false)
      toast(`Restored as “${copy.title}”. Your current space is unchanged.`)
      navigate(`/space/${copy.id}`)
    }
  }

  async function download(snap: Meta) {
    const bytes = await snapshotBytes(snap.id)
    if (!bytes) return
    const date = new Date(snap.createdAt).toISOString().slice(0, 10)
    await saveFile(bytes, `${safeName(space.title)} ${date}.storyworld`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Snapshots"
      description="A copy of this space is saved on this computer once a day. Restoring creates a separate copy — nothing here is ever overwritten."
      width="md"
      footer={
        <>
          <Button variant="secondary" onClick={snapNow} disabled={busy}>
            <Camera size={15} aria-hidden="true" /> Take a snapshot now
          </Button>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </>
      }
    >
      {items === null ? null : items.length === 0 ? (
        <p className={styles.empty}>No snapshots yet — the first one is taken today.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((x) => (
            <li key={x.id} className={styles.row}>
              <span className={styles.when}>
                {new Date(x.createdAt).toLocaleString(undefined, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
              <span className={styles.meta}>
                {x.reason === 'auto' ? 'Daily' : 'Saved by you'} · {timeAgo(x.createdAt)} ·{' '}
                {Math.max(1, Math.round(x.size / 1024))} KB
              </span>
              <Button size="sm" variant="ghost" onClick={() => download(x)} aria-label="Download">
                <Download size={14} aria-hidden="true" />
              </Button>
              <Button size="sm" variant="secondary" onClick={() => restore(x.id)} disabled={busy}>
                <RotateCcw size={14} aria-hidden="true" /> Restore as copy
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
