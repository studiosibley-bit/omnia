import { ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import type { ID, StructureKey } from '../../core/model/types'
import { startPlan } from '../../core/plans'
import { STRUCTURES } from '../../core/structures'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import styles from './Planner.module.css'

/** Choose a shape for the story once; it lays out acts and beats to fill in. */
export function StartPlanning({ projectId }: { projectId: ID }) {
  const [choice, setChoice] = useState<StructureKey>('three-act')
  const { perform } = useActions()
  return (
    <section className={styles.start} aria-labelledby="start-planning">
      <h2 id="start-planning" className={styles.startTitle}>
        Plan this story
      </h2>
      <p className={styles.startLede}>
        Pick a shape to start from. It sets out the acts and key moments with a hint for each —
        rename, move or delete anything.
      </p>
      <fieldset className={styles.structures}>
        <legend className="visually-hidden">Story structure</legend>
        {STRUCTURES.map((s) => (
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
            <span className={styles.structureName}>{s.name}</span>
            <span className={styles.structureDesc}>{s.description}</span>
            {s.acts.length > 0 && (
              <span className={styles.structureActs}>
                {s.acts.map((a) => a.title.split(' — ')[0]).join(' · ')}
                {s.acts.some((a) => a.beats.length) &&
                  ` · ${s.acts.reduce((n, a) => n + a.beats.length, 0)} beats`}
              </span>
            )}
            {s.key === choice && <Check size={16} className={styles.check} aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
      <Button
        variant="primary"
        onClick={() => perform('Start planning', (ctx, d) => startPlan(d!, projectId, choice, ctx))}
      >
        Start planning <ArrowRight size={15} aria-hidden="true" />
      </Button>
    </section>
  )
}
