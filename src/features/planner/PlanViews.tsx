/**
 * Two of the planner's full views (D52):
 *  - Storyboard: every scene in order with its pictures (add, reorder, remove).
 *    Phase 7 adds panels' shot, camera, lighting and dialogue.
 * Both are the same scenes as the outline — nothing is copied.
 */
import { ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { readText } from '../../core/mentions'
import type { ID, PlanNode, StoryPlan } from '../../core/model/types'
import { scenePictureIdeas } from '../../core/pictures'
import { scenesInOrder, setNodeFields } from '../../core/plans'
import type { SpaceDoc } from '../../core/doc'
import { useActions } from '../../state/react'
import { ImageError, prepareImage } from '../../ui/images'
import { toast } from '../../ui/toast'
import { PictureGrid } from '../entries/Gallery'
import { PictureIdeas } from './PictureIdeas'
import type { PlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

interface ViewProps {
  doc: SpaceDoc
  plan: StoryPlan
  edit: PlanEdit
  selectedId: ID | null
  onSelect: (id: ID) => void
}

/** Headings between scenes: the act (or top-level part) and the unit they sit in. */
function sectionsOf(plan: StoryPlan) {
  const refs = scenesInOrder(plan.outline)
  let lastAct: ID | null | undefined
  let lastGroup: ID | null | undefined
  return refs.map((r) => {
    const act = r.act?.id ?? null
    const group = r.group?.id ?? null
    const heading = {
      act: act !== lastAct && r.act ? readText(r.act.text) || 'Untitled' : null,
      group: (group !== lastGroup || act !== lastAct) && r.group ? readText(r.group.text) : null,
    }
    lastAct = act
    lastGroup = group
    return { ref: r, heading }
  })
}

type Row = ReturnType<typeof sectionsOf>[number]

/**
 * Scenes with pictures get their full picture strip; runs of scenes without
 * any sit together as small tiles you can drop pictures on (audit R4), each
 * offering the pictures of who and what is in it (L11).
 */
export function StoryboardView({ doc, plan, edit, selectedId, onSelect }: ViewProps) {
  const rows = sectionsOf(plan)
  const chunks: Array<{ kind: 'full'; row: Row } | { kind: 'empty'; rows: Row[] }> = []
  for (const row of rows) {
    const last = chunks[chunks.length - 1]
    if ((row.ref.scene.imageIds ?? []).length > 0) chunks.push({ kind: 'full', row })
    else if (last?.kind === 'empty' && !row.heading.act) last.rows.push(row)
    else chunks.push({ kind: 'empty', rows: [row] })
  }
  const setImages = (id: ID) => (label: string, next: string[]) =>
    edit(label, (p) => ({ outline: setNodeFields(p.outline, id, { imageIds: next }) }))
  const withMore = (scene: PlanNode, imageId: ID) =>
    setImages(scene.id)('Add picture', [...(scene.imageIds ?? []), imageId])

  return (
    <div className={styles.tool}>
      <p className={styles.toolLede}>
        Each scene’s pictures — mood, shots, faces, places — in story order. Drop pictures on a
        scene, or add the ones you’ve given its characters and places. The first one shows on the
        timeline.
      </p>
      {rows.length === 0 && (
        <p className={styles.muted}>Add scenes in the Outline to start a storyboard.</p>
      )}
      {chunks.map((chunk) => {
        if (chunk.kind === 'empty') {
          const act = chunk.rows[0]!.heading.act
          return (
            <section key={chunk.rows[0]!.ref.scene.id} className={styles.sbChunk}>
              {act && <h2 className={styles.msAct}>{act}</h2>}
              <ul className={styles.sbTiles}>
                {chunk.rows.map(({ ref }) => (
                  <EmptyScene
                    key={ref.scene.id}
                    doc={doc}
                    scene={ref.scene}
                    number={ref.number}
                    selected={selectedId === ref.scene.id}
                    onSelect={() => onSelect(ref.scene.id)}
                    onChange={setImages(ref.scene.id)}
                  />
                ))}
              </ul>
            </section>
          )
        }
        const { ref, heading } = chunk.row
        const s = ref.scene
        const title = readText(s.text) || 'Untitled scene'
        return (
          <section key={s.id} className={styles.boardScene} aria-label={`Scene ${ref.number}`}>
            {heading.act && <h2 className={styles.msAct}>{heading.act}</h2>}
            <header className={styles.boardSceneHead}>
              <button
                type="button"
                className={styles.boardSceneTitle}
                data-selected={selectedId === s.id || undefined}
                onClick={() => onSelect(s.id)}
              >
                <span className={styles.cardNo}>Scene {ref.number}</span> {title}
              </button>
              {heading.group && <span className={styles.muted}>{heading.group}</span>}
            </header>
            <PictureGrid
              ids={s.imageIds ?? []}
              spaceId={doc.space.id}
              title={`Scene ${ref.number}`}
              empty="No pictures yet."
              onChange={setImages(s.id)}
            />
            <PictureIdeas
              ideas={scenePictureIdeas(doc, s)}
              onAdd={(idea) => withMore(s, idea.imageId)}
            />
          </section>
        )
      })}
    </div>
  )
}

/** A scene with no pictures yet: a small tile to drop or add some on. */
function EmptyScene({
  doc,
  scene,
  number,
  selected,
  onSelect,
  onChange,
}: {
  doc: SpaceDoc
  scene: PlanNode
  number: number
  selected: boolean
  onSelect: () => void
  onChange: (label: string, next: string[]) => void
}) {
  const { saveImage } = useActions()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const title = readText(scene.text) || 'Untitled scene'
  const ideas = scenePictureIdeas(doc, scene, 3)

  async function add(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const added: string[] = []
    for (const file of Array.from(files)) {
      try {
        added.push(await saveImage(doc.space.id, await prepareImage(file, 1800)))
      } catch (err) {
        toast(err instanceof ImageError ? err.message : `“${file.name}” couldn’t be added.`, {
          tone: 'error',
        })
      }
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    if (added.length) onChange(added.length > 1 ? 'Add pictures' : 'Add picture', added)
  }

  return (
    <li
      className={styles.sbTile}
      data-over={over || undefined}
      aria-label={`Scene ${number}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        void add(e.dataTransfer.files)
      }}
    >
      <button
        type="button"
        className={styles.sbTileTitle}
        data-selected={selected || undefined}
        onClick={onSelect}
        title={title}
      >
        <span className={styles.cardNo}>Scene {number}</span>
        <span className={styles.sbTileName}>{title}</span>
      </button>
      <div className={styles.sbTileActions}>
        <button
          type="button"
          className={styles.sbAdd}
          onClick={() => input.current?.click()}
          disabled={busy}
          title="Add pictures (or drop them here)"
        >
          <ImagePlus size={14} aria-hidden="true" /> {busy ? 'Adding…' : 'Add'}
        </button>
        <PictureIdeas
          ideas={ideas}
          label=""
          onAdd={(idea) => onChange('Add picture', [idea.imageId])}
        />
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="visually-hidden"
        tabIndex={-1}
        aria-label={`Choose pictures for scene ${number}`}
        onChange={(e) => void add(e.target.files)}
      />
    </li>
  )
}
