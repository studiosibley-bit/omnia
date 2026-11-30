import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { fieldByKey, refsByKey } from '../../core/fields'
import type { SpaceKind } from '../../core/model/types'
import { createEntity, createSpace } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'
import { usePalette } from './CommandPalette'

// The palette's open state is app-wide; start every test with it closed.
afterEach(() => usePalette.setState({ open: false }))

async function setup(kind: SpaceKind = 'story') {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Tidelands', kind }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const make = (typeKey: string, title: string) =>
    s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, typeKey).id, title }, ctx),
    )!.entity
  const open = (path: string) => {
    const router = createMemoryRouter(routes, { initialEntries: [path] })
    render(
      <WorkspaceProvider store={store}>
        <RouterProvider router={router} />
      </WorkspaceProvider>,
    )
    return router
  }
  return { s, space, make, open, user: userEvent.setup() }
}

describe('⌘K palette', () => {
  it('opens from anywhere and jumps to an entry by name', async () => {
    const { space, make, open, user } = await setup()
    const maren = make('character', 'Maren Ashvale')
    make('location', 'Saltmere')
    const router = open(`/space/${space.id}`)

    await screen.findByRole('heading', { name: 'Tidelands' })
    await user.keyboard('{Meta>}k{/Meta}')
    const dialog = await screen.findByRole('dialog', { name: 'Search and jump' })
    await user.keyboard('mar')
    expect(within(dialog).getByRole('option', { name: /Maren Ashvale/ })).toBeInTheDocument()
    expect(within(dialog).queryByRole('option', { name: /Saltmere/ })).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe(`/space/${space.id}/entry/${maren.id}`)
  })

  it('creates a new entry straight from what you typed', async () => {
    const { s, space, open, user } = await setup()
    open(`/space/${space.id}`)
    await screen.findByRole('heading', { name: 'Tidelands' })
    await user.click(screen.getByRole('button', { name: /Search or jump/ }))
    await user.keyboard('Captain Vell')
    await user.click(
      await screen.findByRole('option', { name: /Create “Captain Vell” as Character/ }),
    )
    const vell = Object.values(s().doc!.entities).find((e) => e.title === 'Captain Vell')!
    expect(s().doc!.entityTypes[vell.typeId]!.name).toBe('Character')
  })

  it('finds notes by what is written inside them', async () => {
    const { space, make, open, user } = await setup('planning')
    make('note', 'Weekend')
    open(`/space/${space.id}`)
    await screen.findByRole('heading', { name: 'Tidelands' })
    await user.keyboard('{Meta>}k{/Meta}')
    await user.keyboard('weekend')
    expect(await screen.findByRole('option', { name: /Weekend/ })).toBeInTheDocument()
  })
})

describe('fewer clicks', () => {
  it('adds entries from the list without leaving it', async () => {
    const { s, space, open, user } = await setup()
    const type = typeByKey(s().doc!, 'character')
    const router = open(`/space/${space.id}/type/${type.id}?view=cards`)
    await user.type(
      await screen.findByPlaceholderText('Name your first character…'),
      'Maren{Enter}',
    )
    await user.type(
      await screen.findByPlaceholderText(/Add a character — type a name/),
      'Ilse{Enter}',
    )
    expect(
      Object.values(s().doc!.entities)
        .map((e) => e.title)
        .sort(),
    ).toEqual(['Ilse', 'Maren'])
    expect(router.state.location.pathname).toBe(`/space/${space.id}/type/${type.id}`)
  })

  it('the sidebar “+” creates and opens a new entry', async () => {
    const { s, space, open, user } = await setup()
    const router = open(`/space/${space.id}`)
    const sidebar = await screen.findByRole('complementary', { name: 'Main navigation' })
    await user.click(await within(sidebar).findByRole('button', { name: 'New location' }))
    const created = Object.values(s().doc!.entities)[0]!
    expect(router.state.location.pathname).toBe(`/space/${space.id}/entry/${created.id}`)
  })

  it('a link field can create the entry it points to', async () => {
    const { s, space, make, open, user } = await setup()
    const guild = make('organization', 'Lamplighters')
    open(`/space/${space.id}/entry/${guild.id}`)
    await user.click(await screen.findByRole('button', { name: 'Leader' }))
    await user.click(await screen.findByRole('button', { name: /Choose/ }))
    await user.keyboard('Brother Cassian')
    await user.click(
      await screen.findByRole('option', { name: /Create “Brother Cassian” as Character/ }),
    )

    const leader = refsByKey(s().doc!, guild.id, 'leader')[0]!
    expect(leader.title).toBe('Brother Cassian')
    expect(s().doc!.entityTypes[leader.typeId]!.name).toBe('Character')
    expect(fieldByKey(s().doc!.entities[guild.id]!, 'leader')).toBeDefined()
  })
})
