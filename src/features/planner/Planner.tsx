/**
 * The story planner on a story's page (Stage 3, D34).
 *
 * One plan, several ways to look at it — Outline and Board are the same scenes
 * (edit either, the other follows), with Arcs, Threads and Clues alongside.
 * Selecting a scene anywhere opens its details beside it. The version menu
 * tries alternatives without touching the original.
 */
import { Check, Copy, GitBranch, Pencil, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import type { ID, Project, StoryPlan } from '../../core/model/types'
import {
  clueStatus,
  duplicatePlan,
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
import { MentionTextarea } from '../mentions/MentionTextarea'
import { PlanBoard } from './PlanBoard'
import { PlanOutline } from './PlanOutline'
import { ArcsView, CluesView, ThreadsView } from './PlanTools'
import { SceneDetails } from './SceneDetails'
import { StructureMenu } from './StructureMenu'
import { usePlanEdit } from './usePlanEdit'
import styles from './Planner.module.css'

const VIEWS = [
  ['outline', 'Outline'],
  ['board', 'Board'],
  ['arcs', 'Arcs'],
  ['threads', 'Threads'],
  ['clues', 'Clues'],
  ['overview', 'Overview'],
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
  const edit = usePlanEdit(plan.id)
  const view: View = VIEWS.some(([v]) => v === params.get('view'))
    ? (params.get('view') as View)
    : 'outline'
  const sceneId = params.get('scene')
  const scene = sceneId ? owningScene(plan.outline.nodes, sceneId) : undefined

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
  /** From Arcs/Threads: show the scene beside the outline. */
  const openScene = (id: ID) => update({ view: 'outline', scene: id })

  const openClues = clueStatus(plan).filter((c) => c.state !== 'paid off').length
  const showPanel = scene && (view === 'outline' || view === 'board')
  const props = { doc, plan, edit, onOpenScene: openScene }

  return (
    <section className={styles.planner} aria-label="Story plan">
      <div className={styles.bar}>
        <div role="tablist" aria-label="Plan views" className={styles.tabs}>
          {VIEWS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className={styles.tab}
              onClick={() => update({ view: v === 'outline' ? null : v })}
            >
              {label}
              {v === 'threads' && plan.threads.length > 0 && (
                <span className={styles.tabCount}>{plan.threads.length}</span>
              )}
              {v === 'clues' && openClues > 0 && (
                <span className={styles.tabCount} data-alert>
                  {openClues}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className={styles.barActions}>
          <StructureMenu plan={plan} storyTitle={story.title} />
          <VersionMenu doc={doc} story={story} plan={plan} />
        </div>
      </div>

      <div className={styles.body} data-panel={showPanel || undefined}>
        <div
          className={styles.main}
          role="tabpanel"
          aria-label={VIEWS.find(([v]) => v === view)![1]}
        >
          {view === 'outline' && (
            <PlanOutline
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {view === 'board' && (
            <PlanBoard
              doc={doc}
              plan={plan}
              edit={edit}
              selectedId={scene?.id ?? null}
              onSelect={select}
            />
          )}
          {view === 'arcs' && <ArcsView {...props} />}
          {view === 'threads' && <ThreadsView {...props} />}
          {view === 'clues' && <CluesView {...props} />}
          {view === 'overview' && (
            <div className={styles.overview}>
              {/* Premise and synopsis share one sheet, headed like every other block. */}
              <section className={styles.overviewSheet}>
                <label className={styles.overviewField}>
                  <span className={styles.overviewHeading}>Premise</span>
                  <MentionTextarea
                    className={styles.detailsText}
                    value={plan.premise}
                    placeholder="What if…? The idea the whole story grows from."
                    onChange={(premise) =>
                      edit('Edit premise', () => ({ premise }), `premise:${plan.id}`)
                    }
                  />
                </label>
                <label className={styles.overviewField}>
                  <span className={styles.overviewHeading}>Synopsis</span>
                  <MentionTextarea
                    className={styles.detailsText}
                    value={plan.synopsis}
                    aria-label="Synopsis"
                    placeholder="The whole story in a few paragraphs, beginning to end."
                    onChange={(synopsis) =>
                      edit('Edit synopsis', () => ({ synopsis }), `synopsis:${plan.id}`)
                    }
                  />
                </label>
              </section>
              {overview}
            </div>
          )}
        </div>
        {showPanel && (
          <SceneDetails
            doc={doc}
            plan={plan}
            scene={scene}
            edit={edit}
            onClose={() => select(null)}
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
          <Button variant="ghost" size="sm" aria-label={`Version: ${plan.title}`}>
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
                    toast(`Deleted “${plan.title}”`, {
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
