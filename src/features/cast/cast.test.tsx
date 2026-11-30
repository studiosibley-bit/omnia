import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { categoryOf } from '../../core/categories'
import { addLink, createEntity, createSpace, setFieldByKey } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup() {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const s = () => store.getState()
  const { space } = s().perform('New space', (ctx) =>
    createSpace({ title: 'W', kind: 'story' }, ctx),
  )!
  await s().openSpace(space.id)
  const type = typeByKey(s().doc!, 'character')
  const make = (title: string, role: string) => {
    const e = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: type.id, title }, ctx),
    )!.entity
    s().perform('Role', (ctx, d) =>
      setFieldByKey(d!, e.id, { key: 'role', label: 'Role', kind: 'select' }, role, ctx),
    )
    return e
  }
  const maren = make('Maren', 'Protagonist')
  const vell = make('Vell', 'Antagonist')
  make('Ilse', 'Supporting')
  s().perform('Link', (ctx, d) =>
    addLink(d!, { fromId: maren.id, toId: vell.id, kind: 'rival', directed: false }, ctx),
  )
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/space/${space.id}/type/${type.id}`],
        })}
      />
    </WorkspaceProvider>,
  )
  return { s, type, maren, vell, user: userEvent.setup() }
}

describe('Characters workspace', () => {
  it('lists characters by category and starts on a main character', async () => {
    const { user } = await setup()
    const dir = await screen.findByRole('region', { name: 'Characters' })
    expect(within(dir).getByRole('tab', { name: /Protagonist/ })).toBeInTheDocument()
    await user.click(within(dir).getByRole('tab', { name: /Antagonist/ }))
    expect(within(dir).getByText('Vell')).toBeInTheDocument()
    expect(within(dir).queryByText('Ilse')).not.toBeInTheDocument()
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(within(details).getByRole('heading', { name: 'Maren' })).toBeInTheDocument()
  })

  it('picking someone shows them on the right without leaving; a relationship opens for editing', async () => {
    const { s, maren, user } = await setup()
    const dir = await screen.findByRole('region', { name: 'Characters' })
    await user.click(within(dir).getByRole('button', { name: /Vell/ }))
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(await within(details).findByRole('heading', { name: 'Vell' })).toBeInTheDocument()
    await user.click(within(details).getByRole('button', { name: /Maren/ }))
    const history = await within(details).findByRole('textbox', { name: 'History' })
    await user.type(history, 'Since school')
    const link = Object.values(s().doc!.links).find((l) => l.fromId === maren.id)!
    await waitFor(() => expect(link && s().doc!.links[link.id]!.history).toBe('Since school'))
  })

  it('adds a character with just a name, in the category you’re looking at', async () => {
    const { s, user } = await setup()
    const dir = await screen.findByRole('region', { name: 'Characters' })
    await user.click(within(dir).getByRole('tab', { name: /Supporting/ }))
    await user.click(within(dir).getByRole('button', { name: /Add/ }))
    await user.keyboard('Cassian{Enter}')
    const cassian = Object.values(s().doc!.entities).find((e) => e.title === 'Cassian')!
    expect(categoryOf(cassian)).toBe('Supporting')
  })
})
