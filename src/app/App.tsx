import { createHashRouter, RouterProvider, type RouteObject } from 'react-router'
import { DesignSystem } from '../features/specimen/DesignSystem'
import { ProfilePreview } from '../features/specimen/ProfilePreview'
import { LibraryPage } from '../features/library/LibraryPage'
import { SpaceHome } from '../features/space/SpaceHome'
import { SpaceLayout } from '../features/space/SpaceLayout'
import { EntryPage } from '../features/entries/EntryPage'
import { TypePage } from '../features/entries/TypePage'
import { WorkspaceProvider } from '../state/react'
import type { WorkspaceStore } from '../state/workspace'
import { AppShell } from './AppShell'

/*
 * Hash-based routes (#/space/…) work identically in the browser and inside the
 * desktop app, where there is no web server to handle real URLs.
 */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <LibraryPage /> },
      {
        path: 'space/:spaceId',
        element: <SpaceLayout />,
        children: [
          { index: true, element: <SpaceHome /> },
          { path: 'type/:typeId', element: <TypePage /> },
          { path: 'entry/:entryId', element: <EntryPage /> },
        ],
      },
      { path: 'design', element: <DesignSystem /> },
      { path: 'design/profile', element: <ProfilePreview /> },
      { path: '*', element: <LibraryPage /> },
    ],
  },
]

const router = createHashRouter(routes)

export function App({ store }: { store: WorkspaceStore }) {
  return (
    <WorkspaceProvider store={store}>
      <RouterProvider router={router} />
    </WorkspaceProvider>
  )
}
