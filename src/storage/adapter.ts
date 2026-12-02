import type { SpaceDoc } from '../core/doc'
import type { DocRevision, ID, ImageRecord, SnapshotRecord, Space } from '../core/model/types'
import type { Change } from '../core/patch'

/**
 * The only thing the app knows about where data lives (D5).
 * Today: IndexedDB. Later: files on disk or a cloud store — features don't change.
 */
export interface StorageAdapter {
  /** All spaces, including ones in the trash. */
  listSpaces(): Promise<Space[]>
  /** Everything in one space, or null if it doesn't exist. */
  loadSpace(spaceId: ID): Promise<SpaceDoc | null>
  /** Apply a batch of writes atomically: either all land or none do. */
  write(changes: readonly Change[]): Promise<void>
  /** Permanently delete a space and every record (and image) in it. */
  purgeSpace(spaceId: ID): Promise<void>
  /** Pictures are stored apart from the space data and loaded on demand. */
  putImage(image: ImageRecord): Promise<void>
  getImage(id: ID): Promise<ImageRecord | undefined>
  /** A document's saved versions (D67), newest first. Kept apart; loaded when asked for. */
  listRevisions(documentId: ID): Promise<DocRevision[]>
  putRevision(revision: DocRevision): Promise<void>
  deleteRevision(id: ID): Promise<void>
  /** Saved copies of a space, newest first (without their bytes). */
  listSnapshots(spaceId: ID): Promise<Array<Omit<SnapshotRecord, 'data'>>>
  getSnapshot(id: ID): Promise<SnapshotRecord | undefined>
  putSnapshot(snapshot: SnapshotRecord): Promise<void>
  deleteSnapshot(id: ID): Promise<void>
  /** Small app-level settings (e.g. last backup time). */
  getSetting<T>(key: string): Promise<T | undefined>
  setSetting<T>(key: string, value: T): Promise<void>
  close(): void
}
