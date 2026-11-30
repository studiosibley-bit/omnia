import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { addLink, createEntity, createSpace } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'
import { safeUrl } from './FieldEditor'

/* End-to-end-ish tests: the real screens, routes and store, with in-memory storage. */

async function setup(kind: 'story' | 'planning' = 'story') {
  const adapter = createMemoryAdapter()
  const store = createWorkspaceStore({ adapter, saveDelay: 10_000 })
  await store.getState().init()
  const s = store.getState()
  const { space } = s.perform('New space', (ctx) => createSpace({ title: 'Tidelands', kind }, ctx))!
  await s.openSpace(space.id)
  return { store, adapter, space, s: () => store.getState() }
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

describe('entries', () => {
  it('creates a character from its list and edits its name and fields', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup()
    const character = typeByKey(s().doc!, 'character')
    renderAt(store, `/space/${space.id}/type/${character.id}?view=cards`)

    expect(await screen.findByRole('heading', { name: 'No characters yet' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /new character/i })[0]!)

    // The new entry opens with its title selected; typing replaces it.
    const title = await screen.findByRole('textbox', { name: 'Character name' })
    await waitFor(() => expect(title).toHaveFocus())
    await user.keyboard('Maren Ashvale')
    await user.tab()

    const entity = Object.values(s().doc!.entities)[0]!
    expect(entity.title).toBe('Maren Ashvale')

    // Fill in a preset field.
    // Empty fields wait as "+ Occupation" chips; clicking one opens it, focused.
    await user.click(screen.getByRole('button', { name: 'Occupation' }))
    expect(screen.getByRole('textbox', { name: 'Occupation' })).toHaveFocus()
    await user.keyboard('Lighthouse keeper')
    expect(s().doc!.entities[entity.id]!.fields.find((f) => f.label === 'Occupation')!.value).toBe(
      'Lighthouse keeper',
    )

    // Choose from a select field.
    await user.click(screen.getByRole('button', { name: 'Role' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Protagonist')
    expect(s().doc!.entities[entity.id]!.fields.find((f) => f.label === 'Role')!.value).toBe(
      'Protagonist',
    )

    // One undo step for the whole typed occupation, not one per letter.
    const before = s().history.past.length
    expect(before).toBeLessThanOrEqual(5)
  })

  it('adds a ready-made field in one click, or one you name yourself', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup()
    const { entity } = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, 'location').id, title: 'Saltmere' }, ctx),
    )!
    renderAt(store, `/space/${space.id}/entry/${entity.id}`)

    // Ready-made: suited to places, one click.
    await user.click(await screen.findByRole('button', { name: /add field/i }))
    let dialog = await screen.findByRole('dialog', { name: 'Add a field' })
    expect(within(dialog).getByText('Useful for Locations')).toBeInTheDocument()
    expect(within(dialog).queryByText('Checkbox')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: /Climate/ }))
    expect(s().doc!.entities[entity.id]!.fields.at(-1)).toMatchObject({
      label: 'Climate',
      kind: 'text',
    })

    // Something else: a name and what it holds.
    await user.click(await screen.findByRole('button', { name: /add field/i }))
    dialog = await screen.findByRole('dialog', { name: 'Add a field' })
    // Already has one? It's still offered, just as it was.
    expect(within(dialog).getByRole('button', { name: /^Climate/ })).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Founding legend')
    await user.click(within(dialog).getByRole('radio', { name: 'Paragraph' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add field' }))
    expect(s().doc!.entities[entity.id]!.fields.at(-1)).toMatchObject({
      label: 'Founding legend',
      kind: 'longText',
    })
  })

  it('lets a person have two phone numbers (or two of any field)', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup('planning')
    const { entity } = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, 'person').id, title: 'Ana' }, ctx),
    )!
    renderAt(store, `/space/${space.id}/entry/${entity.id}`)
    const phones = () => s().doc!.entities[entity.id]!.fields.filter((f) => f.label === 'Phone')

    // From "Add a field", twice.
    await user.click(await screen.findByRole('button', { name: /add field/i }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /^Phone/ }),
    )
    await user.click(await screen.findByRole('button', { name: /add field/i }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /^Phone/ }),
    )
    expect(phones()).toHaveLength(2)

    // The new one sits right after the first.
    const labels = s().doc!.entities[entity.id]!.fields.map((f) => f.label)
    expect(labels.indexOf('Phone') + 1).toBe(labels.lastIndexOf('Phone'))
  })

  it('shows connections from both sides without any bookkeeping', async () => {
    const { store, space, s } = await setup()
    const d = () => s().doc!
    const maren = s().perform('New', (ctx) =>
      createEntity(d(), { typeId: typeByKey(d(), 'character').id, title: 'Maren' }, ctx),
    )!.entity
    const light = s().perform('New', (ctx) =>
      createEntity(d(), { typeId: typeByKey(d(), 'location').id, title: 'The Gullet Light' }, ctx),
    )!.entity
    s().perform('Link', (ctx) =>
      addLink(d(), { fromId: maren.id, toId: light.id, kind: 'lives at' }, ctx),
    )

    renderAt(store, `/space/${space.id}/entry/${light.id}`)
    const card = (await screen.findByRole('heading', { name: 'Who & what is here' })).closest(
      'section',
    )!
    // Maren shows here, with how she's connected (she lives at the Gullet Light).
    const row = within(card).getByRole('link', { name: /Maren/ }).closest('li')!
    expect(within(row).getByText('lives at')).toBeInTheDocument()
  })

  it('moves an entry to the trash and back with undo', async () => {
    const user = userEvent.setup()
    const { store, space, s } = await setup()
    const { entity } = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId: typeByKey(d!, 'note').id, title: 'Tide tables' }, ctx),
    )!
    const router = renderAt(store, `/space/${space.id}/entry/${entity.id}`)

    await user.click(await screen.findByRole('button', { name: 'Entry options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Move to trash' }))
    expect(s().doc!.entities[entity.id]!.deletedAt).toBeDefined()
    expect(router.state.location.pathname).toBe(`/space/${space.id}/type/${entity.typeId}`)

    const toastEl = (await screen.findByText(/Moved “Tide tables” to the trash/)).parentElement!
    await user.click(within(toastEl).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(s().doc!.entities[entity.id]!.deletedAt).toBeUndefined())
  })
})

describe('safeUrl', () => {
  it('only allows web and mail links', () => {
    expect(safeUrl('example.com')).toBe('https://example.com/')
    expect(safeUrl('ana@example.com')).toBe('mailto:ana@example.com')
    expect(safeUrl('mailto:me@example.com')).toBe('mailto:me@example.com')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('file:///etc/passwd')).toBeNull()
    expect(safeUrl('')).toBeNull()
  })
})
