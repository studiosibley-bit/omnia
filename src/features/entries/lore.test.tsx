import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { fieldByKey } from '../../core/fields'
import { addField, createEntity, createSpace, setFieldByKey } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function openLore(
  prepare?: (s: ReturnType<typeof createWorkspaceStore>['getState'], id: string) => void,
) {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Tidelands', kind: 'story' }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const { entity } = s().perform('New', (ctx, d) =>
    createEntity(d!, { typeId: typeByKey(d!, 'lore').id, title: 'The Tidefolk' }, ctx),
  )!
  prepare?.(s, entity.id)
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/space/${space.id}/entry/${entity.id}`],
        })}
      />
    </WorkspaceProvider>,
  )
  return { s, entity, user: userEvent.setup() }
}

describe('Lore: guided questions', () => {
  it('asks what kind of lore it is, then offers that kind’s questions', async () => {
    const { s, entity, user } = await openLore()
    await user.click(await screen.findByRole('button', { name: 'Culture' }))
    expect(fieldByKey(s().doc!.entities[entity.id]!, 'loreKind')!.value).toBe('Culture')

    const questions = screen
      .getByRole('heading', { name: 'Start with a question' })
      .closest('section')!
    await user.click(within(questions).getByRole('button', { name: /What do they eat/ }))
    // The answer box opens, focused, under the question.
    const answer = screen.getByRole('textbox', { name: /What do they eat/ })
    expect(answer).toHaveFocus()
    await user.keyboard('Salted fish; never anything from the deep')
    const food = s().doc!.entities[entity.id]!.fields.find((f) => f.label === 'Food')!
    expect(food.value).toBe('Salted fish; never anything from the deep')

    // Answered questions leave the list; nothing unanswered is stored.
    expect(screen.queryByRole('button', { name: /What do they eat/ })).not.toBeInTheDocument()
    expect(s().doc!.entities[entity.id]!.fields).toHaveLength(2) // Kind + Food
  })

  it('lets you ask your own question', async () => {
    const { s, entity, user } = await openLore()
    await user.click(await screen.findByRole('button', { name: 'Species' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Ask your own question' }),
      'Do they dream?{Enter}',
    )
    expect(screen.getByRole('textbox', { name: 'Do they dream?' })).toHaveFocus()
    expect(s().doc!.entities[entity.id]!.fields.some((f) => f.label === 'Do they dream?')).toBe(
      true,
    )
  })

  it('magic gets numbered rules: 1, 1.1, 2', async () => {
    const { user } = await openLore()
    await user.click(await screen.findByRole('button', { name: 'Magic or technology' }))
    await user.click(screen.getByPlaceholderText(/Magic always takes something/))
    await user.keyboard(
      'Magic costs memory{Enter}{Tab}Small spells, small losses{Enter}{Shift>}{Tab}{/Shift}Never on the dead',
    )
    const bullets = screen.getAllByRole('textbox', { name: /^Bullet, level/ })
    expect(bullets.map((b) => b.closest('li')!.firstElementChild!.textContent)).toEqual([
      '1',
      '1.1',
      '2',
    ])
  })

  it('keeps empty answers out of sight until you open them', async () => {
    const { user } = await openLore((s, id) => {
      s().perform('Kind', (ctx, d) =>
        setFieldByKey(
          d!,
          id,
          { key: 'loreKind', label: 'Kind', kind: 'select' },
          'Magic or technology',
          ctx,
        ),
      )
      // An empty field carried over from an older version.
      s().perform('Old field', (ctx, d) =>
        addField(d!, id, { label: 'Costs & limits', kind: 'longText' }, ctx),
      )
    })
    expect(
      await screen.findByRole('heading', { name: 'Start with a question' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Costs & limits' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Costs & limits' }))
    expect(screen.getByRole('textbox', { name: 'Costs & limits' })).toHaveFocus()
  })
})
