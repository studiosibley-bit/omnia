import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { createMap, nodesOf } from '../../core/maps'
import { createEntity, createSpace } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup(style: 'branches' | 'whiteboard' = 'branches') {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const s = () => store.getState()
  const { space } = s().perform('New space', (ctx) =>
    createSpace({ title: 'World', kind: 'story' }, ctx),
  )!
  await s().openSpace(space.id)
  s().perform('New', (ctx, d) =>
    createEntity(d!, { typeId: typeByKey(d!, 'character').id, title: 'Maren' }, ctx),
  )
  const { map } = s().perform('New map', (ctx, d) => createMap(d!, { title: 'Plot', style }, ctx))!
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/space/${space.id}/map/${map.id}`],
        })}
      />
    </WorkspaceProvider>,
  )
  const cards = () => nodesOf(s().doc!, map.id)
  return { s, map, cards, user: userEvent.setup() }
}

describe('Map page', () => {
  it('shows the map with its centre, and lists it in the sidebar', async () => {
    await setup()
    expect(await screen.findByRole('textbox', { name: 'Map name' })).toHaveValue('Plot')
    expect(screen.getByText('Branches')).toBeInTheDocument()
    expect(screen.getAllByText('Plot').length).toBeGreaterThan(0) // centre card + sidebar
    expect(screen.getByRole('button', { name: /Add entry/ })).toBeInTheDocument()
  })

  it('grows branches from the keyboard: Tab, type, Enter, type', async () => {
    const { cards, user } = await setup()
    const centre = (await screen.findAllByText('Plot')).find((el) =>
      el.closest('.react-flow__node'),
    )!
    fireEvent.click(centre) // (a plain click: the canvas's drag code needs a real window on mousedown)
    await user.keyboard('{Tab}')
    const editor = await screen.findByRole('textbox', { name: 'Card text' })
    await waitFor(() => expect(editor).toHaveFocus())
    await user.keyboard('First idea{Enter}')
    await waitFor(() => expect(cards().map((n) => n.text)).toContain('First idea'))
    const next = await screen.findByRole('textbox', { name: 'Card text' })
    await waitFor(() => expect(next).toHaveFocus())
    await user.keyboard('Second idea{Escape}')
    await waitFor(() => expect(cards()).toHaveLength(3))
    const [, a, b] = cards().sort((x, y) => x.createdAt - y.createdAt)
    expect(a!.parentId).toBe(b!.parentId) // siblings
  })

  it('a card started but left empty never reaches the data', async () => {
    const { cards, user } = await setup()
    const centre = (await screen.findAllByText('Plot')).find((el) =>
      el.closest('.react-flow__node'),
    )!
    fireEvent.click(centre) // (a plain click: the canvas's drag code needs a real window on mousedown)
    await user.keyboard('{Tab}')
    const editor = await screen.findByRole('textbox', { name: 'Card text' })
    await waitFor(() => expect(editor).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Card text' })).not.toBeInTheDocument(),
    )
    expect(cards()).toHaveLength(1)
  })

  it('the centre of a branches map can’t be deleted by accident', async () => {
    const { cards, user } = await setup()
    const centre = (await screen.findAllByText('Plot')).find((el) =>
      el.closest('.react-flow__node'),
    )!
    fireEvent.click(centre) // (a plain click: the canvas's drag code needs a real window on mousedown)
    await user.keyboard('{Delete}')
    expect(await screen.findByText(/The centre stays/)).toBeInTheDocument()
    expect(cards()).toHaveLength(1)
  })
})
