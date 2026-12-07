/** Automatic backups (D103): when they're due, and which old ones go. */
import { describe, expect, it } from 'vitest'
import {
  AUTO_EVERY_MS,
  AUTO_ON_LEAVE_MS,
  autoBackupDue,
  autoBackupName,
  autoBackupTime,
  backupsToRemove,
} from './autoBackup'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const now = new Date(2026, 11, 7, 14, 5).getTime()

describe('automatic backups', () => {
  it('names files by local time, and reads only its own names back', () => {
    expect(autoBackupName(now)).toBe('Omnia backup 2026-12-07 at 14.05.zip')
    expect(autoBackupTime(autoBackupName(now))).toBe(now)
    expect(autoBackupTime('Omnia backup 2026-12-07.zip')).toBeUndefined()
    expect(autoBackupTime('My novel.docx')).toBeUndefined()
  })

  it('is due only after changes, at most hourly, sooner when switching away', () => {
    expect(autoBackupDue({ lastAutoAt: undefined, lastEditAt: undefined, now })).toBe(false)
    expect(autoBackupDue({ lastAutoAt: undefined, lastEditAt: now - 1, now })).toBe(true)
    const last = now - AUTO_ON_LEAVE_MS
    // Nothing changed since the last one.
    expect(autoBackupDue({ lastAutoAt: last, lastEditAt: last - 1, now, leaving: true })).toBe(
      false,
    )
    expect(autoBackupDue({ lastAutoAt: last, lastEditAt: now - 1, now })).toBe(false)
    expect(autoBackupDue({ lastAutoAt: last, lastEditAt: now - 1, now, leaving: true })).toBe(true)
    expect(autoBackupDue({ lastAutoAt: now - AUTO_EVERY_MS, lastEditAt: now - 1, now })).toBe(true)
  })

  it('keeps the newest 10 and one a day for a month, and never touches other files', () => {
    const names: string[] = ['notes.txt', 'Omnia backup 2026-01-01.zip']
    // Hourly today (12), and three a day for the 40 days before.
    for (let h = 0; h < 12; h++) names.push(autoBackupName(now - h * HOUR))
    for (let d = 1; d <= 40; d++)
      for (const h of [1, 5, 9]) names.push(autoBackupName(now - d * DAY - h * HOUR))
    const gone = new Set(backupsToRemove(names, now))
    const kept = names.filter((n) => !gone.has(n) && autoBackupTime(n) !== undefined)
    expect(gone.has('notes.txt')).toBe(false)
    expect(gone.has('Omnia backup 2026-01-01.zip')).toBe(false)
    // Newest 10 today, plus the newest of each earlier day within 30 days (day 30 is just past it).
    for (let h = 0; h < 10; h++) expect(kept).toContain(autoBackupName(now - h * HOUR))
    expect(kept).toHaveLength(10 + 29)
    expect(kept).not.toContain(autoBackupName(now - 35 * DAY - HOUR))
  })
})
