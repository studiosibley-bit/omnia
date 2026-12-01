import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { categoryOf } from '../../core/categories'
import { mentionToken } from '../../core/mentions'
import {
  addLink,
  createEntity,
  createLinkedEntity,
  createSpace,
  setFieldByKey,
} from '../../core/ops'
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
    await user.click(within(dir).getByRole('button', { name: /New character/ }))
    await user.keyboard('Cassian{Enter}')
    const cassian = Object.values(s().doc!.entities).find((e) => e.title === 'Cassian')!
    expect(categoryOf(cassian)).toBe('Supporting')
  })
})

async function setupKind(kind: 'research' | 'planning') {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const s = () => store.getState()
  const { space } = s().perform('New space', (ctx) => createSpace({ title: 'W', kind }, ctx))!
  await s().openSpace(space.id)
  const make = (key: string, title: string, summary = '') =>
    s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, key).id, title, summary }, ctx),
    )!.entity
  return { store, s, space, make, user: userEvent.setup() }
}

function show(store: ReturnType<typeof createWorkspaceStore>, path: string) {
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </WorkspaceProvider>,
  )
}

describe('Connections map (research & planning)', () => {
  it('Topics opens on the map with topics, sources and notes; mentions count', async () => {
    const { store, s, space, make, user } = await setupKind('research')
    const zoo = make('topic', 'Zoo animals')
    const zebra = make('topic', 'Zebras', `Lives with ${mentionToken(zoo.id, 'Zoo animals')}`)
    const src = make('source', 'zoo.com')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: src.id, toId: zebra.id, kind: 'source for' }, ctx),
    )
    show(store, `/space/${space.id}/type/${typeByKey(s().doc!, 'topic').id}`)
    // The directory lists topics only; the source shows up as what's connected.
    const dir = await screen.findByRole('region', { name: 'Topics' })
    expect(within(dir).queryByRole('tab')).not.toBeInTheDocument()
    expect(within(dir).queryByText('zoo.com')).not.toBeInTheDocument()
    await user.click(within(dir).getByRole('button', { name: /Zebras/ }))
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(await within(details).findByRole('heading', { name: 'Zebras' })).toBeInTheDocument()
    // The stored link, read from Zebras' side, and the @mention.
    expect(within(details).getByText('source for')).toBeInTheDocument()
    expect(
      within(within(details).getByRole('list', { name: 'Mentions' })).getByText('Zoo animals'),
    ).toBeInTheDocument()
  })

  it('Projects opens on the map; a project lists and adds its tasks, which stay off the map', async () => {
    const { store, s, space, make, user } = await setupKind('planning')
    const garden = make('project', 'Garden')
    make('task', 'Loose task')
    make('person', 'Ana')
    show(store, `/space/${space.id}/type/${typeByKey(s().doc!, 'project').id}`)
    const dir = await screen.findByRole('region', { name: 'Projects' })
    expect(within(dir).queryByText('Loose task')).not.toBeInTheDocument()
    expect(within(dir).queryByText('Ana')).not.toBeInTheDocument()
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(await within(details).findByRole('heading', { name: 'Garden' })).toBeInTheDocument()
    await user.type(
      within(details).getByRole('textbox', { name: /New task in Garden/ }),
      'Buy seeds{Enter}',
    )
    expect(await within(details).findByRole('link', { name: 'Buy seeds' })).toBeInTheDocument()
    const seeds = Object.values(s().doc!.entities).find((e) => e.title === 'Buy seeds')!
    const link = Object.values(s().doc!.links).find((l) => l.fromId === seeds.id)!
    expect(link.toId).toBe(garden.id)
    await user.click(within(details).getByRole('checkbox', { name: 'Done: Buy seeds' }))
    await waitFor(() =>
      expect(s().doc!.entities[seeds.id]!.fields.find((f) => f.key === 'done')?.value).toBe(true),
    )
  })
})

describe('Connections map: something connected to a project', () => {
  it('shows on the right without re-centring, with a way back', async () => {
    const { store, s, space, make, user } = await setupKind('planning')
    const garden = make('project', 'Garden')
    const ana = make('person', 'Ana')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: ana.id, toId: garden.id, kind: 'helps with' }, ctx),
    )
    const type = typeByKey(s().doc!, 'project')
    show(store, `/space/${space.id}/type/${type.id}?who=${garden.id}&item=${ana.id}`)
    const details = await screen.findByRole('complementary', { name: 'Details' })
    expect(await within(details).findByRole('heading', { name: 'Ana' })).toBeInTheDocument()
    await user.click(within(details).getByRole('button', { name: /Back to Garden/ }))
    expect(await within(details).findByRole('heading', { name: 'Garden' })).toBeInTheDocument()
  })
})

describe('Adding a connection to someone new', () => {
  it('a project can connect to a new person, made right there', async () => {
    const { store, s, space, make, user } = await setupKind('planning')
    const garden = make('project', 'Garden')
    show(store, `/space/${space.id}/type/${typeByKey(s().doc!, 'project').id}`)
    const details = await screen.findByRole('complementary', { name: 'Details' })
    await within(details).findByRole('heading', { name: 'Garden' })
    await user.click(within(details).getByRole('button', { name: 'Add' }))
    await user.keyboard('Grandma')
    await user.click(await screen.findByRole('option', { name: /Create “Grandma” as Person/ }))
    await user.click(screen.getByRole('button', { name: 'related to' }))
    await user.click(screen.getByRole('button', { name: 'Add connection' }))
    const grandma = Object.values(s().doc!.entities).find((e) => e.title === 'Grandma')!
    expect(s().doc!.entityTypes[grandma.typeId]!.presetKey).toBe('person')
    const link = Object.values(s().doc!.links).find((l) => l.toId === grandma.id)!
    expect(link.fromId).toBe(garden.id)
  })
})

describe('Connections with the same reason', () => {
  it('stay one row each in lists (grouping is only on the map)', async () => {
    const { store, s, space, make } = await setupKind('planning')
    const garden = make('project', 'Garden')
    for (const name of ['Ana', 'Ben']) {
      const p = make('person', name)
      s().perform('Link', (ctx, d) =>
        addLink(d!, { fromId: p.id, toId: garden.id, kind: 'helps with' }, ctx),
      )
    }
    show(store, `/space/${space.id}/entry/${garden.id}`)
    const panel = (await screen.findByRole('heading', { name: 'Connections' })).closest('section')!
    const rows = within(panel as HTMLElement).getAllByText('helps with')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.closest('li')).toHaveTextContent('Ana')
    expect(rows[1]!.closest('li')).toHaveTextContent('Ben')
  })
})

describe('Sub-topics on the map', () => {
  it('says which is the sub-topic and where it sits', async () => {
    const { store, s, space, make } = await setupKind('research')
    const zoo = make('topic', 'Zoo')
    const zebras = make('topic', 'Zebras')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: zebras.id, toId: zoo.id, kind: 'part of' }, ctx),
    )
    const type = typeByKey(s().doc!, 'topic')
    show(store, `/space/${space.id}/type/${type.id}?who=${zebras.id}`)
    const details = await screen.findByRole('complementary', { name: 'Details' })
    await within(details).findByRole('heading', { name: 'Zebras' })
    expect(within(details).getByRole('navigation', { name: 'Part of' })).toHaveTextContent('Zoo')
    expect(within(details).getByText('Sub-topic')).toBeInTheDocument()
    // The parent is the path, not repeated under Connections.
    expect(within(details).queryByText('parent topic')).not.toBeInTheDocument()
  })

  it('“Add” under Sub-topics puts a topic inside the chosen one', async () => {
    const { store, s, space, make, user } = await setupKind('research')
    const zoo = make('topic', 'Zoo')
    const zebras = make('topic', 'Zebras')
    make('note', 'Some note')
    const type = typeByKey(s().doc!, 'topic')
    show(store, `/space/${space.id}/type/${type.id}?who=${zoo.id}`)
    const details = await screen.findByRole('complementary', { name: 'Details' })
    await within(details).findByRole('heading', { name: 'Zoo' })
    await user.click(within(details).getByRole('button', { name: 'Add sub-topic' }))
    // Only topics are offered.
    expect(screen.queryByRole('option', { name: /Some note/ })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('option', { name: /Zebras/ }))
    const sub = await within(details).findByRole('button', { name: 'Zebras' })
    expect(sub).toBeInTheDocument()
    const z = s().doc!.entities[zebras.id]!
    const field = z.fields.find((f) => f.key === 'partOf')!
    const link = Object.values(s().doc!.links).find((l) => l.fromId === zebras.id)!
    expect([link.toId, link.fieldId]).toEqual([zoo.id, field.id])
    // ✕ takes it back out (nothing deleted).
    await user.click(within(details).getByRole('button', { name: 'Remove Zebras' }))
    await waitFor(() =>
      expect(
        Object.values(s().doc!.links).some((l) => l.fromId === zebras.id && !l.deletedAt),
      ).toBe(false),
    )
    expect(s().doc!.entities[zebras.id]!.deletedAt).toBeUndefined()
  })
})

describe('Ideas connected to a project’s tasks', () => {
  it('show with the project, on the map details and the project page', async () => {
    const { store, s, space, make } = await setupKind('planning')
    const pack = make('project', 'Pack for the drive')
    const task = s().perform('Task', (ctx, d) =>
      createLinkedEntity(
        d!,
        { typeId: typeByKey(d!, 'task').id, title: 'Load the car', key: 'project', toId: pack.id },
        ctx,
      ),
    )!.entity
    const idea = make('idea', 'Wake up early')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: idea.id, toId: task.id, kind: 'idea for' }, ctx),
    )
    show(store, `/space/${space.id}/type/${typeByKey(s().doc!, 'project').id}?who=${pack.id}`)
    const details = await screen.findByRole('complementary', { name: 'Details' })
    await within(details).findByRole('heading', { name: 'Pack for the drive' })
    expect(within(details).getByText('Wake up early')).toBeInTheDocument()
    expect(within(details).getByText('idea for a task')).toBeInTheDocument()
  })
})
