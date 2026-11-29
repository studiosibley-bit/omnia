import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'
import { useShortcutsHelp } from '../../ui/ShortcutsDialog'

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
  it('offers a sample world that opens ready to explore', async () => {
    const { store, router, user } = await start()
    await user.click(await screen.findByRole('button', { name: /Explore a sample world/ }))
    const space = store.getState().spaces[0]!
    expect(space.title).toBe('The Tidelands (sample)')
    expect(router.state.location.pathname).toBe(`/space/${space.id}`)
    expect(
      await screen.findByRole('heading', { name: 'The Tidelands (sample)' }),
    ).toBeInTheDocument()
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
