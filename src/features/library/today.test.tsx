import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { createSpace } from '../../core/ops'
import { logWords } from '../../core/writingStats'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

describe('one Today for the library (D114)', () => {
  it('adds up every space, and sets one daily goal for all of them', async () => {
    const adapter = createMemoryAdapter()
    const store = createWorkspaceStore({ adapter, saveDelay: 10_000 })
    await store.getState().init()
    const s = () => store.getState()
    for (const [title, words] of [
      ['Novel', 300],
      ['Notes', 45],
    ] as const) {
      const { space } = s().perform('New space', (ctx) =>
        createSpace({ title, kind: 'story' }, ctx),
      )!
      await s().openSpace(space.id)
      s().perform('Write', (ctx, d) => logWords(d!, words, ctx))
    }
    await s().closeSpace()
    render(
      <WorkspaceProvider store={store}>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />
      </WorkspaceProvider>,
    )
    const user = userEvent.setup()
    const today = await screen.findByRole('region', { name: 'Today' })
    expect(within(today).getByText('345')).toBeInTheDocument()
    expect(within(today).getByRole('link', { name: 'Novel' })).toBeInTheDocument()

    await user.click(within(today).getByRole('button', { name: 'Set a daily goal' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Words a day' }), '500')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(within(today).getByText('/ 500 words')).toBeInTheDocument()
    expect(within(today).getByRole('progressbar', { name: 'Daily goal' })).toHaveAttribute(
      'aria-valuenow',
      '69',
    )
    // Kept in the app's settings, so it's there next time.
    expect(await adapter.getSetting('dailyGoal')).toBe(500)
    const again = createWorkspaceStore({ adapter, saveDelay: 10_000 })
    await again.getState().init()
    expect(again.getState().dailyGoal).toBe(500)
  })
})
