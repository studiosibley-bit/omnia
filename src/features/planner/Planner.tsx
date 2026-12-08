/**
 * The story planner on a story's page (Stage 3, D34).
 *
 * One plan, several ways to look at it — Outline and Board are the same scenes
 * (edit either, the other follows), with Arcs, Threads and Clues alongside.
 * Selecting a scene anywhere opens its details beside it. The version menu
 * tries alternatives without touching the original.
 */
import { Check, Copy, GitBranch, LayoutDashboard, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import {
  clueStatus,
  duplicatePlan,
  findPlanNode,
  owningScene,
  plansOf,
  switchPlan,
  trashPlan,
  updatePlan,
} from '../../core/plans'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Menu } from '../../ui/Menu'
import { PacingView } from './PacingView'
import { Segmented } from '../../ui/Segmented'
import { TextField } from '../../ui/TextField'
import { toast } from '../../ui/toast'
import { PlanBoard } from './PlanBoard'
import { PlanOutline } from './PlanOutline'
import { StoryboardView } from './PlanViews'
import { ManuscriptView } from './ManuscriptView'
import { MoodBoard } from './MoodBoard'
import { StoryMapView } from './StoryMapView'
import { Unplaced } from './Unplaced'
import { PlanTimeline, type TimelineOrder } from './PlanTimeline'
import { CluesView } from './PlanTools'
import { CharactersView, SubplotsView } from './PlanArcs'
import { ElementWorkspace } from './ElementWorkspace'
import { SceneDetails } from './SceneDetails'
import { StoryHub } from './StoryDashboard'
import { StoryOverview } from './StoryOverview'
import { StructureMenu } from './StructureMenu'
import { usePlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

/*
 * Six tabs (D113, writer's review P2-4), each a group of views — so there's
 * less to take in, and it fits a small screen. Links name the view itself
 * (?view=board), so older links still land in the right place.
 */
const VIEW_LABELS = {
  overview: 'Overview',
  outline: 'Outline',
  board: 'Board',
  map: 'Map',
  hub: 'All in one',
  timeline: 'Timeline',
  arcs: 'Arcs',
  threads: 'Subplots',
  clues: 'Clues',
  storyboard: 'Storyboard',
  mood: 'Mood',
  manuscript: 'Manuscript',
  pacing: 'Pacing',
} as const
type View = keyof typeof VIEW_LABELS

const GROUPS: ReadonlyArray<{ id: string; label: string; views: readonly View[] }> = [
  { id: 'overview', label: 'Overview', views: ['overview'] },
  { id: 'plan', label: 'Plan', views: ['outline', 'board', 'map', 'hub'] },
  { id: 'time', label: 'Time', views: ['timeline'] },
  { id: 'characters', label: 'Characters', views: ['arcs', 'threads', 'clues'] },
  { id: 'pictures', label: 'Pictures', views: ['storyboard', 'mood'] },
  { id: 'manuscript', label: 'Manuscript', views: ['manuscript', 'pacing'] },
]
const groupOf = (v: View) => GROUPS.find((g) => g.views.includes(v))!

export function Planner({
  doc,
  story,
  plan,
  overview,
}: {
  doc: SpaceDoc
  story: Project
  plan: StoryPlan
  /** The story's other panels (what's in it, the shared world). */
  overview: ReactNode
}) {
  const [params, setParams] = useSearchParams()
  // Once the story's header scrolls away, its name shows in the pinned tab row (D58).
  const [headerGone, setHeaderGone] = useState(false)
  useEffect(() => {
    const head = document.querySelector('[data-story-head]')
    if (!head || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setHeaderGone(!e!.isIntersecting), {
      rootMargin: '-56px 0px 0px 0px',
    })
    io.observe(head)
    return () => io.disconnect()
  }, [])
  const edit = usePlanEdit(plan.id)
  const asked = params.get('view')
  const view: View = asked && asked in VIEW_LABELS ? (asked as View) : 'overview'
  const group = groupOf(view)
  // Coming back to a group shows the view you last had open in it.
  const [lastIn, setLastIn] = useState<Record<string, View>>({})
  const sceneId = params.get('scene')
  const scene = sceneId ? owningScene(plan.outline.nodes, sceneId) : undefined
  // A part's own workspace (D50): ?el=<line id>, over whichever view you came from.
  const elId = params.get('el')
  const element = elId ? findPlanNode(plan.outline.nodes, elId) : undefined

  const update = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  const show = (v: View) => {
    setLastIn((l) => ({ ...l, [groupOf(v).id]: v }))
    update({ view: v === 'overview' ? null : v, el: null })
  }
  const select = (id: ID | null) => update({ scene: id })
  const openElement = (id: ID) => update({ el: id, scene: null })
  /** From Arcs/Threads: show the scene beside the outline. */
  const openScene = (id: ID) => update({ view: 'outline', scene: id })

  const openClues = clueStatus(plan).filter((c) => c.state !== 'paid off').length
  const order: TimelineOrder = params.get('order') === 'story' ? 'story' : 'told'
  const setOrder = (o: TimelineOrder) => update({ order: o === 'story' ? o : null })
  const showPanel =
    !element &&
    scene &&
    ['outline', 'board', 'timeline', 'map', 'storyboard', 'arcs', 'threads', 'clues'].includes(view)
  const props = { doc, plan, edit, onOpenScene: openScene }

  return (
    <section className={styles.planner} aria-label="Story plan">
      <div className={styles.bar} data-compact={headerGone || undefined}>
        {headerGone && (
          <button
            type="button"
            className={styles.barTitle}
            title={`${story.title} — back to the top`}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            {story.title || 'Untitled story'}
          </button>
        )}
        <div role="tablist" aria-label="Story views" className={styles.tabs}>
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group.id === g.id}
              className={styles.tab}
              onClick={() => show(lastIn[g.id] ?? g.views[0]!)}
            >
              {g.id === 'overview' && <LayoutDashboard size={14} aria-hidden="true" />}
              {g.label}
              {g.id === 'characters' && openClues > 0 && (
                <span
                  className={styles.tabCount}
                  data-alert
                  title={`${openClues} clue${openClues === 1 ? '' : 's'} planted but not paid off yet`}
                >
                  {openClues} open
                </span>
              )}
            </button>
          ))}
        </div>
        {group.views.length > 1 && (
          <Segmented
            label={`${group.label} views`}
            options={group.views.map((v) => ({ value: v, label: VIEW_LABELS[v] }))}
            value={view}
            onChange={show}
          />
        )}
        <div className={styles.barActions}>
          {view !== 'overview' && <StructureMenu plan={plan} storyTitle={story.title} />}
          <VersionMenu doc={doc} story={story} plan={plan} />
        </div>
      </div>

      <div className={styles.body} data-panel={showPanel || undefined}>
        <div className={styles.main} role="tabpanel" aria-label={VIEW_LABELS[view]}>
          {!element && view === 'outline' && (
            // The outline, with what's not placed yet beside it (D66).
            <div className={styles.withWaiting}>
              <PlanOutline
                doc={doc}
                plan={plan}
                edit={edit}
                selectedId={scene?.id ?? null}
                onSelect={select}
                onOpenElement={openElement}
              />
              <Unplaced plan={plan} edit={edit} variant="side" onPlaced={select} />
            </div>
          )}
          {!element && view === 'board' && (
            <PlanBoard
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {!element && view === 'timeline' && (
            <PlanTimeline
              doc={doc}
              plan={plan}
              edit={edit}
              order={order}
              onOrder={setOrder}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {!element && view === 'arcs' && (
            <CharactersView
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {!element && view === 'threads' && (
            <SubplotsView
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {!element && view === 'clues' && <CluesView {...props} />}
          {!element && view === 'hub' && (
            <StoryHub
              doc={doc}
              plan={plan}
              storyTitle={story.title}
              edit={edit}
              onView={(v) => show(v as View)}
              selectedId={scene?.id ?? null}
              onSelect={select}
              onOpenElement={openElement}
              order={order}
              onOrder={setOrder}
            />
          )}
          {!element && view === 'map' && (
            <StoryMapView
              doc={doc}
              story={story}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
              onOpenElement={openElement}
            />
          )}
          {!element && view === 'storyboard' && (
            <StoryboardView
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {!element && view === 'mood' && <MoodBoard doc={doc} story={story} />}
          {!element && view === 'manuscript' && (
            <ManuscriptView
              doc={doc}
              story={story}
              plan={plan}
              edit={edit}
              checksOpen={params.get('checks') === '1'}
              onChecks={(open) => update({ checks: open ? '1' : null })}
              onOpenElement={openElement}
            />
          )}
          {!element && view === 'pacing' && (
            <PacingView doc={doc} plan={plan} onOpenScene={openScene} />
          )}
          {element && (
            <ElementWorkspace
              doc={doc}
              plan={plan}
              node={element}
              edit={edit}
              onBack={() => update({ el: null })}
              onOpen={openElement}
            />
          )}
          {!element && view === 'overview' && (
            <StoryOverview
              doc={doc}
              story={story}
              plan={plan}
              edit={edit}
              after={overview}
              onOpenScene={openScene}
              onView={(v) => show(v as View)}
              onChecks={() => update({ view: 'manuscript', checks: '1', el: null })}
            />
          )}
        </div>
        {showPanel && (
          <SceneDetails
            doc={doc}
            plan={plan}
            scene={scene}
            edit={edit}
            onClose={() => select(null)}
            onOpen={() => openElement(scene.id)}
          />
        )}
      </div>
    </section>
  )
}

/** Versions of the plan: try a variation, switch between them, tidy up. */
function VersionMenu({ doc, story, plan }: { doc: SpaceDoc; story: Project; plan: StoryPlan }) {
  const { perform, undo } = useActions()
  const [dialog, setDialog] = useState<'copy' | 'rename' | null>(null)
  const [name, setName] = useState('')
  const versions = plansOf(doc, story.id)

  function submit() {
    if (dialog === 'copy') {
      const r = perform('Try a variation', (ctx, d) => duplicatePlan(d!, plan.id, name, ctx))
      if (r) toast(`Now on “${r.plan.title}” — “${plan.title}” is kept as it was`)
    } else if (dialog === 'rename') {
      perform('Rename version', (ctx, d) =>
        updatePlan(d!, plan.id, { title: name.trim() || plan.title }, ctx),
      )
    }
    setDialog(null)
  }

  return (
    <>
      <Menu
        align="end"
        trigger={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Version: ${plan.title}`}
            title={`Version: ${plan.title}`}
          >
            <GitBranch size={14} aria-hidden="true" />
            {versions.length > 1 ? plan.title : 'Versions'}
          </Button>
        }
        items={[
          ...versions.map((v) => ({
            label: v.title,
            icon: v.id === plan.id ? Check : undefined,
            onSelect: () => {
              if (v.id !== plan.id) perform('Switch version', (ctx, d) => switchPlan(d!, v.id, ctx))
            },
          })),
          {
            label: 'Try a variation…',
            icon: Copy,
            opensDialog: true,
            onSelect: () => {
              setName(`${plan.title} — variation`)
              setDialog('copy')
            },
          },
          {
            label: 'Rename this version…',
            icon: Pencil,
            opensDialog: true,
            onSelect: () => {
              setName(plan.title)
              setDialog('rename')
            },
          },
          ...(versions.length > 1
            ? [
                {
                  label: 'Delete this version',
                  icon: Trash2,
                  danger: true,
                  onSelect: () => {
                    perform('Delete version', (ctx, d) => trashPlan(d!, plan.id, ctx))
                    toast(`Moved “${plan.title}” to the Trash`, {
                      action: { label: 'Undo', run: () => undo() },
                    })
                  },
                },
              ]
            : []),
        ]}
      />
      <Dialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === 'copy' ? 'Try a variation' : 'Rename this version'}
        description={
          dialog === 'copy'
            ? 'Makes a copy of this plan to change freely. The current version stays exactly as it is, and you can switch back any time.'
            : undefined
        }
        onSubmit={submit}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {dialog === 'copy' ? 'Make the copy' : 'Rename'}
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={name}
          autoFocus
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
      </Dialog>
    </>
  )
}
