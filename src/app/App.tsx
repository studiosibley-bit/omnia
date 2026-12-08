import { lazy, Suspense } from 'react'
import { createHashRouter, RouterProvider, type RouteObject } from 'react-router'
import { DesignSystem } from '../features/specimen/DesignSystem'
import { LibraryPage } from '../features/library/LibraryPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SpaceHome } from '../features/space/SpaceHome'
import { SpaceLayout } from '../features/space/SpaceLayout'
import { TrashPage } from '../features/space/TrashPage'
import { StoryPage } from '../features/space/StoryPage'
import { EntryPage } from '../features/entries/EntryPage'
import { TypePage } from '../features/entries/TypePage'
import { WritingHome } from '../features/writing/WritingHome'
import { WorkspaceProvider } from '../state/react'
import type { WorkspaceStore } from '../state/workspace'
import { PageLoading } from '../ui/PageLoading'
import { AppShell } from './AppShell'

// The map canvas brings a large library; load it only when a map is opened.
const MapPage = lazy(() => import('../features/maps/MapPage'))
// The Writing Studio's editor is large too (D67): loaded when a document is opened.
const WritingPage = lazy(() => import('../features/writing/WritingPage'))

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
          { path: 'trash', element: <TrashPage /> },
          { path: 'story/:projectId', element: <StoryPage /> },
          { path: 'write', element: <WritingHome /> },
          {
            path: 'write/:docId',
            element: (
              <Suspense fallback={<PageLoading label="Opening the document…" />}>
                <WritingPage />
              </Suspense>
            ),
          },
          {
            path: 'map/:mapId',
            element: (
              <Suspense fallback={<PageLoading label="Opening the map…" />}>
                <MapPage />
              </Suspense>
            ),
          },
        ],
      },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'design', element: <DesignSystem /> },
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
