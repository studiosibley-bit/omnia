import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { ancestors, dueDay, fieldByKey, isDone, projectProgress } from '../../core/fields'
import { dayNumber } from '../../core/realDates'
import type { SpaceKind } from '../../core/model/types'
import { ensureSceneDocument } from '../../core/manuscript'
import { addLink, createEntity, createProject, createSpace } from '../../core/ops'
import { startPlan, updatePlan } from '../../core/plans'
import { fromProse } from '../../core/richText'
import { setContent } from '../../core/writing'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup(kind: SpaceKind) {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Test', kind }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const make = (typeKey: string, title: string) =>
    s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, typeKey).id, title }, ctx),
    )!.entity
  const linkByKey = (fromId: string, toId: string, key: 'partOf' | 'project') => {
    const field = fieldByKey(s().doc!.entities[fromId]!, key)!
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId, toId, kind: field.label, fieldId: field.id }, ctx),
    )
  }
  return { store, space, s, make, linkByKey }
}

function renderAt(store: ReturnType<typeof createWorkspaceStore>, path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider router={router} />
    </WorkspaceProvider>,
  )
  return router
}

describe('page layouts', () => {
  it('Profile: banner, Details and a tidy connections list', async () => {
    const user = userEvent.setup()
    const { store, space, s, make } = await setup('story')
    const maren = make('character', 'Maren Ashvale')
    const ilse = make('character', 'Ilse Ashvale')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: maren.id, toId: ilse.id, kind: 'sister of', directed: false }, ctx),
    )
    renderAt(store, `/space/${space.id}/entry/${maren.id}`)

    // A fresh profile is calm: empty fields wait as chips.
    await user.click(await screen.findByRole('button', { name: 'Appearance' }))
    await user.keyboard('Weathered and tall')
    // Every field is a labelled row under one "Details" heading.
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Appearance' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Occupation' })).toBeInTheDocument()
    const panel = screen.getByRole('heading', { name: 'Connections' }).closest('section')!
    const row = within(panel)
      .getByRole('link', { name: /Ilse Ashvale/ })
      .closest('li')!
    expect(within(row).getByText('sister')).toBeInTheDocument()
    // Side panels come in the agreed order.
    const side = screen.getByRole('complementary', { name: 'About this entry' })
    const headings = within(side)
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
    expect(headings[0]).toBe('Connections')
    expect(headings.at(-1)).toBe('About')
  })

  it('Profile: "In the manuscript" counts mentions and links plain names', async () => {
    const user = userEvent.setup()
    const { store, space, s, make } = await setup('story')
    const wren = make('character', 'Wren Calloway')
    const story = s().perform('New', (ctx, d) =>
      createProject(d!, { title: 'Book', kind: 'novel' }, ctx),
    )!.project
    const plan = s().perform('Plan', (ctx, d) => startPlan(d!, story.id, 'blank', ctx))!.plan
    s().perform('Plan', (ctx, d) =>
      updatePlan(
        d!,
        plan.id,
        {
          outline: {
            nodes: [
              {
                id: 'c1',
                text: 'The Harbour',
                kind: 'chapter',
                children: [{ id: 's1', text: 'Arrival', kind: 'scene', children: [] }],
              },
            ],
          },
        },
        ctx,
      ),
    )
    const sceneDoc = s().perform('Write', (ctx, d) =>
      ensureSceneDocument(d!, story.id, 's1', ctx),
    )!.document
    s().perform('Write', (ctx, d) =>
      setContent(d!, sceneDoc.id, fromProse('Wren Calloway rowed out. Wren waited.'), ctx),
    )
    renderAt(store, `/space/${space.id}/entry/${wren.id}`)
    const panel = (await screen.findByRole('heading', { name: 'In the manuscript' })).closest(
      'section',
    )!
    expect(
      within(panel).getByText('2 mentions in 1 chapter; last seen in The Harbour.'),
    ).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: /Arrival/ })).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Link these' }))
    expect(within(panel).queryByRole('button', { name: 'Link these' })).not.toBeInTheDocument()
    expect(await screen.findByText('Linked 2 mentions of Wren Calloway.')).toBeInTheDocument()
  })

  it('Place: shows where it sits and lets you add a place inside', async () => {
    const user = userEvent.setup()
    const { store, space, s, make, linkByKey } = await setup('story')
    const tidelands = make('location', 'The Tidelands')
    const saltmere = make('location', 'Saltmere')
    linkByKey(saltmere.id, tidelands.id, 'partOf')
    renderAt(store, `/space/${space.id}/entry/${saltmere.id}`)

    const chain = await screen.findByRole('navigation', { name: 'Located in' })
    expect(within(chain).getByRole('link', { name: /The Tidelands/ })).toBeInTheDocument()

    await user.type(
      screen.getByRole('textbox', { name: 'New place within Saltmere' }),
      'The Gullet Light{Enter}',
    )
    const light = Object.values(s().doc!.entities).find((e) => e.title === 'The Gullet Light')!
    expect(ancestors(s().doc!, light.id).map((e) => e.title)).toEqual(['The Tidelands', 'Saltmere'])
  })

  it('Checklist: a task ticks off; a project adds tasks and shows progress', async () => {
    const user = userEvent.setup()
    const { store, space, s, make } = await setup('planning')
    const project = make('project', 'Garden')
    renderAt(store, `/space/${space.id}/entry/${project.id}`)

    const input = await screen.findByRole('textbox', { name: 'New task' })
    await user.type(input, 'Buy seeds{Enter}')
    await user.type(input, 'Dig beds{Enter}')
    expect(projectProgress(s().doc!, project.id).total).toBe(2)

    await user.click(screen.getByRole('checkbox', { name: 'Mark done: Buy seeds' }))
    expect(projectProgress(s().doc!, project.id)).toMatchObject({ done: 1, total: 2 })
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
  })
})

describe('list views', () => {
  it('Checklist view: add and tick tasks without leaving the list', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup('planning')
    const task = typeByKey(s().doc!, 'task')
    renderAt(store, `/space/${space.id}/type/${task.id}`)

    await user.type(
      await screen.findByRole('textbox', { name: /Add a task/ }),
      'Call the plumber{Enter}',
    )
    await user.click(await screen.findByRole('checkbox', { name: 'Mark done: Call the plumber' }))
    const entity = Object.values(s().doc!.entities)[0]!
    expect(isDone(entity)).toBe(true)
    expect(await screen.findByText('All done. Nice work.')).toBeInTheDocument()
  })

  it('Board view: moves a card between columns from its menu', async () => {
    const user = userEvent.setup()
    const { store, space, s, make } = await setup('planning')
    const idea = make('idea', 'Herb spiral')
    renderAt(store, `/space/${space.id}/type/${idea.typeId}`)

    expect(await screen.findByRole('region', { name: 'No stage' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Move Herb spiral/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Exploring' }))
    expect(fieldByKey(s().doc!.entities[idea.id]!, 'stage')!.value).toBe('Exploring')
    const column = screen.getByRole('region', { name: 'Exploring' })
    expect(within(column).getByRole('link', { name: 'Herb spiral' })).toBeInTheDocument()
  })

  it('Tree view nests places under the place they are part of', async () => {
    const { store, space, make, linkByKey } = await setup('story')
    const tidelands = make('location', 'The Tidelands')
    const saltmere = make('location', 'Saltmere')
    linkByKey(saltmere.id, tidelands.id, 'partOf')
    renderAt(store, `/space/${space.id}/type/${tidelands.typeId}`)

    const tree = await screen.findByRole('tree')
    const top = within(tree).getAllByRole('treeitem')[0]!
    expect(within(top).getByRole('link', { name: 'The Tidelands' })).toBeInTheDocument()
    expect(within(top).getByRole('group')).toHaveTextContent('Saltmere')
  })

  it('Checklist view: “Call Mum tomorrow” sets the due date; late tasks go under Overdue', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup('planning')
    const task = typeByKey(s().doc!, 'task')
    renderAt(store, `/space/${space.id}/type/${task.id}`)
    const input = await screen.findByRole('textbox', { name: /Add a task/ })
    await user.type(input, 'Call Mum tomorrow{Enter}')
    await user.type(input, 'Pay the bill yesterday{Enter}')

    const call = Object.values(s().doc!.entities).find((e) => e.title === 'Call Mum')!
    expect(dueDay(call)).toBe(dayNumber(new Date()) + 1)
    const overdue = screen.getByRole('region', { name: 'Overdue' })
    expect(within(overdue).getByRole('link', { name: 'Pay the bill' })).toBeInTheDocument()
    const week = screen.getByRole('region', { name: 'This week' })
    expect(within(week).getByText('Tomorrow')).toBeInTheDocument()
  })
})
