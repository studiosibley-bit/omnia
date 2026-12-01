import { createContext, useContext } from 'react'
import type { ID } from '../../core/model/types'

export type FinishHow = 'enter' | 'tab' | 'escape' | 'blur' | 'mention'

export interface MapActions {
  startEdit: (id: ID) => void
  finishEdit: (id: ID, value: string, how: FinishHow) => void
  toggleCollapse: (id: ID) => void
  openEntry: (entityId: ID) => void
  /** A plot board's card for a scene or part of the plan: open its workspace (D54). */
  openPlanPart: (planNodeId: ID) => void
  startLineEdit: (edgeId: string) => void
  /** null = cancelled. */
  finishLineEdit: (edgeId: string, value: string | null) => void
}

/** What cards and lines on the canvas can ask the map to do. */
export const MapActionsContext = createContext<MapActions | null>(null)
export const useMapActions = () => useContext(MapActionsContext)!
