import {
  BookOpen,
  Clapperboard,
  FileText,
  Folder,
  GitBranch,
  GitFork,
  LayoutDashboard,
  Map as MapIcon,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { applyPatches, type SpaceDoc } from '../../core/doc'
import { purgeMap, restoreMap } from '../../core/maps'
import { readText } from '../../core/mentions'
import { purgeEntity, restoreEntity, type OpContext } from '../../core/ops'
import type { ID } from '../../core/model/types'
import type { Patch } from '../../core/patch'
import {
  purgePlan,
  purgeScene,
  purgeStory,
  restorePlan,
  restoreScene,
  restoreStory,
  storyContents,
  trashItems,
  type TrashItem,
} from '../../core/trash'
import { purgeDocument, restoreDocumentTree } from '../../core/writing'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/Dialog'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { toast } from '../../ui/toast'
import styles from './TrashPage.module.css'

const countLabel = (n: number) => plural(n, 'item', 'items')
const accent = { color: 'var(--color-accent)' }
const titleOf = (t: TrashItem) =>
  t.title ||
  (t.kind === 'scene' ? 'Untitled scene' : t.kind === 'story' ? 'Untitled story' : 'Untitled')

function restore(d: SpaceDoc, t: TrashItem, ctx: OpContext): Patch[] {
  switch (t.kind) {
    case 'entry':
      return restoreEntity(d, t.id, ctx)
    case 'document':
      return restoreDocumentTree(d, t.id, ctx)
    case 'map':
      return restoreMap(d, t.id, ctx)
    case 'story':
      return restoreStory(d, t.id, ctx)
    case 'plan':
      return restorePlan(d, t.id, ctx)
    case 'scene':
      return restoreScene(d, t.planId, t.id, ctx)
  }
}

function purge(d: SpaceDoc, t: TrashItem, ctx: OpContext): Patch[] {
  // Something may already be gone (it went with something else on the list).
  switch (t.kind) {
    case 'entry':
      return d.entities[t.id] ? purgeEntity(d, t.id) : []
    case 'document':
      return d.documents[t.id] ? purgeDocument(d, t.id) : []
    case 'map':
      return d.maps[t.id] ? purgeMap(d, t.id) : []
    case 'story':
      return d.projects[t.id] ? purgeStory(d, t.id) : []
    case 'plan':
      return d.plans[t.id] ? purgePlan(d, t.id) : []
    case 'scene':
      return d.plans[t.planId]?.trashedScenes?.some((s) => s.node.id === t.id)
        ? purgeScene(d, t.planId, t.id, ctx)
        : []
  }
}

/**
 * The space's Trash: entries, maps, writing, removed stories, deleted scenes
 * and plan versions (D83) — bring them back, or delete them for good.
 */
export function TrashPage() {
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const [confirm, setConfirm] = useState<TrashItem[] | null>(null)
  const trashed = trashItems(doc, (n) => readText(n.text))
  const storyName = (id: ID) => `“${doc.projects[id]?.title || 'Untitled story'}”`

  function purgeAll(items: TrashItem[]) {
    perform(items.length === 1 ? 'Delete forever' : 'Empty trash', (ctx, d) => {
      // One after another, each against the space as the last one left it.
      let now = d!
      const patches: Patch[] = []
      for (const t of items) {
        const step = purge(now, t, ctx)
        now = applyPatches(now, step)
        patches.push(...step)
      }
      return patches
    })
    toast(
      items.length === 1
        ? `Deleted “${titleOf(items[0]!)}” forever`
        : `Deleted ${countLabel(items.length)} forever`,
    )
  }

  function icon(t: TrashItem) {
    switch (t.kind) {
      case 'entry': {
        const type = doc.entityTypes[doc.entities[t.id]!.typeId]
        return (
          <EntityIcon
            name={type?.icon ?? 'StickyNote'}
            size={16}
            style={{ color: `var(--color-cat-${type?.color ?? 'violet'})` }}
          />
        )
      }
      case 'document':
        return doc.documents[t.id]!.role === 'folder' ? (
          <Folder size={16} style={accent} aria-hidden="true" />
        ) : (
          <FileText size={16} style={accent} aria-hidden="true" />
        )
      case 'map': {
        const style = doc.maps[t.id]!.style
        const Icon =
          style === 'atlas' ? MapIcon : style === 'whiteboard' ? LayoutDashboard : GitFork
        return <Icon size={16} style={accent} aria-hidden="true" />
      }
      case 'story':
        return <BookOpen size={16} style={accent} aria-hidden="true" />
      case 'plan':
        return <GitBranch size={16} style={accent} aria-hidden="true" />
      case 'scene':
        return <Clapperboard size={16} style={accent} aria-hidden="true" />
    }
  }

  function what(t: TrashItem): string {
    switch (t.kind) {
      case 'entry':
        return doc.entityTypes[doc.entities[t.id]!.typeId]?.name ?? 'Entry'
      case 'document':
        return doc.documents[t.id]!.role === 'folder' ? 'Folder of writing' : 'Document'
      case 'map': {
        const style = doc.maps[t.id]!.style
        return style === 'atlas'
          ? 'Drawn map'
          : style === 'whiteboard'
            ? 'Whiteboard'
            : 'Branches map'
      }
      case 'story': {
        const { documents, maps } = storyContents(doc, t.id)
        const docs = documents.filter((d) => d.role === 'document')
        const parts = [
          docs.length ? plural(docs.length, 'document') : '',
          maps.length ? plural(maps.length, 'map') : '',
        ].filter(Boolean)
        return parts.length ? `Story, with ${parts.join(' and ')}` : 'Story'
      }
      case 'plan':
        return `Version of ${storyName(t.storyId)}`
      case 'scene': {
        const words = trashedWords(doc, t)
        return `Scene in ${storyName(t.storyId)}${words ? ` · ${plural(words, 'word')} written` : ''}`
      }
    }
  }

  function describe(t: TrashItem): string {
    const name = `“${titleOf(t)}”`
    switch (t.kind) {
      case 'map':
        return `${name} will be deleted permanently, with its cards.`
      case 'story':
        return `${name} will be deleted permanently, with its plan versions and the writing and maps in the Trash with it. Its entries stay in the shared world.`
      case 'plan':
        return `${name} will be deleted permanently. Writing for its scenes stays in Writing.`
      case 'scene':
        return `${name} will be deleted permanently, with the writing for it.`
      default:
        return `${name} will be deleted permanently, along with its links.`
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Trash</h1>
          <p className={styles.meta}>
            {trashed.length === 0
              ? 'Nothing here.'
              : `${countLabel(trashed.length)} · restore anything, or delete it for good`}
          </p>
        </div>
        {trashed.length > 0 && (
          <Button variant="danger" onClick={() => setConfirm(trashed)}>
            <Trash2 size={15} aria-hidden="true" /> Empty trash
          </Button>
        )}
      </header>

      {trashed.length === 0 ? (
        <p className={styles.empty}>
          When you move an entry, a map, a piece of writing, a scene or a whole story to the trash
          it waits here, so nothing is ever lost by accident.
        </p>
      ) : (
        <ul className={styles.list}>
          {trashed.map((t) => (
            <li key={`${t.kind}:${t.id}`} className={styles.row}>
              {icon(t)}
              <span className={styles.name}>{titleOf(t)}</span>
              <span className={styles.rowMeta}>
                {what(t)} · moved here {timeAgo(t.deletedAt)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Restore “${titleOf(t)}”`}
                onClick={() => {
                  perform('Restore', (ctx, d) => restore(d!, t, ctx))
                  toast(`Restored “${titleOf(t)}”`)
                }}
              >
                <RotateCcw size={14} aria-hidden="true" /> Restore
              </Button>
              <Button
                size="sm"
                variant="danger"
                aria-label={`Delete “${titleOf(t)}” forever`}
                onClick={() => setConfirm([t])}
              >
                Delete forever
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm && confirm.length > 1 ? 'Empty the trash?' : 'Delete forever?'}
        description={
          confirm && confirm.length > 1
            ? `${countLabel(confirm.length)} will be deleted permanently, along with their links. Your daily snapshots still hold copies for a while.`
            : `${confirm?.[0] ? describe(confirm[0]) : ''} Your daily snapshots still hold a copy for a while.`
        }
        confirmLabel={confirm && confirm.length > 1 ? 'Empty trash' : 'Delete forever'}
        danger
        onConfirm={() => {
          if (confirm) purgeAll(confirm)
          setConfirm(null)
        }}
      />
    </div>
  )
}

/** Words written for a deleted scene. */
function trashedWords(doc: SpaceDoc, t: Extract<TrashItem, { kind: 'scene' }>): number {
  const scene = doc.plans[t.planId]?.trashedScenes?.find((s) => s.node.id === t.id)
  if (!scene) return 0
  return Object.values(doc.documents)
    .filter((d) => d.planNodeId === t.id && d.deletedAt === scene.deletedAt)
    .reduce((n, d) => n + d.words, 0)
}
