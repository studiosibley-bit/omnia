import { useCallback } from 'react'
import type { ID, StoryPlan } from '../../core/model/types'
import { updatePlan, type PlanChanges } from '../../core/plans'
import { useActions } from '../../state/react'

/**
 * Edit a plan. `change` receives the plan as it is at that moment (never a
 * stale copy), so quick successive edits can't overwrite each other.
 */
export function usePlanEdit(planId: ID) {
  const { perform } = useActions()
  return useCallback(
    (label: string, change: (plan: StoryPlan) => PlanChanges, coalesceKey?: string) =>
      perform(
        label,
        (ctx, d) => {
          const plan = d!.plans[planId]
          return plan ? updatePlan(d!, planId, change(plan), ctx) : []
        },
        coalesceKey ? { coalesceKey } : undefined,
      ),
    [perform, planId],
  )
}

export type PlanEdit = ReturnType<typeof usePlanEdit>
