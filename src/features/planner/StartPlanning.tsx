import { ArrowRight, Check, PenLine, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { startWriting, storyWritingKind } from '../../core/manuscript'
import type { ID, SavedFramework, StructureKey } from '../../core/model/types'
import { removeFramework, startPlan } from '../../core/plans'
import { STRUCTURES, type Structure } from '../../core/structures'
import { useActions, useWorkspace } from '../../state/react'
import { toast } from '../../ui/toast'
import { Button } from '../../ui/Button'
import styles from './Planner.module.css'

/** Choose a shape for the story once; it lays out acts and beats to fill in. */
export function StartPlanning({ projectId }: { projectId: ID }) {
  const [choice, setChoice] = useState<StructureKey>('three-act')
  const { perform, undo } = useActions()
  const [, setParams] = useSearchParams()
  const doc = useWorkspace((s) => s.doc)!
  const navigate = useNavigate()
  const story = storyWritingKind(doc.projects[projectId]?.kind)
  // Built-ins, then this space's own templates (saved from other stories), then Blank.
  const builtins = STRUCTURES.filter((s) => s.key !== 'blank')
  const blank = STRUCTURES.find((s) => s.key === 'blank')!
  const saved = (doc.space.frameworks ?? []).map((f) => ({
    key: f.key,
    name: f.name,
    description: f.description || 'Your own structure, saved from a story.',
    summary: summarize(f.nodes),
    mine: true,
  }))
  const options = [
    ...builtins.map((s) => ({ ...s, summary: builtinSummary(s), mine: false })),
    ...saved,
    { ...blank, summary: '', mine: false },
  ]
  return (
    <section className={styles.start} aria-labelledby="start-planning">
      <h2 id="start-planning" className={styles.startTitle}>
        Plan this story
      </h2>
      <div className={styles.startWrite}>
        <div>
          <strong>Rather just write?</strong>
          <p>
            Start with a blank page.{' '}
            {story === 'novel' ? 'Chapter 1 opens' : 'The first scene opens'} ready for words, and
            you can plan whenever you like.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            const r = perform('Start writing', (ctx, d) => startWriting(d!, projectId, ctx))
            if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
          }}
        >
          <PenLine size={15} aria-hidden="true" /> Start writing
        </Button>
      </div>
      <p className={styles.startLede}>
        Or pick a shape to start from. It sets out the acts and key moments with a hint for each —
        rename, move or delete anything.
      </p>
      <fieldset className={styles.structures}>
        <legend className="visually-hidden">Story structure</legend>
        {options.map((s) => (
          <label key={s.key} className={styles.structure} data-selected={s.key === choice}>
            <input
              type="radio"
              name="structure"
              value={s.key}
              checked={s.key === choice}
              onChange={() => setChoice(s.key)}
              className="visually-hidden"
              aria-label={s.name}
            />
            <span className={styles.structureName}>
              {s.name} {s.mine && <span className={styles.structureMine}>Yours</span>}
            </span>
            <span className={styles.structureDesc}>{s.description}</span>
            {s.summary && <span className={styles.structureActs}>{s.summary}</span>}
            {s.key === choice && <Check size={16} className={styles.check} aria-hidden="true" />}
            {s.mine && (
              <button
                type="button"
                className={styles.structureRemove}
                aria-label={`Remove the template ${s.name}`}
                title="Remove this template"
                onClick={(e) => {
                  e.preventDefault()
                  perform('Remove template', (ctx, d) => removeFramework(d!, s.key, ctx))
                  if (choice === s.key) setChoice('three-act')
                  toast(`Removed “${s.name}”`, { action: { label: 'Undo', run: () => undo() } })
                }}
              >
                <X size={13} />
              </button>
            )}
          </label>
        ))}
      </fieldset>
      <Button
        variant="primary"
        onClick={() => {
          const r = perform('Start planning', (ctx, d) => startPlan(d!, projectId, choice, ctx))
          // Straight to the outline to fill in; the overview is home after that.
          if (r)
            setParams((p) => ({ ...Object.fromEntries(p), view: 'outline' }), { replace: true })
        }}
      >
        Start planning <ArrowRight size={15} aria-hidden="true" />
      </Button>
    </section>
  )
}

function builtinSummary(s: Structure): string {
  if (!s.acts.length) return ''
  const beats = s.acts.reduce((n, a) => n + a.beats.length, 0)
  return s.acts.map((a) => a.title.split(' — ')[0]).join(' · ') + (beats ? ` · ${beats} beats` : '')
}

function summarize(nodes: SavedFramework['nodes']): string {
  let inner = 0
  const count = (list: SavedFramework['nodes']) =>
    list.forEach((n) => {
      inner++
      count(n.children)
    })
  nodes.forEach((n) => count(n.children))
  return nodes.map((n) => n.title || 'Untitled').join(' · ') + (inner ? ` · ${inner} more` : '')
}
