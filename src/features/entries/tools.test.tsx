import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { routes } from '../../app/App'
import { fieldByKey } from '../../core/fields'
import { connectionsOf } from '../../core/graph'
import type { Outline, SpaceKind } from '../../core/model/types'
import {
  addLink,
  createEntity,
  createProject,
  createSpace,
  createTypeLike,
  setFieldValue,
  trashEntityType,
  updateEntity,
} from '../../core/ops'
import { typeByKey } from '../../core/testing'
import { WorkspaceProvider } from '../../state/react'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

async function setup(kind: SpaceKind) {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const { space } = store
    .getState()
    .perform('New space', (ctx) => createSpace({ title: 'T', kind }, ctx))!
  await store.getState().openSpace(space.id)
  const s = () => store.getState()
  const make = (key: string, title: string) =>
    s().perform('New', (ctx, d) => createEntity(d!, { typeId: typeByKey(d!, key).id, title }, ctx))!
      .entity
  const openAt = (path: string) =>
    render(
      <WorkspaceProvider store={store}>
        <RouterProvider
          router={createMemoryRouter(routes, {
            initialEntries: [`/space/${space.id}${path}`],
          })}
        />
      </WorkspaceProvider>,
    )
  const open = (id: string) => openAt(`/entry/${id}`)
  return { s, make, open, openAt, user: userEvent.setup() }
}

describe('Person: conversation log and follow-ups', () => {
  it('logs conversations newest first and ticks off follow-ups', async () => {
    const { s, make, open, user } = await setup('planning')
    const ana = make('person', 'Ana')
    open(ana.id)

    const log = await screen.findByRole('textbox', { name: /What did you talk about/ })
    await user.type(log, 'Talked about her garden{Enter}')
    await user.type(log, 'She starts the new job Monday{Enter}')
    const nodes = (fieldByKey(s().doc!.entities[ana.id]!, 'log')!.value as Outline).nodes
    expect(nodes.map((n) => n.text)).toEqual([
      'She starts the new job Monday',
      'Talked about her garden',
    ])
    expect(nodes[0]!.at).toBeTypeOf('number')

    await user.type(
      screen.getByRole('textbox', { name: /Something to ask/ }),
      'How did the first week go?{Enter}',
    )
    const followUps = screen.getByRole('region', { name: 'Ask next time' })
    await user.click(within(followUps).getByRole('checkbox', { name: 'Mark done' }))
    expect(
      (fieldByKey(s().doc!.entities[ana.id]!, 'followUps')!.value as Outline).nodes[0]!.done,
    ).toBe(true)
  })
})

describe('Person: the people in their life', () => {
  it('connects people as family, friends or work — each side reads it right', async () => {
    const { make, open, user } = await setup('planning')
    const ana = make('person', 'Ana')
    make('person', 'Ben')
    open(ana.id)
    const panel = (await screen.findByRole('heading', { name: 'People in their life' })).closest(
      'section',
    )!
    await user.click(within(panel).getByRole('button', { name: /Add/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a relationship' })
    await user.click(within(dialog).getByRole('option', { name: /Ben/ }))
    // People words, not story words — said the natural way round.
    expect(within(dialog).getByRole('button', { name: 'coworker' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'enemy' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'doctor' }))
    expect(within(dialog).getByText(/is/).textContent).toMatch(/Ben\s*is Ana’s doctor/)
    await user.click(within(dialog).getByRole('button', { name: 'Add relationship' }))

    // On Ana's page Ben is her doctor (under Work)…
    expect(await within(panel).findByRole('heading', { name: 'Work' })).toBeInTheDocument()
    const row = within(panel).getByRole('link', { name: /Ben/ }).closest('li')!
    expect(within(row).getByText('doctor')).toBeInTheDocument()
  })

  it('reads right from the other person’s page too', async () => {
    const { make, open, s } = await setup('planning')
    const ana = make('person', 'Ana')
    const ben = make('person', 'Ben')
    s().perform('Link', (ctx, d) =>
      addLink(d!, { fromId: ben.id, toId: ana.id, kind: 'parent of' }, ctx),
    )
    open(ben.id)
    const panel = (await screen.findByRole('heading', { name: 'People in their life' })).closest(
      'section',
    )!
    const row = within(panel).getByRole('link', { name: /Ana/ }).closest('li')!
    expect(within(row).getByText('child')).toBeInTheDocument()
  })
})

describe('Group roster', () => {
  it('adds members with a role; membership shows from both sides', async () => {
    const { s, make, open, user } = await setup('story')
    const guild = make('organization', 'Lamplighters')
    const maren = make('character', 'Maren')
    open(guild.id)

    const roster = await screen.findByRole('region', { name: 'Members' })
    await user.click(within(roster).getByRole('button', { name: /Add member/ }))
    await user.keyboard('mar')
    await user.click(await screen.findByRole('option', { name: /Maren/ }))
    await user.type(await within(roster).findByRole('textbox', { name: "Maren's role" }), 'Keeper')

    const fromMaren = connectionsOf(s().doc!, maren.id)
    expect(fromMaren).toMatchObject([
      { other: { title: 'Lamplighters' }, link: { kind: 'member of', notes: 'Keeper' } },
    ])
  })
})

describe('Character: in events', () => {
  it('lists the events a character is linked to, in date order', async () => {
    const { s, make, open } = await setup('story')
    const maren = make('character', 'Maren')
    const later = make('event', 'The storm')
    const earlier = make('event', 'The bell goes quiet')
    const setWhen = (id: string, label: string, sort: number) =>
      s().perform('When', (ctx, d) => {
        const f = fieldByKey(d!.entities[id]!, 'date')!
        return setFieldValue(d!, id, f.id, { label, sort }, ctx)
      })
    setWhen(later.id, '414 AE', 414)
    setWhen(earlier.id, '412 AE', 412)
    for (const ev of [later, earlier]) {
      s().perform('Link', (ctx, d) =>
        addLink(d!, { fromId: ev.id, toId: maren.id, kind: 'involves' }, ctx),
      )
    }
    open(maren.id)
    const panel = (await screen.findByRole('heading', { name: 'In events' })).closest('section')!
    const links = within(panel)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(links).toEqual(['The bell goes quiet', 'The storm'])
  })
})

describe('Source: quotes', () => {
  it('keeps quotes with where they came from', async () => {
    const { s, make, open, user } = await setup('research')
    const book = make('source', 'Lighthouses of the North')
    open(book.id)
    await user.type(
      await screen.findByRole('textbox', { name: /Paste or type a quote/ }),
      'The light must never go out.{Enter}',
    )
    await user.type(screen.getByRole('textbox', { name: 'Where in the source' }), 'p. 42')
    const q = (fieldByKey(s().doc!.entities[book.id]!, 'quotes')!.value as Outline).nodes[0]!
    expect(q).toMatchObject({ text: 'The light must never go out.', cite: 'p. 42' })
    expect(screen.getByRole('heading', { name: 'Used in' })).toBeInTheDocument()
  })
})

describe('Topic: hub', () => {
  it('gathers what links to it, mentions it, is tagged with it, and its sub-topics', async () => {
    const { s, make, open } = await setup('research')
    const topic = make('topic', 'Lighthouses')
    const sub = make('topic', 'Fresnel lenses')
    const src = make('source', 'Keepers’ diaries')
    const note = make('note', 'Field trip')
    const tagged = make('note', 'Photos')
    s().perform('x', (ctx, d) => {
      const f = fieldByKey(d!.entities[sub.id]!, 'partOf')!
      return addLink(d!, { fromId: sub.id, toId: topic.id, kind: 'Part of', fieldId: f.id }, ctx)
        .patches
    })
    s().perform('x', (ctx, d) =>
      addLink(d!, { fromId: src.id, toId: topic.id, kind: 'about' }, ctx),
    )
    s().perform('x', (ctx, d) =>
      updateEntity(d!, note.id, { summary: `Visit @[L](${topic.id})` }, ctx),
    )
    s().perform('x', (ctx, d) => updateEntity(d!, tagged.id, { tags: ['lighthouses'] }, ctx))
    open(topic.id)

    const hub = await screen.findByRole('region', { name: 'Everything on this topic' })
    const titles = within(hub)
      .getAllByRole('link')
      .map((a) => a.textContent)
      .sort()
    expect(titles).toEqual(['Field trip', 'Keepers’ diaries', 'Photos'])
    const subs = screen.getByRole('heading', { name: 'Sub-topics' }).closest('section')!
    expect(within(subs).getByRole('link', { name: /Fresnel lenses/ })).toBeInTheDocument()
  })
})

describe('Stories inside a space', () => {
  it('two stories share the world’s characters; story-only entries stay in their story', async () => {
    const { s, make, open, user } = await setup('story')
    const maren = make('character', 'Maren')
    const storm = make('event', 'The storm')
    const book1 = s().perform('Story', (ctx, d) =>
      createProject(d!, { title: 'Book One', kind: 'novel' }, ctx),
    )!.project
    s().perform('Story', (ctx, d) => createProject(d!, { title: 'Book Two', kind: 'novel' }, ctx))
    open(storm.id)

    // Move "The storm" into Book One from its page.
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Belongs to' }),
      'Book One',
    )
    expect(s().doc!.entities[storm.id]!.containerId).toBe(book1.id)
    // Maren stays in the shared world, available to both books.
    expect(s().doc!.entities[maren.id]!.containerId).toBe(s().doc!.space.id)
  })
})

describe('Entry type editor', () => {
  it('creates a type that works like a Note, and won’t remove a type still in use', async () => {
    const { s } = await setup('planning')
    const r = s().perform('New type', (ctx, d) =>
      createTypeLike(
        d!,
        { name: 'Recipe', pluralName: 'Recipes', color: 'orange', like: 'note' },
        ctx,
      ),
    )!
    expect(r.type).toMatchObject({ layout: 'outline', listView: 'documents' })
    expect(r.type.fieldDefs.some((f) => f.key === 'body' && f.kind === 'outline')).toBe(true)

    const taskType = typeByKey(s().doc!, 'task')
    s().perform('New', (ctx, d) => createEntity(d!, { typeId: taskType.id, title: 'x' }, ctx))
    expect(s().perform('Remove', (ctx, d) => trashEntityType(d!, taskType.id, ctx))).toBeNull()
    expect(s().lastError).toMatch(/still has entries/)
    expect(s().perform('Remove', (ctx, d) => trashEntityType(d!, r.type.id, ctx))).not.toBeNull()
  })
})

describe('Lists show mentions as readable text', () => {
  it('never shows the stored @[Name](id) code in a list', async () => {
    const { s, make, openAt } = await setup('story')
    const vell = make('character', 'Captain Vell')
    const storm = make('event', 'The long storm')
    s().perform('Edit', (ctx, d) =>
      updateEntity(
        d!,
        storm.id,
        { summary: `Three days of wind. @[Captain Vell](${vell.id}) sails.` },
        ctx,
      ),
    )
    openAt(`/type/${storm.typeId}`)
    expect(await screen.findByText('Three days of wind. @Captain Vell sails.')).toBeTruthy()
    expect(screen.queryByText(new RegExp(vell.id))).toBeNull()
  })
})
