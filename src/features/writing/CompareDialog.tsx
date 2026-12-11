/**
 * Compare a kept version with the writing now (D127): marked up in one column (what was
 * taken out struck through, what was put in underlined) or side by side, with unchanged
 * paragraphs folded away when you only want the changes. A script keeps its screenplay
 * layout (D124).
 */
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { changeSummary, compareContents, type CompareBlock, type Part } from '../../core/compare'
import type { RichContent } from '../../core/model/types'
import { elementInfo } from '../../core/screenplay'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Segmented } from '../../ui/Segmented'
import styles from './Compare.module.css'

type View = 'marked' | 'sides'

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`

function Text({ parts, side }: { parts: Part[]; side?: 'before' | 'after' }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.op === 'same') return <Fragment key={i}>{p.text}</Fragment>
        if (p.op === 'del')
          return side === 'after' ? null : (
            <del key={i} className={styles.del}>
              {p.text}
            </del>
          )
        return side === 'before' ? null : (
          <ins key={i} className={styles.ins}>
            {p.text}
          </ins>
        )
      })}
    </>
  )
}

/** A paragraph's kind, for a script line or a heading, as a short tag. */
const kindName = (type: string) =>
  elementInfo(type)?.label ?? (type === 'heading' ? 'Heading' : 'Paragraph')

function Line({
  block,
  script,
  side,
}: {
  block: CompareBlock
  script: boolean
  side?: 'before' | 'after'
}) {
  const type = side === 'before' ? (block.wasType ?? block.type) : block.type
  return (
    <p
      className={styles.line}
      data-el={script ? type : undefined}
      data-heading={type === 'heading' || undefined}
      data-kind={block.kind}
    >
      <Text parts={block.parts} side={side} />
      {block.wasType && side !== 'before' && (
        <span className={styles.was}>was {kindName(block.wasType)}</span>
      )}
    </p>
  )
}

/**
 * Runs of unchanged paragraphs, folded to one either side of each change. In a script, a
 * changed speech also keeps its speaker's cue in view, so you can see who says it.
 */
function fold(
  blocks: CompareBlock[],
  only: boolean,
  script: boolean,
): Array<CompareBlock | number> {
  if (!only) return blocks
  const keep = new Set<number>()
  blocks.forEach((b, i) => {
    if (b.kind === 'same') return
    keep
      .add(i - 1)
      .add(i)
      .add(i + 1)
    if (script)
      for (let k = i; k >= 0; k--) {
        keep.add(k)
        const t = blocks[k]!.type
        if (t !== 'dialogue' && t !== 'parenthetical' && t !== 'character') break
        if (t === 'character') break
      }
  })
  const out: Array<CompareBlock | number> = []
  blocks.forEach((b, i) => {
    if (keep.has(i)) out.push(b)
    else if (typeof out[out.length - 1] === 'number') (out[out.length - 1] as number)++
    else out.push(1)
  })
  return out
}

export function CompareDialog({
  title,
  before,
  after,
  beforeLabel,
  afterLabel = 'Now',
  script = false,
  onClose,
  actions,
}: {
  title: string
  before: RichContent | null | undefined
  after: RichContent | null | undefined
  /** What the earlier version is ("Before the big rewrite · Dec 9, 3:40 PM"). */
  beforeLabel: string
  afterLabel?: string
  script?: boolean
  onClose: () => void
  /** More buttons for the footer (Restore this version). */
  actions?: ReactNode
}) {
  const c = useMemo(() => compareContents(before, after), [before, after])
  const [view, setView] = useState<View>('marked')
  const [only, setOnly] = useState(true)
  const rows = fold(c.blocks, only && c.changed > 0, script)
  const folded = (n: number, key: number) => (
    <p key={`f${key}`} className={styles.folded}>
      {plural(n, script ? 'unchanged line' : 'unchanged paragraph')}
    </p>
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      width="lg"
      title={`Compare “${title || 'Untitled'}”`}
      description={`${beforeLabel} → ${afterLabel}. ${changeSummary(c, script)}`}
      footer={
        <>
          {actions}
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className={styles.bar}>
        <Segmented<View>
          label="How to show the changes"
          options={[
            { value: 'marked', label: 'Marked up' },
            { value: 'sides', label: 'Side by side' },
          ]}
          value={view}
          onChange={setView}
        />
        <label className={styles.only}>
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          Only the changes
        </label>
        <span className={styles.key} aria-hidden="true">
          <del className={styles.del}>taken out</del> <ins className={styles.ins}>put in</ins>
        </span>
      </div>
      {!c.blocks.length ? (
        <p className={styles.empty}>Neither version has any writing.</p>
      ) : view === 'marked' ? (
        <div className={styles.page} data-script={script || undefined}>
          {rows.map((r, i) =>
            typeof r === 'number' ? folded(r, i) : <Line key={i} block={r} script={script} />,
          )}
        </div>
      ) : (
        <div className={styles.sides} data-script={script || undefined}>
          <p className={styles.sideHead}>{beforeLabel}</p>
          <p className={styles.sideHead}>{afterLabel}</p>
          {rows.map((r, i) =>
            typeof r === 'number' ? (
              <Fragment key={i}>
                {folded(r, i)}
                {folded(r, -i - 1)}
              </Fragment>
            ) : (
              <Fragment key={i}>
                <div className={styles.side}>
                  {r.kind !== 'added' && <Line block={r} script={script} side="before" />}
                </div>
                <div className={styles.side}>
                  {r.kind !== 'removed' && <Line block={r} script={script} side="after" />}
                </div>
              </Fragment>
            ),
          )}
        </div>
      )}
    </Dialog>
  )
}
