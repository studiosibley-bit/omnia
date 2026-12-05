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
import { StoryDashboard } from './StoryDashboard'
import { StructureMenu } from './StructureMenu'
import { usePlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

// The tabs, as in the mockup (D52). Older links still work: ?view=clues shows Subplots.
const VIEWS = [
  ['overview', 'Overview'],
  ['outline', 'Outline'],
  ['map', 'Story Map'],
  ['timeline', 'Timeline'],
  ['arcs', 'Arcs'],
  ['threads', 'Subplots'],
  ['board', 'Scene board'],
  ['storyboard', 'Storyboard'],
  ['mood', 'Mood Board'],
  ['manuscript', 'Manuscript'],
] as const
type View = (typeof VIEWS)[number][0]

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
  const asked = params.get('view') === 'clues' ? 'threads' : params.get('view')
  const view: View = VIEWS.some(([v]) => v === asked) ? (asked as View) : 'overview'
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
    ['outline', 'board', 'timeline', 'map', 'storyboard', 'arcs', 'threads'].includes(view)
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
        <div role="tablist" aria-label="Plan views" className={styles.tabs}>
          {VIEWS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className={styles.tab}
              onClick={() => update({ view: v === 'overview' ? null : v, el: null })}
            >
              {v === 'overview' && <LayoutDashboard size={14} aria-hidden="true" />}
              {label}
              {v === 'threads' && openClues > 0 && (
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
        <div className={styles.barActions}>
          {view !== 'overview' && <StructureMenu plan={plan} storyTitle={story.title} />}
          <VersionMenu doc={doc} story={story} plan={plan} />
        </div>
      </div>

      <div className={styles.body} data-panel={showPanel || undefined}>
        <div
          className={styles.main}
          role="tabpanel"
          aria-label={VIEWS.find(([v]) => v === view)![1]}
        >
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
            <div className={styles.stacked}>
              <SubplotsView
                doc={doc}
                plan={plan}
                edit={edit}
                selectedId={scene?.id ?? null}
                onSelect={select}
              />
              <h2 className={styles.stackedHead}>Clues</h2>
              <CluesView {...props} />
            </div>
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
            <StoryDashboard
              doc={doc}
              plan={plan}
              storyId={story.id}
              storyTitle={story.title}
              edit={edit}
              onView={(v) => update({ view: v, el: null })}
              after={overview}
              selectedId={scene?.id ?? null}
              onSelect={select}
              onOpenElement={openElement}
              order={order}
              onOrder={setOrder}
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
