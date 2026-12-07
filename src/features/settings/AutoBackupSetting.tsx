/**
 * Automatic backups (D103): on or off, where they go, when the last one was,
 * and "Show the folder". Only in the desktop app — a browser can't write to a
 * folder, so there the weekly reminder stays.
 */
import { FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { KEEP_DAILY_DAYS, KEEP_NEWEST } from '../../core/autoBackup'
import {
  AUTO_SETTING,
  LAST_AUTO_SETTING,
  backupFolderPath,
  canAutoBackup,
  showBackupFolder,
  writeAutoBackup,
} from '../../state/autoBackup'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { timeAgo } from '../../ui/format'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import styles from './SettingsPage.module.css'

export function AutoBackupSetting() {
  const { backupAll, getSetting, setSetting } = useActions()
  const [on, setOn] = useState(true)
  const [last, setLast] = useState<number | undefined>()
  const [folder, setFolder] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!canAutoBackup()) return
    let live = true
    void Promise.all([
      getSetting<boolean>(AUTO_SETTING),
      getSetting<number>(LAST_AUTO_SETTING),
      backupFolderPath().catch(() => ''),
    ]).then(([o, l, f]) => {
      if (!live) return
      setOn(o !== false)
      setLast(l)
      setFolder(f)
    })
    return () => {
      live = false
    }
  }, [getSetting])

  if (!canAutoBackup()) return null

  const choose = (next: 'on' | 'off') => {
    setOn(next === 'on')
    void setSetting(AUTO_SETTING, next === 'on')
  }

  async function now() {
    setBusy(true)
    try {
      const at = await writeAutoBackup(backupAll)
      await setSetting(LAST_AUTO_SETTING, at)
      setLast(at)
      toast('Backed up to your Omnia Backups folder.')
    } catch {
      toast('That backup didn’t work. Try “Back up everything” below instead.', { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.row}>
      <div>
        <h3 className={styles.label}>Automatic backups</h3>
        <p className={styles.hint}>
          While you work, Omnia saves a backup of everything to{' '}
          <strong>{folder || 'Documents/Omnia Backups'}</strong> — at most once an hour, and when
          you switch away after changes. It keeps the newest {KEEP_NEWEST}, plus one a day for{' '}
          {KEEP_DAILY_DAYS} days. If your Documents folder syncs to iCloud or OneDrive, you get a
          copy off this computer too.{' '}
          {on && (
            <strong>{last ? `Last one ${timeAgo(last)}.` : 'No automatic backup yet.'}</strong>
          )}
        </p>
        <div className={styles.actions}>
          <Button variant="ghost" size="sm" onClick={() => void showBackupFolder()}>
            <FolderOpen size={14} aria-hidden="true" /> Show the folder
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void now()} disabled={busy}>
            {busy ? 'Backing up…' : 'Back up there now'}
          </Button>
        </div>
      </div>
      <Segmented
        label="Automatic backups"
        options={[
          { value: 'on', label: 'On' },
          { value: 'off', label: 'Off' },
        ]}
        value={on ? 'on' : 'off'}
        onChange={choose}
      />
    </div>
  )
}
