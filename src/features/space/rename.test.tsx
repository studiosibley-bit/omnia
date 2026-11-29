import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { createSpace } from '../../core/ops'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup() {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Untitled space', kind: 'planning' }, ctx))!
  await store.getState().openSpace(space.id)
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: [`/space/${space.id}`] })}
      />
    </WorkspaceProvider>,
  )
  return { title: () => store.getState().doc!.space.title, user: userEvent.setup() }
}

describe('Renaming a space', () => {
  it('renames in place on the overview: type, Enter; Escape puts it back', async () => {
    const { title, user } = await setup()
    const name = await screen.findByRole('textbox', { name: 'Space name' })
    await user.click(name)
    await user.keyboard('Home & family{Enter}')
    expect(title()).toBe('Home & family')
    expect(name).toHaveValue('Home & family')

    await user.click(name)
    await user.keyboard('Oops{Escape}')
    expect(title()).toBe('Home & family')
    expect(name).toHaveValue('Home & family')

    // An empty name is never saved.
    await user.click(name)
    await user.keyboard('{Backspace}{Enter}')
    expect(title()).toBe('Home & family')
  })

  it('renames from the space’s menu in the sidebar', async () => {
    const { title, user } = await setup()
    await user.click(await screen.findByRole('button', { name: 'Untitled space options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Rename…' }))
    const field = await screen.findByRole('textbox', { name: 'Name' })
    await user.clear(field)
    await user.type(field, 'Garden plans{Enter}')
    await waitFor(() => expect(title()).toBe('Garden plans'))
    // The sidebar and the overview follow.
    expect(await screen.findByRole('button', { name: 'Garden plans options' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Space name' })).toHaveValue('Garden plans')
  })
})
