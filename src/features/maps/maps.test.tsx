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
    expect(screen.getByText('Branches map')).toBeInTheDocument()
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

describe('@ in a map card', () => {
  it('clicking “Create …” makes the entry and keeps you typing in the card', async () => {
    const { s, cards, user } = await setup()
    const centre = (await screen.findAllByText('Plot')).find((el) =>
      el.closest('.react-flow__node'),
    )!
    fireEvent.click(centre)
    await user.keyboard('{Tab}')
    const editor = await screen.findByRole('textbox', { name: 'Card text' })
    await waitFor(() => expect(editor).toHaveFocus())
    await user.keyboard('my friend @Charlie')
    const create = await screen.findByRole('option', { name: /Create “Charlie” as Character/ })
    await user.click(create)
    // Made, and the card is still being written.
    await waitFor(() =>
      expect(Object.values(s().doc!.entities).some((e) => e.title === 'Charlie')).toBe(true),
    )
    expect(screen.getByRole('textbox', { name: 'Card text' })).toHaveFocus()
    await user.keyboard('is coming{Escape}')
    const charlie = Object.values(s().doc!.entities).find((e) => e.title === 'Charlie')!
    await waitFor(() =>
      expect(
        cards().some((n) => n.text.includes(`(${charlie.id})`) && n.text.endsWith('is coming')),
      ).toBe(true),
    )
  })

  it('Tab on a new, empty card makes it a branch of the card above', async () => {
    const { cards, user } = await setup()
    const centre = (await screen.findAllByText('Plot')).find((el) =>
      el.closest('.react-flow__node'),
    )!
    fireEvent.click(centre)
    await user.keyboard('{Tab}')
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Card text' })).toHaveFocus())
    await user.keyboard('Plot line{Enter}')
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Card text' })).toHaveFocus())
    await user.keyboard('{Tab}')
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Card text' })).toHaveFocus())
    await user.keyboard('Twist{Escape}')
    await waitFor(() => expect(cards().map((n) => n.text)).toContain('Twist'))
    const line = cards().find((n) => n.text === 'Plot line')!
    expect(cards().find((n) => n.text === 'Twist')!.parentId).toBe(line.id)
  })
})

describe('an @name on a card', () => {
  it('opens its entry with one click, without editing the card', async () => {
    const { s, map, user } = await setup()
    const maren = Object.values(s().doc!.entities).find((e) => e.title === 'Maren')!
    const { addNode } = await import('../../core/maps')
    const centre = Object.values(s().doc!.mapNodes).find((n) => n.mapId === map.id)!
    s().perform('Card', (ctx, d) =>
      addNode(
        d!,
        { mapId: map.id, parentId: centre.id, text: `tea with @[Maren](${maren.id})` },
        ctx,
      ),
    )
    await user.click(await screen.findByRole('button', { name: 'Open Maren' }))
    expect(await screen.findByRole('textbox', { name: 'Character name' })).toHaveValue('Maren')
  })
})
