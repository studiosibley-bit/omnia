/**
 * Writes the automatic backups (D103) in the desktop app: a backup file of
 * everything into Documents/Omnia Backups, then tidies old ones away. The
 * rules (when, what to keep) are in `core/autoBackup`. The browser version
 * can't write to a folder, so it keeps the weekly reminder instead.
 */
import { isTauri } from '@tauri-apps/api/core'
import { useEffect } from 'react'
import { BACKUP_FOLDER, autoBackupDue, autoBackupName, backupsToRemove } from '../core/autoBackup'
import { useActions } from './react'

export const AUTO_SETTING = 'autoBackup'
export const LAST_AUTO_SETTING = 'lastAutoBackupAt'

/** Are automatic backups possible here (the desktop app)? */
export const canAutoBackup = () => isTauri()

/** The folder's full path, for showing it. */
export async function backupFolderPath(): Promise<string> {
  const { documentDir, join } = await import('@tauri-apps/api/path')
  return join(await documentDir(), BACKUP_FOLDER)
}

/** Open the backups folder in Finder / Explorer. */
export async function showBackupFolder(): Promise<void> {
  const fs = await import('@tauri-apps/plugin-fs')
  const { revealItemInDir } = await import('@tauri-apps/plugin-opener')
  const base = { baseDir: fs.BaseDirectory.Document }
  if (!(await fs.exists(BACKUP_FOLDER, base)))
    await fs.mkdir(BACKUP_FOLDER, { ...base, recursive: true })
  const names = (await fs.readDir(BACKUP_FOLDER, base).catch(() => []))
    .map((e) => e.name)
    .filter((n) => n.endsWith('.zip'))
    .sort()
  const folder = await backupFolderPath()
  const { join } = await import('@tauri-apps/api/path')
  await revealItemInDir(names.length ? await join(folder, names[names.length - 1]!) : folder)
}

let running = false

/** Write one backup now and tidy up; resolves with when it was made. */
export async function writeAutoBackup(backupAll: () => Promise<Uint8Array>): Promise<number> {
  const fs = await import('@tauri-apps/plugin-fs')
  const base = { baseDir: fs.BaseDirectory.Document }
  if (!(await fs.exists(BACKUP_FOLDER, base)))
    await fs.mkdir(BACKUP_FOLDER, { ...base, recursive: true })
  const at = Date.now()
  await fs.writeFile(`${BACKUP_FOLDER}/${autoBackupName(at)}`, await backupAll(), base)
  const names = (await fs.readDir(BACKUP_FOLDER, base)).map((e) => e.name)
  for (const name of backupsToRemove(names, at))
    await fs.remove(`${BACKUP_FOLDER}/${name}`, base).catch(() => {})
  return at
}

/** Keeps automatic backups going while the app is open. Mount once. */
export function useAutoBackup() {
  const { backupAll, getSetting, setSetting } = useActions()
  useEffect(() => {
    if (!canAutoBackup()) return
    const check = async (leaving = false) => {
      if (running) return
      running = true
      try {
        const [on, lastAutoAt, lastEditAt] = await Promise.all([
          getSetting<boolean>(AUTO_SETTING),
          getSetting<number>(LAST_AUTO_SETTING),
          getSetting<number>('lastEditAt'),
        ])
        if (on === false) return
        if (!autoBackupDue({ lastAutoAt, lastEditAt, now: Date.now(), leaving })) return
        const at = await writeAutoBackup(backupAll)
        await setSetting(LAST_AUTO_SETTING, at)
      } catch (err) {
        // Never interrupt writing for this; Settings shows when the last one was.
        console.warn('Automatic backup failed', err)
      } finally {
        running = false
      }
    }
    const first = window.setTimeout(() => void check(), 30_000)
    const t = window.setInterval(() => void check(), 5 * 60_000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') void check(true)
    }
    const onBlur = () => void check(true)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('blur', onBlur)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('blur', onBlur)
    }
  }, [backupAll, getSetting, setSetting])
}
