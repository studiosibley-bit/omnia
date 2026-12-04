/**
 * The space overview's Writing panel (audit L4): today's words and streak,
 * the documents to pick up again, and each story or project's progress — so
 * the overview shows the writing, not only the entries.
 */
import { ArrowRight, FileText, Flame, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { isLive, type SpaceDoc } from '../../core/doc'
import { titleOf } from '../../core/manuscript'
import { writingProjects } from '../../core/projectLinks'
import { projectWords } from '../../core/writing'
import { projectTargets, writingStats } from '../../core/writingStats'
import { Button } from '../../ui/Button'
import { plural, timeAgo } from '../../ui/format'
import { Panel } from '../../ui/Panel'
import { NewDocumentDialog } from '../writing/WritingHome'
import styles from './SpaceHome.module.css'

export function WritingSummary({ doc }: { doc: SpaceDoc }) {
  const base = `/space/${doc.space.id}`
  const [creating, setCreating] = useState(false)
  // Read once when the overview opens: "today" for the counts.
  const [now] = useState(() => Date.now())
  const { stats, recent, projects } = useMemo(() => {
    const stats = writingStats(doc, now, 7)
    const docs = Object.values(doc.documents).filter(
      (d) => isLive(d) && d.role === 'document' && !d.template,
    )
    const recent = docs
      .sort(
        (a, b) => Math.max(b.openedAt ?? 0, b.updatedAt) - Math.max(a.openedAt ?? 0, a.updatedAt),
      )
      .slice(0, 4)
    const targets = new Map(projectTargets(doc, now).map((t) => [t.project.id, t]))
    // Stories, and planning Projects with their writing (D78).
    const projects = writingProjects(doc)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 3)
      .map((p) => ({
        project: p,
        words: projectWords(doc, p.id),
        target: targets.get(p.id),
      }))
    return { stats, recent, projects }
  }, [doc, now])

  const goal = stats.goal ?? 0
  return (
    <Panel
      title="Writing"
      className={styles.writing}
      action={
        <Link to={`${base}/write`}>
          All writing <ArrowRight size={14} aria-hidden="true" />
        </Link>
      }
    >
      <div className={styles.writingGrid}>
        <div className={styles.today}>
          <p className={styles.todayWords}>
            <strong>{stats.today.toLocaleString()}</strong>{' '}
            {goal
              ? `of ${goal.toLocaleString()} words today`
              : `${stats.today === 1 ? 'word' : 'words'} today`}
          </p>
          {goal > 0 && (
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${Math.min(100, (stats.today / goal) * 100)}%` }} />
            </span>
          )}
          <p className={styles.muted}>
            {stats.streak > 0 && (
              <>
                <Flame size={13} aria-hidden="true" className={styles.flame} />{' '}
                {plural(stats.streak, 'day', 'days')} in a row ·{' '}
              </>
            )}
            {stats.week.toLocaleString()} this week · {stats.total.toLocaleString()} in all
          </p>
        </div>

        <div>
          <h3 className={styles.subhead}>Pick up where you left off</h3>
          {recent.length === 0 ? (
            <div className={styles.emptyWriting}>
              <p className={styles.muted}>No writing here yet.</p>
              <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
                <Plus size={14} aria-hidden="true" /> New document
              </Button>
            </div>
          ) : (
            <ul className={styles.rows}>
              {recent.map((d) => {
                const title = titleOf(doc, d) || 'Untitled'
                return (
                  <li key={d.id}>
                    <Link to={`${base}/write/${d.id}`} className={styles.row}>
                      <span className={styles.rowIcon}>
                        <FileText size={14} />
                      </span>
                      <span className={styles.rowText} title={title}>
                        <strong>{title}</strong>
                      </span>
                      <span className={styles.rowMeta}>
                        {plural(d.words, 'word', 'words')} ·{' '}
                        {timeAgo(Math.max(d.openedAt ?? 0, d.updatedAt))}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {projects.length > 0 && (
          <div>
            <h3 className={styles.subhead}>
              {doc.space.kind === 'story' ? 'Stories' : 'Projects'}
            </h3>
            <ul className={styles.rows}>
              {projects.map(({ project: p, words, target }) => {
                const pct = target ? Math.min(100, Math.round((words / target.target) * 100)) : 0
                const title = p.title || 'Untitled'
                return (
                  <li key={p.id} className={styles.progressRow}>
                    <Link
                      to={
                        p.entryId
                          ? `${base}/entry/${p.entryId}`
                          : doc.space.kind === 'story'
                            ? `${base}/story/${p.id}`
                            : `${base}/write?view=place&place=${p.id}`
                      }
                      className={styles.rowText}
                      title={title}
                    >
                      {title}
                    </Link>
                    <span className={styles.rowMeta}>
                      {target
                        ? `${words.toLocaleString()} / ${target.target.toLocaleString()} · ${pct}%`
                        : plural(words, 'word', 'words')}
                    </span>
                    {target && (
                      <span className={styles.bar} aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
      <NewDocumentDialog open={creating} onOpenChange={setCreating} />
    </Panel>
  )
}
