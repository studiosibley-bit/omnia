/**
 * A planning Project's writing (audit L5, D78): its documents, their words and
 * the word target, on the Project's own page — the same documents Writing
 * files under this Project.
 */
import { ArrowRight, FileText, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { isLive, type SpaceDoc } from '../../core/doc'
import type { Entity } from '../../core/model/types'
import { entryProjectOf } from '../../core/projectLinks'
import { Button } from '../../ui/Button'
import { plural, timeAgo } from '../../ui/format'
import { NewDocumentDialog } from '../writing/WritingHome'
import { Block } from './parts'
import styles from './layouts/layouts.module.css'

export function ProjectWriting({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const [creating, setCreating] = useState(false)
  const project = entryProjectOf(doc, entity.id)
  if (!project) return null
  const base = `/space/${doc.space.id}`
  const docs = Object.values(doc.documents)
    .filter((d) => isLive(d) && d.role === 'document' && !d.template && d.projectId === project.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const words = docs.reduce((n, d) => n + d.words, 0)
  const target = project.wordTarget ?? 0
  const pct = target ? Math.min(100, Math.round((words / target) * 100)) : 0
  return (
    <Block
      title="Writing"
      action={
        <span className={styles.muted}>
          {target
            ? `${words.toLocaleString()} of ${target.toLocaleString()} words`
            : plural(words, 'word', 'words')}
        </span>
      }
    >
      {target > 0 && (
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Word target"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      {docs.length === 0 ? (
        <p className={styles.muted}>
          Notes, drafts and write-ups for this project live here — and under its name in Writing.
        </p>
      ) : (
        <ul className={styles.taskList}>
          {docs.slice(0, 8).map((d) => (
            <li key={d.id}>
              <FileText size={15} aria-hidden="true" className={styles.docIcon} />
              <Link to={`${base}/write/${d.id}`} className={styles.taskLink}>
                {d.title || 'Untitled'}
              </Link>
              <span className={styles.muted}>
                {plural(d.words, 'word', 'words')} · {timeAgo(d.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.writingActions}>
        <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
          <Plus size={14} aria-hidden="true" /> New document
        </Button>
        <Link to={`${base}/write?view=place&place=${project.id}`} className={styles.writingLink}>
          {docs.length > 8 ? `All ${docs.length} in Writing` : 'Open in Writing'}{' '}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        {!target && (
          <Link to={`${base}/write?view=progress`} className={styles.writingLink}>
            Set a word target
          </Link>
        )}
      </div>
      <NewDocumentDialog
        open={creating}
        onOpenChange={setCreating}
        place={{ projectId: project.id, parentId: null }}
      />
    </Block>
  )
}
