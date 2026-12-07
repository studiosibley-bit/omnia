/**
 * Automatic backups (D103, review P1-1): in the desktop app, a backup file of
 * everything is written to Documents/Omnia Backups on its own — at most once
 * an hour while you're working, and when you switch away from Omnia after
 * changes. The newest 10 are kept, plus one a day for a month.
 *
 * These are the pure rules; `state/autoBackup` does the writing.
 */

export const BACKUP_FOLDER = 'Omnia Backups'
/** At most one automatic backup this often while you're writing. */
export const AUTO_EVERY_MS = 60 * 60_000
/** Switching away from Omnia backs up if it's been at least this long. */
export const AUTO_ON_LEAVE_MS = 10 * 60_000
export const KEEP_NEWEST = 10
export const KEEP_DAILY_DAYS = 30

const pad = (n: number) => String(n).padStart(2, '0')

/** "Omnia backup 2026-12-07 at 14.05.zip", in local time. */
export function autoBackupName(at: number): string {
  const d = new Date(at)
  return `Omnia backup ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} at ${pad(d.getHours())}.${pad(d.getMinutes())}.zip`
}

const NAME = /^Omnia backup (\d{4})-(\d\d)-(\d\d) at (\d\d)\.(\d\d)\.zip$/

/** When an automatic backup was made, from its name; undefined for any other file. */
export function autoBackupTime(name: string): number | undefined {
  const m = NAME.exec(name)
  if (!m) return undefined
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number]
  return new Date(y, mo - 1, d, h, mi).getTime()
}

/** Is an automatic backup due? Only after changes since the last one. */
export function autoBackupDue(opts: {
  lastAutoAt: number | undefined
  lastEditAt: number | undefined
  now: number
  leaving?: boolean
}): boolean {
  const { lastAutoAt, lastEditAt, now, leaving } = opts
  if (!lastEditAt) return false
  if (lastAutoAt && lastEditAt <= lastAutoAt) return false
  if (!lastAutoAt) return true
  return now - lastAutoAt >= (leaving ? AUTO_ON_LEAVE_MS : AUTO_EVERY_MS)
}

/**
 * Which automatic backups to delete: everything but the newest 10 and the
 * newest of each day in the last 30. Files that aren't ours are never listed.
 */
export function backupsToRemove(names: string[], now: number): string[] {
  const ours = names
    .map((name) => ({ name, at: autoBackupTime(name) }))
    .filter((x): x is { name: string; at: number } => x.at !== undefined)
    .sort((a, b) => b.at - a.at)
  const keep = new Set(ours.slice(0, KEEP_NEWEST).map((x) => x.name))
  const days = new Set<string>()
  for (const x of ours) {
    if (now - x.at > KEEP_DAILY_DAYS * 86_400_000) continue
    const day = new Date(x.at).toDateString()
    if (days.has(day)) continue
    days.add(day)
    keep.add(x.name)
  }
  return ours.filter((x) => !keep.has(x.name)).map((x) => x.name)
}
