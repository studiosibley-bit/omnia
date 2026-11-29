import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { fieldByKey } from '../../core/fields'
import type { Outline, SpaceKind } from '../../core/model/types'
import { toText } from '../../core/outline'
import { createEntity, createSpace } from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

/* The outliner, driven by the keyboard exactly as a person would use it. */

async function openNote(kind: SpaceKind = 'planning', typeKey = 'note') {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'Home', kind }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const { entity } = s().perform('New', (ctx, d) =>
    createEntity(d!, { typeId: typeByKey(d!, typeKey).id, title: 'Weekend' }, ctx),
  )!
  const router = createMemoryRouter(routes, {
    initialEntries: [`/space/${space.id}/entry/${entity.id}`],
  })
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider router={router} />
    </WorkspaceProvider>,
  )
  const text = () => {
    const body = fieldByKey(s().doc!.entities[entity.id]!, 'body')
    return body ? toText(body.value as Outline) : ''
  }
  return { s, entity, router, text, user: userEvent.setup() }
}

const bullets = () => screen.getAllByRole('textbox', { name: /^Bullet, level/ })

describe('outliner', () => {
  it('lets you type straight onto bullets: Enter, Tab, Shift-Tab', async () => {
    const { user, text } = await openNote()
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard(
      'Groceries{Enter}Eggs{Enter}{Tab}Free range{Enter}{Shift>}{Tab}{/Shift}Bread',
    )
    expect(text()).toBe('Groceries\nEggs\n  Free range\nBread')
    expect(bullets().at(-1)).toHaveFocus()
  })

  it('Enter from the title jumps into the bullets', async () => {
    const { user, text } = await openNote()
    const title = await screen.findByRole('textbox', { name: 'Note name' })
    await user.click(title)
    await user.keyboard('{Enter}First thought')
    expect(text()).toBe('First thought')
  })

  it('Backspace deletes an empty bullet, then joins with the one above', async () => {
    const { user, text } = await openNote()
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Hello{Enter}{Enter}')
    expect(text()).toBe('Hello\n\n')
    await user.keyboard('{Backspace}')
    expect(text()).toBe('Hello\n')
    await user.keyboard('world{Home}{Backspace}')
    expect(text()).toBe('Helloworld')
  })

  it('pasting several lines makes several bullets', async () => {
    const { user, text } = await openNote()
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Packing{Enter}')
    await user.paste('Boots\n  Socks\nTent')
    expect(text()).toBe('Packing\nBoots\n  Socks\nTent')
  })

  it('⌘Z undoes structure, not just letters', async () => {
    const { user, text } = await openNote()
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('a{Enter}b{Tab}')
    expect(text()).toBe('a\n  b')
    await user.keyboard('{Meta>}z{/Meta}')
    await waitFor(() => expect(text()).toBe('a\nb'))
  })

  it('collapses, completes and zooms', async () => {
    const { user, text } = await openNote()
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard('Trip{Enter}{Tab}Book train{Enter}Pack')
    expect(text()).toBe('Trip\n  Book train\n  Pack')

    // ⌘Enter marks a bullet done.
    await user.keyboard('{Meta>}{Enter}{/Meta}')
    expect(bullets().at(-1)!.closest('li')).toHaveAttribute('data-done')

    // Collapse "Trip" from its toggle; its children disappear.
    await user.click(screen.getByRole('button', { name: 'Collapse Trip' }))
    expect(bullets()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Expand Trip' }))

    // Click the dot to zoom in: only Trip's children show, with a way back out.
    await user.click(screen.getByRole('button', { name: 'Zoom into Trip' }))
    const trail = screen.getByRole('navigation', { name: 'Zoomed into' })
    expect(bullets().map((b) => (b as HTMLTextAreaElement).value)).toEqual(['Book train', 'Pack'])
    await user.click(within(trail).getByRole('button', { name: 'Weekend' }))
    expect(bullets()).toHaveLength(3)
  })

  it('numbers rules 1, 1.1, 2', async () => {
    const { user } = await openNote('story', 'rule')
    await user.click(await screen.findByPlaceholderText('Start typing…'))
    await user.keyboard(
      'Magic costs memory{Enter}{Tab}Small spells, small losses{Enter}{Shift>}{Tab}{/Shift}Never on the dead',
    )
    const numbers = bullets().map((b) => b.closest('li')!.firstElementChild!.textContent)
    expect(numbers).toEqual(['1', '1.1', '2'])
  })

  it('an Idea can be turned into a project, staying linked', async () => {
    const { user, s, router, entity } = await openNote('planning', 'idea')
    await user.click(await screen.findByPlaceholderText(/What’s the idea/))
    await user.keyboard('Raised beds{Enter}Cedar boards')
    await user.click(screen.getByRole('button', { name: /Turn into a project/ }))

    const project = Object.values(s().doc!.entities).find(
      (e) => e.id !== entity.id && e.title === 'Weekend',
    )!
    expect(router.state.location.pathname).toContain(project.id)
    expect(project.fields.find((f) => f.label === 'Goal')!.value).toBe(
      '• Raised beds\n• Cedar boards',
    )
  })
})
