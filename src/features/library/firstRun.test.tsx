import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/App'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'
import { useShortcutsHelp } from '../../ui/ShortcutsDialog'

// jsdom can't draw pictures; the examples' drawings become tiny stand-ins.
vi.mock('../../ui/images', async (original) => ({
  ...(await original<typeof import('../../ui/images')>()),
  drawPicture: async (_svg: string, width: number, height: number) => ({
    data: new ArrayBuffer(8),
    mime: 'image/webp',
    width,
    height,
  }),
}))

afterEach(() => useShortcutsHelp.setState({ open: false }))

async function start() {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const router = createMemoryRouter(routes, { initialEntries: ['/'] })
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider router={router} />
    </WorkspaceProvider>,
  )
  return { store, router, user: userEvent.setup() }
}

describe('first run', () => {
  it('offers examples that open ready to explore, pictures and all', async () => {
    const { store, router, user } = await start()
    await user.click(await screen.findByRole('button', { name: /Examples/ }))
    await user.click(await screen.findByRole('menuitem', { name: /Research/ }))
    await screen.findByRole('heading', { name: 'Lighthouses (example)' })
    const space = store.getState().spaces[0]!
    expect(router.state.location.pathname).toBe(`/space/${space.id}`)
    expect(await store.getState().loadImage(space.coverImageId!)).toBeDefined()
  })

  it('no longer offers the old sample world button', async () => {
    await start()
    await screen.findByRole('heading', { name: /Where would you like to begin/ })
    expect(screen.queryByRole('button', { name: /Explore a sample world/ })).toBeNull()
  })

  it('offers to restore from a backup', async () => {
    await start()
    expect(await screen.findByRole('button', { name: /Restore from a backup/ })).toBeInTheDocument()
  })

  it('“?” shows the keyboard shortcuts', async () => {
    const { user } = await start()
    await screen.findByRole('heading', { name: /Where would you like to begin/ })
    await user.keyboard('?')
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  })
})
