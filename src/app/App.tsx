import { createHashRouter, RouterProvider } from 'react-router'
import { DesignSystem } from '../features/specimen/DesignSystem'
import { ProfilePreview } from '../features/specimen/ProfilePreview'
import { LibraryPage } from '../features/library/LibraryPage'
import { SpaceHome } from '../features/space/SpaceHome'
import { WorkspaceProvider } from '../state/react'
import type { WorkspaceStore } from '../state/workspace'
import { AppShell } from './AppShell'

/*
 * Hash-based routes (#/space/…) work identically in the browser and inside the
 * desktop app, where there is no web server to handle real URLs.
 */
const router = createHashRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <LibraryPage /> },
      { path: 'space/:spaceId', element: <SpaceHome /> },
      { path: 'design', element: <DesignSystem /> },
      { path: 'design/profile', element: <ProfilePreview /> },
      { path: '*', element: <LibraryPage /> },
    ],
  },
])

export function App({ store }: { store: WorkspaceStore }) {
  return (
    <WorkspaceProvider store={store}>
      <RouterProvider router={router} />
    </WorkspaceProvider>
  )
}
