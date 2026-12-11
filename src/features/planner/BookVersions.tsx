/**
 * Versions of the whole book (D127): keep one before a big revision (every scene's
 * writing, kept together under one name), then compare the story now with any of them,
 * scene by scene — what changed, what was written since, what was cut.
 */
import { GitCompare, History } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { bookChanges, bookVersions, type BookVersion, type SceneChange } from '../../core/compare'
import { newId } from '../../core/ids'
import type { ID, RichContent } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Menu, type MenuItem } from '../../ui/Menu'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { CompareDialog } from '../writing/CompareDialog'
import styles from './BookVersions.module.css'

export interface BookScene {
  title: string
  docId?: ID
  content: RichContent | null | undefined
}

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

const versionName = (v: BookVersion) => `${v.label || 'Kept'} · ${when(v.createdAt)}`

export function BookVersions({
  scenes,
  script,
  titleOf,
  disabled,
}: {
  scenes: BookScene[]
  script: boolean
  /** The title of a document no longer in the story (for scenes cut since). */
  titleOf: (docId: ID) => string
  disabled?: boolean
}) {
  const { listRevisions, keepRevision, flush } = useActions()
  const [versions, setVersions] = useState<BookVersion[]>([])
  const [keeping, setKeeping] = useState(false)
  const [name, setName] = useState('')
  const [shown, setShown] = useState<BookVersion | null>(null)
  const ids = useMemo(() => scenes.flatMap((s) => (s.docId ? [s.docId] : [])).join(','), [scenes])

  // Versions kept together, found from the story's documents' versions (again after keeping one).
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    void Promise.all(ids ? ids.split(',').map((id) => listRevisions(id)) : []).then((all) => {
      if (live) setVersions(bookVersions(all.flat()))
    })
    return () => {
      live = false
    }
  }, [ids, listRevisions, tick])

  async function keep() {
    const label = name.trim() || 'Version of the whole book'
    await flush() // the latest words first
    const batch = newId()
    let kept = 0
    for (const s of scenes) if (s.docId && (await keepRevision(s.docId, { label, batch }))) kept++
    setKeeping(false)
    setName('')
    setTick((t) => t + 1)
    toast(
      kept
        ? `Kept “${label}”: ${kept} ${kept === 1 ? 'scene' : 'scenes'}.`
        : 'There’s no writing to keep yet.',
    )
  }

  const items: MenuItem[] = [
    {
      label: script ? 'Keep a version of the whole script…' : 'Keep a version of the whole book…',
      opensDialog: true,
      onSelect: () => setKeeping(true),
    },
    ...versions.slice(0, 12).map((v) => ({
      label: `Compare with “${versionName(v)}”`,
      icon: GitCompare,
      opensDialog: true,
      onSelect: () => setShown(v),
    })),
  ]

  return (
    <>
      <Menu
        align="end"
        items={items}
        trigger={
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            title="Keep a version of every scene at once, and compare the story with it later"
          >
            <History size={14} aria-hidden="true" /> {script ? 'Script versions' : 'Book versions'}
          </Button>
        }
      />
      {keeping && (
        <Dialog
          open
          onOpenChange={(o) => !o && setKeeping(false)}
          title={script ? 'Keep a version of the whole script' : 'Keep a version of the whole book'}
          description="Every scene’s writing as it is now, kept together — before a big revision, so you can compare or go back scene by scene."
          onSubmit={() => void keep()}
          footer={
            <>
              <Button variant="ghost" onClick={() => setKeeping(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit">
                Keep version
              </Button>
            </>
          }
        >
          <TextField
            label="Name"
            value={name}
            placeholder="Before the second draft"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </Dialog>
      )}
      {shown && (
        <BookCompare
          version={shown}
          scenes={scenes}
          script={script}
          titleOf={titleOf}
          onClose={() => setShown(null)}
        />
      )}
    </>
  )
}

const STATUS: Record<SceneChange['status'], string> = {
  same: 'Unchanged',
  changed: 'Changed',
  new: 'Written since',
  cut: 'No longer in the story',
}

function BookCompare({
  version,
  scenes,
  script,
  titleOf,
  onClose,
}: {
  version: BookVersion
  scenes: BookScene[]
  script: boolean
  titleOf: (docId: ID) => string
  onClose: () => void
}) {
  const changes = useMemo(() => bookChanges(scenes, version, titleOf), [scenes, version, titleOf])
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<SceneChange | null>(null)
  const moved = changes.filter((c) => c.status !== 'same')
  const total = {
    added: moved.reduce((n, c) => n + c.added, 0),
    removed: moved.reduce((n, c) => n + c.removed, 0),
    changed: moved.length,
  }
  const rows = all ? changes : moved
  const summary = total.changed
    ? [
        `${total.changed} of ${changes.length} scenes changed`,
        total.added ? `${total.added.toLocaleString()} words put in` : '',
        total.removed ? `${total.removed.toLocaleString()} taken out` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Nothing has changed since.'

  return (
    <>
      <Dialog
        open={!open}
        onOpenChange={(o) => !o && onClose()}
        width="md"
        title={`Compare with “${version.label || 'Kept'}”`}
        description={`${when(version.createdAt)} → now. ${summary}`}
        footer={
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        }
      >
        <label className={styles.all}>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Show unchanged scenes too
        </label>
        {rows.length === 0 ? (
          <p className={styles.none}>Every scene is just as it was.</p>
        ) : (
          <ul className={styles.list}>
            {rows.map((c, i) => (
              <li key={i} className={styles.row} data-status={c.status}>
                <span className={styles.title}>{c.title || 'Untitled scene'}</span>
                <span className={styles.status}>
                  {STATUS[c.status]}
                  {c.added > 0 && <span className={styles.plus}> +{c.added.toLocaleString()}</span>}
                  {c.removed > 0 && (
                    <span className={styles.minus}> −{c.removed.toLocaleString()}</span>
                  )}
                </span>
                {c.status !== 'same' && (
                  <Button size="sm" variant="ghost" onClick={() => setOpen(c)}>
                    Compare
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Dialog>
      {open && (
        <CompareDialog
          title={open.title}
          before={open.before}
          after={open.after}
          beforeLabel={versionName(version)}
          afterLabel={open.status === 'cut' ? 'Now (cut)' : 'Now'}
          script={script}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
