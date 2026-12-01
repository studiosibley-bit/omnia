import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup() {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/settings'] })} />
    </WorkspaceProvider>,
  )
  return { user: userEvent.setup() }
}

afterEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-palette')
  document.getElementById('studio-palette')?.remove()
})

describe('Settings: appearance', () => {
  it('switches colour themes, makes your own, and goes back — remembered on this computer', async () => {
    const { user } = await setup()
    await user.click(await screen.findByRole('radio', { name: /Forest/ }))
    expect(document.documentElement.getAttribute('data-palette')).toBe('forest')
    expect(JSON.parse(localStorage.getItem('studio.appearance')!).theme).toBe('forest')

    // "Your own" starts from Forest's colours.
    await user.click(screen.getByRole('radio', { name: /Your own/ }))
    expect(document.documentElement.getAttribute('data-palette')).toBe('custom')
    expect(screen.getByLabelText('Accent colour')).toHaveValue('#2f9e6b')
    await user.click(screen.getByRole('radio', { name: 'Plain grey' }))
    expect(JSON.parse(localStorage.getItem('studio.appearance')!).custom.tintHue).toBeNull()

    await user.click(screen.getByRole('button', { name: /Back to the original colours/ }))
    expect(document.documentElement.hasAttribute('data-palette')).toBe(false)
  })
})
