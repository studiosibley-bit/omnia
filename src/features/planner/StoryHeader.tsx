/**
 * The story's header band (D52, from the user's mockup):
 *
 *   [cover] Title ✎            | Genre | Format | Themes | Main conflict | Progress  68%
 *           what it's about    |                                        | View analytics
 *
 * Genre, themes and conflict belong to the plan (a variation can try others);
 * the title, logline, format and cover belong to the story.
 */
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Pencil,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { continuityIssues } from '../../core/continuity'
import { manuscriptWords, sceneDocuments } from '../../core/manuscript'
import type { SpaceDoc } from '../../core/doc'
import { readText } from '../../core/mentions'
import type { Project, ProjectKind, StoryPlan } from '../../core/model/types'
import { updateProject } from '../../core/ops'
import { partColor, scenesInOrder, scenesWithin, storyProgress, storyStats } from '../../core/plans'
import { useActions } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { ImageSlot, TintedCover } from '../../ui/ImageSlot'
import { LineInput } from '../../ui/LineInput'
import { Menu } from '../../ui/Menu'
import { TagInput } from '../entries/TagInput'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { usePlanEdit } from './usePlanEdit'
import styles from './StoryHeader.module.css'

export const STORY_KINDS: Array<[ProjectKind, string]> = [
  ['novel', 'Novel'],
  ['short-story', 'Short story'],
  ['series', 'Series'],
  ['screenplay', 'Screenplay'],
  ['film', 'Film'],
  ['comic', 'Comic'],
  ['game', 'Game'],
  ['other', 'Other'],
]

export function StoryHeader({
  doc,
  story,
  plan,
  onRemove,
  compact,
  folded,
  onFold,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan | undefined
  onRemove: () => void
  /**
   * On the working tabs (audit R1): one slim line — cover, title, progress —
   * so the outline, board or map gets the screen. The rest is on Overview.
   */
  compact?: boolean
  /** Folded by choice (D113): offers to fold or unfold. Left out where it's always slim. */
  folded?: boolean
  onFold?: (folded: boolean) => void
}) {
  const { perform } = useActions()
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const edit = (changes: Parameters<typeof updateProject>[2], key?: string) =>
    perform(
      'Edit story',
      (ctx, d) => updateProject(d!, story.id, changes, ctx),
      key ? { coalesceKey: `${key}:${story.id}` } : undefined,
    )

  return (
    <header className={styles.head} data-story-head="" data-compact={compact || undefined}>
      <ImageSlot
        className={styles.cover}
        spaceId={doc.space.id}
        imageId={story.coverImageId}
        label={`cover for ${story.title || 'this story'}`}
        maxSize={900}
        compact
        onChange={(id) =>
          perform(id ? 'Change cover' : 'Remove cover', (ctx, d) =>
            updateProject(d!, story.id, { coverImageId: id }, ctx),
          )
        }
        placeholder={
          <TintedCover color="violet">
            <BookOpen size={22} />
          </TintedCover>
        }
      />

      <div className={styles.text}>
        <div className={styles.titleRow}>
          {/* A heading for screen readers; the name itself is a field (D96). */}
          <h1 className="visually-hidden">{story.title.trim() || 'Untitled story'}</h1>
          <AutoTextarea
            ref={titleRef}
            singleLine
            className={styles.title}
            value={story.title}
            aria-label="Story title"
            placeholder="Untitled story"
            onChange={(title) => edit({ title }, 'title')}
          />
          <button
            type="button"
            className={styles.pencil}
            aria-label="Rename the story"
            onClick={() => {
              titleRef.current?.focus()
              titleRef.current?.select()
            }}
          >
            <Pencil size={14} />
          </button>
          {folded !== undefined && onFold && (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={folded ? 'Show the story details' : 'Fold the header to one line'}
              title={folded ? 'Show the story details' : 'Fold the header to one line'}
              aria-expanded={!folded}
              onClick={() => onFold(!folded)}
            >
              {folded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </Button>
          )}
          <Menu
            align="end"
            trigger={
              <Button variant="ghost" size="sm" iconOnly aria-label="Story options">
                <Ellipsis size={16} />
              </Button>
            }
            items={[
              {
                label: 'Remove story…',
                icon: Trash2,
                danger: true,
                opensDialog: true,
                onSelect: onRemove,
              },
            ]}
          />
        </div>
        {!compact && (
          <MentionTextarea
            className={styles.logline}
            value={story.description}
            aria-label="What it’s about"
            placeholder="What’s it about? A sentence or two — @mention who it follows."
            onChange={(description) => edit({ description }, 'description')}
          />
        )}
      </div>

      {!compact && (
        <div className={styles.cells}>
          {plan && <PlanCells plan={plan} part="before" />}
          <Cell label="Format">
            <select
              className={styles.select}
              value={story.kind}
              aria-label="Format"
              onChange={(e) => edit({ kind: e.target.value as ProjectKind })}
            >
              {STORY_KINDS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Cell>
          {plan && <PlanCells plan={plan} part="after" />}
        </div>
      )}

      {plan && <ProgressCell doc={doc} plan={plan} compact={compact} />}
    </header>
  )
}

function Cell({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={styles.cell} data-wide={wide || undefined}>
      <span className={styles.cellLabel}>{label}</span>
      {children}
    </div>
  )
}

/** Genre (before Format), then Themes and Main conflict (after it). */
function PlanCells({ plan, part }: { plan: StoryPlan; part: 'before' | 'after' }) {
  const edit = usePlanEdit(plan.id)
  if (part === 'before') {
    return (
      <Cell label="Genre">
        <LineInput
          className={styles.cellInput}
          value={plan.genre ?? ''}
          aria-label="Genre"
          placeholder="Thriller, fantasy…"
          onChange={(genre) => edit('Edit genre', () => ({ genre }), `genre:${plan.id}`)}
        />
      </Cell>
    )
  }
  return (
    <>
      <Cell label="Themes">
        <TagInput
          tags={plan.themes ?? []}
          label="Themes"
          placeholder="Add a theme…"
          onChange={(themes) => edit('Edit themes', () => ({ themes }))}
        />
      </Cell>
      <Cell label="Main conflict" wide>
        <MentionTextarea
          className={styles.cellText}
          value={plan.conflict ?? ''}
          aria-label="Main conflict"
          placeholder="Who wants what — and what stands in the way?"
          onChange={(conflict) =>
            edit('Edit conflict', () => ({ conflict }), `conflict:${plan.id}`)
          }
        />
      </Cell>
    </>
  )
}

function ProgressCell({
  doc,
  plan,
  compact,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [, setParams] = useSearchParams()
  const issues = useMemo(() => continuityIssues(doc, plan), [doc, plan])
  const stats = storyStats(plan)
  const pct = storyProgress(stats)
  return (
    <div className={styles.progress}>
      <div className={styles.progressTop}>
        <span className={styles.cellLabel}>Progress</span>
        <span className={styles.pct}>{pct}%</span>
      </div>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label="Story progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      {!compact && (
        <p className={styles.progressNote}>
          {stats.scenes
            ? `${stats.byStatus.done} of ${plural(stats.scenes, 'scene')} done`
            : 'No scenes yet'}
        </p>
      )}
      <Button
        variant={compact ? 'ghost' : 'secondary'}
        size="sm"
        iconOnly={compact}
        aria-label={compact ? 'View analytics' : undefined}
        title={compact ? 'View analytics' : undefined}
        onClick={() => setOpen(true)}
      >
        <BarChart3 size={14} aria-hidden="true" />
        {!compact && ' View analytics'}
      </Button>
      {issues.length > 0 && (
        <button
          type="button"
          className={styles.checkLink}
          onClick={() =>
            setParams(
              (p) => {
                const next = new URLSearchParams(p)
                next.set('view', 'manuscript')
                next.set('checks', '1')
                next.delete('el')
                return next
              },
              { replace: true },
            )
          }
        >
          <ShieldAlert size={13} aria-hidden="true" />
          {issues.length} continuity {issues.length === 1 ? 'check' : 'checks'}
        </button>
      )}
      <AnalyticsDialog doc={doc} plan={plan} open={open} onOpenChange={setOpen} />
    </div>
  )
}

/** Everything the plan can tell about itself, worked out from the scenes. */
function AnalyticsDialog({
  doc,
  plan,
  open,
  onOpenChange,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!open) return null
  const stats = storyStats(plan)
  const refs = scenesInOrder(plan.outline)
  // Written in the Writing Studio, scene by scene (D69).
  const words = manuscriptWords(plan, sceneDocuments(doc))
  const parts = plan.outline.nodes.filter((n) => n.kind !== 'note' && n.kind !== 'scene')
  const pov = stats.entries
    .filter((e) => e.pov > 0)
    .map((e) => ({ ...e, name: doc.entities[e.id]?.title ?? 'Someone' }))
  const timed = refs.filter((r) => r.scene.when?.trim()).length
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Story analytics"
      description="Worked out from your scenes. A scene counts fully once it’s done, and half while it’s drafted."
      width="md"
      footer={
        <Button variant="primary" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      <div className={styles.stats}>
        <dl className={styles.statGrid}>
          <div>
            <dt>Progress</dt>
            <dd>{storyProgress(stats)}%</dd>
          </div>
          <div>
            <dt>Scenes</dt>
            <dd>{stats.scenes}</dd>
          </div>
          <div>
            <dt>Words drafted</dt>
            <dd>{words.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Placed in time</dt>
            <dd>
              {timed} / {stats.scenes}
            </dd>
          </div>
        </dl>

        <p className={styles.statLine}>
          {stats.byStatus.done} done · {stats.byStatus.drafted} drafted · {stats.byStatus.idea}{' '}
          still ideas
        </p>

        {parts.length > 0 && (
          <section>
            <h3 className={styles.statHead}>By part</h3>
            <ul className={styles.statRows}>
              {parts.map((p, i) => {
                const scenes = scenesWithin(p)
                const done = scenes.filter((s) => s.status === 'done').length
                const drafted = scenes.filter((s) => s.status === 'drafted').length
                const pct = scenes.length
                  ? Math.round(((done + drafted / 2) / scenes.length) * 100)
                  : 0
                return (
                  <li key={p.id}>
                    <span className={styles.statName} title={readText(p.text)}>
                      {readText(p.text) || 'Untitled'}
                    </span>
                    <span
                      className={styles.statBar}
                      style={{ ['--c' as string]: `var(--color-cat-${partColor(i)})` }}
                      aria-hidden="true"
                    >
                      <span style={{ width: `${pct}%` }} />
                    </span>
                    <span className={styles.statMeta}>
                      {pct}% · {plural(scenes.length, 'scene')}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {pov.length > 0 && (
          <section>
            <h3 className={styles.statHead}>Point of view</h3>
            <ul className={styles.statRows}>
              {pov.map((e) => (
                <li key={e.id}>
                  <span className={styles.statName} title={e.name}>
                    {e.name}
                  </span>
                  <span className={styles.statBar} aria-hidden="true">
                    <span style={{ width: `${(e.pov / Math.max(1, stats.scenes)) * 100}%` }} />
                  </span>
                  <span className={styles.statMeta}>{plural(e.pov, 'scene')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Dialog>
  )
}
