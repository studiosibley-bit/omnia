import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { fieldByKey } from '../../core/fields'
import { connectionsOf, mentionedIn } from '../../core/graph'
import type { Outline } from '../../core/model/types'
import { mentionedIds } from '../../core/mentions'
import { createEntity, createSpace, updateEntity } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup(kind: 'story' | 'planning' = 'story') {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Tidelands', kind }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const make = (key: string, title: string) =>
    s().perform('New', (ctx, d) => createEntity(d!, { typeId: typeByKey(d!, key).id, title }, ctx))!
      .entity
  const open = (id: string) => {
    const router = createMemoryRouter(routes, {
      initialEntries: [`/space/${space.id}/entry/${id}`],
    })
    render(
      <WorkspaceProvider store={store}>
        <RouterProvider router={router} />
      </WorkspaceProvider>,
    )
    return router
  }
  return { s, make, open, user: userEvent.setup() }
}

const firstBullet = (s: ReturnType<typeof createWorkspaceStore>['getState'], id: string) =>
  (fieldByKey(s().doc!.entities[id]!, 'body')!.value as Outline).nodes[0]!.text

describe('@-mentions', () => {
  it('typing @ in a note suggests entries; choosing one links them', async () => {
    const { s, make, open, user } = await setup()
    const maren = make('character', 'Maren Ashvale')
    const note = make('note', 'Plot ideas')
    open(note.id)

    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Ask @mar')
    const list = await screen.findByRole('listbox', { name: 'Mention an entry' })
    expect(within(list).getByRole('option', { name: /Maren Ashvale/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await user.keyboard('{Enter}about the bell')

    const stored = firstBullet(s, note.id)
    expect(mentionedIds(stored)).toEqual([maren.id])
    // The box shows the plain name; the link lives underneath.
    const box = screen.getAllByRole('textbox', { name: /^Bullet/ })[0] as HTMLTextAreaElement
    expect(box.value).toBe('Ask @Maren Ashvale about the bell')

    // And Maren's page now knows she's mentioned there.
    expect(mentionedIn(s().doc!, maren.id).map((e) => e.title)).toEqual(['Plot ideas'])
  })

  it('a mention shows the current name after a rename', async () => {
    const { s, make, open, user } = await setup()
    const maren = make('character', 'Maren')
    const note = make('note', 'Ideas')
    open(note.id)
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('See @mar{Enter}')
    s().perform('Rename', (ctx, d) => updateEntity(d!, maren.id, { title: 'Maren Ashvale' }, ctx))
    await waitFor(() =>
      expect(
        (screen.getAllByRole('textbox', { name: /^Bullet/ })[0] as HTMLTextAreaElement).value,
      ).toBe('See @Maren Ashvale '),
    )
  })

  it('can create a new entry right from the @ popup', async () => {
    const { s, make, open, user } = await setup()
    const note = make('note', 'Ideas')
    open(note.id)
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Introduce @Captain Vell')
    await user.click(
      (await screen.findAllByRole('option', { name: /Create “Captain Vell” as/ }))[0]!,
    )
    const vell = Object.values(s().doc!.entities).find((e) => e.title === 'Captain Vell')!
    expect(mentionedIds(firstBullet(s, note.id))).toEqual([vell.id])
  })

  it('offers every kind of entry to create — in planning: a person, task, project, note or idea', async () => {
    const { s, make, open, user } = await setup('planning')
    const note = make('note', 'Monday')
    open(note.id)
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Call @Ana')
    const offers = (await screen.findAllByRole('option', { name: /Create “Ana” as/ })).map(
      (o) => o.textContent,
    )
    for (const type of ['Person', 'Task', 'Project', 'Note', 'Idea']) {
      expect(offers.some((o) => o?.includes(`as ${type}`))).toBe(true)
    }
    // A new name defaults to a person (the highlighted choice), whatever is used most.
    expect(offers[0]).toContain('as Person')
    await user.click(screen.getByRole('option', { name: /Create “Ana” as Person/ }))
    const ana = Object.values(s().doc!.entities).find((e) => e.title === 'Ana')!
    expect(s().doc!.entityTypes[ana.typeId]!.presetKey).toBe('person')
    expect(mentionedIds(firstBullet(s, note.id))).toEqual([ana.id])
    // Just the name for now — and a way to add details whenever.
    expect(await screen.findByText('Added “Ana” to People')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument()
  })

  it('shows “Mentioned in” on the mentioned entry', async () => {
    const { s, make, open } = await setup()
    const maren = make('location', 'The Gullet Light')
    const event = make('event', 'The storm')
    s().perform('Summary', (ctx, d) =>
      updateEntity(d!, event.id, { summary: `Waves hit @[The Gullet Light](${maren.id})` }, ctx),
    )
    open(maren.id)
    const panel = (await screen.findByRole('heading', { name: 'Mentioned in' })).closest('section')!
    expect(within(panel).getByRole('link', { name: /The storm/ })).toBeInTheDocument()
  })
})

describe('one-step relationships', () => {
  it('adds “sibling” both ways from the Connections panel', async () => {
    const { s, make, open, user } = await setup()
    const maren = make('character', 'Maren')
    const ilse = make('character', 'Ilse')
    open(maren.id)

    const panel = (await screen.findByRole('heading', { name: 'Connections' })).closest('section')!
    await user.click(within(panel).getByRole('button', { name: /Add/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a relationship' })
    await user.keyboard('ils')
    await user.click(within(dialog).getByRole('option', { name: /Ilse/ }))
    await user.click(within(dialog).getByRole('button', { name: 'sibling' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add relationship' }))

    const fromIlse = connectionsOf(s().doc!, ilse.id)
    expect(fromIlse).toMatchObject([
      { other: { title: 'Maren' }, link: { kind: 'sibling', directed: false } },
    ])
  })
})

describe('@-mention list and the keyboard', () => {
  it('↓ moves to the next suggestion and Enter picks that one', async () => {
    const { s, make, open, user } = await setup()
    make('character', 'Test Rival')
    const hero = make('character', 'Test Hero')
    const note = make('note', 'Plan')
    open(note.id)
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('With @Test')
    const list = await screen.findByRole('listbox', { name: 'Mention an entry' })
    const first = within(list).getAllByRole('option')[0]!
    const second = within(list).getAllByRole('option')[1]!
    expect(first).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(second).toHaveAttribute('aria-selected', 'true')
    const pick = second.textContent!.includes('Test Hero') ? hero.id : null
    await user.keyboard('{Enter}')
    await waitFor(() => {
      const ids = mentionedIds(firstBullet(s, note.id))
      expect(ids).toHaveLength(1)
      if (pick) expect(ids[0]).toBe(pick)
    })
  })
})

describe('creating someone with @ and carrying on', () => {
  it('the list closes after the new name and stays closed as you keep typing', async () => {
    const { s, make, open, user } = await setup('planning')
    const note = make('note', 'Plan')
    open(note.id)
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('my friend @Charlie')
    const list = await screen.findByRole('listbox', { name: 'Mention an entry' })
    // A person comes first in a planning space.
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent(/Create “Charlie” as Person/)
    await user.keyboard('{Enter}is helping')
    expect(screen.queryByRole('listbox', { name: 'Mention an entry' })).not.toBeInTheDocument()
    const charlie = Object.values(s().doc!.entities).find((e) => e.title === 'Charlie')!
    expect(s().doc!.entityTypes[charlie.typeId]!.presetKey).toBe('person')
    await waitFor(() => expect(mentionedIds(firstBullet(s, note.id))).toEqual([charlie.id]))
  })
})
