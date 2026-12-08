/**
 * The story's Overview (D113, writer's review P2-4): a short dashboard that
 * answers "where am I?" — how far along it is, the next scene to write, what the
 * checks found, and what changed lately — then the story's words, cast and
 * panels. The full outline, map, timeline and the rest live in their own tabs;
 * the user's all-on-one-screen layout (D52) is Plan → All in one.
 */
import { AlertTriangle, CheckCircle2, Info, PenLine, Target } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { continuityIssues } from '../../core/continuity'
import type { SpaceDoc } from '../../core/doc'
import { sceneDocuments } from '../../core/manuscript'
import {
  dayStats,
  projectTargets,
  projectWords,
  type TargetProgress,
} from '../../core/writingStats'
import { readText } from '../../core/mentions'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import { scenesInOrder, storyProgress, storyStats } from '../../core/plans'
import { Button } from '../../ui/Button'
import { plural, timeAgo } from '../../ui/format'
import { Panel } from '../../ui/Panel'
import { DayChart } from '../writing/DayChart'
import { TargetDialog } from '../writing/Progress'
import { CastAndPlaces, StoryPlaylist, StoryWords } from './StoryDashboard'
import type { PlanEdit } from './usePlanEdit'
import { WriteSceneButton } from './WriteSceneButton'
import hub from './Hub.module.css'
import styles from './StoryOverview.module.css'

const sceneName = (text: string) => readText(text).trim() || 'Untitled scene'

/** "612 words a day to reach it by 1 June", or where the target stands. */
function paceLine(t: TargetProgress): string {
  const by = t.project.targetDate
    ? new Date(`${t.project.targetDate}T12:00:00`).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
      })
    : null
  if (t.words >= t.target) return 'Target reached.'
  if (!by) return `${(t.target - t.words).toLocaleString()} words to go.`
  if (t.daysLeft === 0) return `The date (${by}) has passed.`
  return `${(t.perDay ?? 0).toLocaleString()} words a day to reach it by ${by}.`
}

export function StoryOverview({
  doc,
  story,
  plan,
  edit,
  after,
  onOpenScene,
  onView,
  onChecks,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  edit: PlanEdit
  /** The story's other panels (what belongs to it, the shared world). */
  after: ReactNode
  /** Show a scene in the outline, with its details beside it. */
  onOpenScene: (id: ID) => void
  onView: (view: string) => void
  /** Open the Manuscript tab with its checks showing. */
  onChecks: () => void
}) {
  const refs = useMemo(() => scenesInOrder(plan.outline), [plan.outline])
  const docs = useMemo(() => sceneDocuments(doc), [doc])
  const stats = storyStats(plan)
  const pct = storyProgress(stats)
  // All the writing in the story, as its word target counts it (D114).
  const words = projectWords(doc, story.id)
  const target = story.wordTarget ?? 0
  const [now] = useState(() => Date.now())
  const [setting, setSetting] = useState(false)
  const pace =
    target > 0 ? projectTargets(doc, now).find((t) => t.project.id === story.id) : undefined
  const daily =
    story.writingDays && Object.keys(story.writingDays).length > 0
      ? dayStats(story.writingDays, now, 30).recent
      : null
  // Toward the word target if there is one; otherwise how many scenes are done.
  const barPct = target > 0 ? Math.min(100, Math.round((words / target) * 100)) : pct
  const next = refs.find((r) => r.scene.status !== 'done')
  const issues = useMemo(() => continuityIssues(doc, plan), [doc, plan])
  const problems = issues.filter((i) => i.level === 'problem').length
  const recent = refs
    .map((r) => ({ ref: r, d: docs.get(r.scene.id) }))
    .filter((x): x is { ref: typeof x.ref; d: NonNullable<typeof x.d> } => !!x.d && x.d.words > 0)
    .sort((a, b) => b.d.updatedAt - a.d.updatedAt)
    .slice(0, 5)

  return (
    <div className={hub.page}>
      <div className={styles.tiles}>
        <Panel
          title="Progress"
          action={
            <Button variant="ghost" size="sm" onClick={() => setSetting(true)}>
              <Target size={14} aria-hidden="true" /> {target > 0 ? 'Target' : 'Set a target'}
            </Button>
          }
        >
          <p className={styles.big}>
            {words.toLocaleString()}
            <span className={styles.unit}>
              {target > 0
                ? ` of ${target.toLocaleString()} words`
                : ` ${words === 1 ? 'word' : 'words'} written`}
            </span>
          </p>
          <div
            className={styles.bar}
            role="progressbar"
            aria-label={target > 0 ? 'Words written' : 'Scenes done'}
            aria-valuenow={barPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${barPct}%` }} />
          </div>
          <p className={styles.note}>
            {stats.scenes
              ? `${stats.byStatus.done} of ${plural(stats.scenes, 'scene')} done · ${stats.byStatus.drafted} drafted`
              : 'No scenes yet'}
          </p>
          {pace && <p className={styles.note}>{paceLine(pace)}</p>}
        </Panel>

        <Panel title="Next to write">
          {next ? (
            <>
              <p className={styles.sceneTitle}>
                <span className={styles.num}>Scene {next.number}</span>
                {sceneName(next.scene.text)}
              </p>
              {(next.group ?? next.act) && (
                <p className={styles.note}>
                  In {readText((next.group ?? next.act)!.text) || 'Untitled'}
                </p>
              )}
              {next.scene.summary?.trim() && (
                <p className={styles.summary}>{next.scene.summary.trim()}</p>
              )}
              <div className={styles.actions}>
                <WriteSceneButton doc={doc} plan={plan} sceneId={next.scene.id} />
                <Button variant="ghost" size="sm" onClick={() => onOpenScene(next.scene.id)}>
                  Show in the outline
                </Button>
              </div>
            </>
          ) : refs.length > 0 ? (
            <p className={styles.ok}>
              <CheckCircle2 size={16} aria-hidden="true" /> Every scene is done.
            </p>
          ) : (
            <>
              <p className={styles.note}>No scenes yet. Start with the outline.</p>
              <div className={styles.actions}>
                <Button size="sm" onClick={() => onView('outline')}>
                  Open the outline
                </Button>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Continuity">
          {issues.length === 0 ? (
            <p className={styles.ok}>
              <CheckCircle2 size={16} aria-hidden="true" /> Nothing to flag.
            </p>
          ) : (
            <>
              <p className={styles.note}>
                {problems > 0 && `${problems} to fix · `}
                {issues.length - problems} worth a look
              </p>
              <ul className={styles.issues}>
                {issues.slice(0, 3).map((i) => (
                  <li key={i.id} data-level={i.level}>
                    {i.level === 'problem' ? (
                      <AlertTriangle size={14} aria-label="To fix" />
                    ) : (
                      <Info size={14} aria-label="Worth a look" />
                    )}
                    <span>{i.text}</span>
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                <Button variant="secondary" size="sm" onClick={onChecks}>
                  See all {plural(issues.length, 'check')}
                </Button>
              </div>
            </>
          )}
        </Panel>
      </div>

      {daily && (
        <DayChart
          title={`Words written in ${story.title || 'this story'}, last 30 days`}
          days={daily}
          now={now}
          goal={pace?.perDay || undefined}
          goalLabel="needed a day"
        />
      )}

      {recent.length > 0 && (
        <Panel title="Recently written">
          <ul className={styles.recent}>
            {recent.map(({ ref, d }) => (
              <li key={ref.scene.id}>
                <Link to={`/space/${doc.space.id}/write/${d.id}`} className={styles.recentLink}>
                  <PenLine size={13} aria-hidden="true" />
                  <span className={styles.num}>{ref.number}</span>
                  {sceneName(ref.scene.text)}
                </Link>
                <span className={styles.meta}>
                  {plural(d.words, 'word')} · {timeAgo(d.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {setting && <TargetDialog doc={doc} projectId={story.id} onClose={() => setSetting(false)} />}
      <StoryWords plan={plan} edit={edit} />
      <div className={hub.lower}>
        <CastAndPlaces doc={doc} plan={plan} />
        <StoryPlaylist doc={doc} plan={plan} storyId={story.id} />
        {after}
      </div>
    </div>
  )
}
