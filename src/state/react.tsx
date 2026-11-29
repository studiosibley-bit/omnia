import { createContext, useContext, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { WorkspaceState, WorkspaceStore } from './workspace'

const StoreContext = createContext<WorkspaceStore | null>(null)

export function WorkspaceProvider({
  store,
  children,
}: {
  store: WorkspaceStore
  children: ReactNode
}) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useWorkspaceStore(): WorkspaceStore {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useWorkspace must be used inside <WorkspaceProvider>')
  return store
}

/** Subscribe to part of the workspace. Re-renders only when that part changes. */
export function useWorkspace<T>(selector: (s: WorkspaceState) => T): T {
  return useStore(useWorkspaceStore(), selector)
}

/** Like useWorkspace, for selectors that build a new array/object (compared item by item). */
export function useWorkspaceShallow<T>(selector: (s: WorkspaceState) => T): T {
  return useStore(useWorkspaceStore(), useShallow(selector))
}

/** The workspace actions (stable; never cause re-renders). */
export function useActions() {
  return useWorkspaceStore().getState()
}
