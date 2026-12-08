import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/App'
import { createEntity, createProject, createSpace } from '../../core/ops'
import { currentPlan, newArc, plansOf, scenesInOrder, updatePlan } from '../../core/plans'
import { ensureSceneDocument } from '../../core/manuscript'
import { fromProse, toPlainText } from '../../core/richText'
import { setContent } from '../../core/writing'
import { logWords } from '../../core/writingStats'
import { WorkspaceProvider } from '../../state/react'
import { saveFile } from '../../ui/download'
import { createWorkspaceStore } from '../../state/workspace'
import { createMemoryAdapter } from '../../storage/memory'

vi.mock('../../ui/download', () => ({ saveFile: vi.fn(async () => true) }))

async function setup() {
  const store = createWorkspaceStore({ adapter: createMemoryAdapter(), saveDelay: 10_000 })
  await store.getState().init()
  const s = () => store.getState()
  const { space } = s().perform('New space', (ctx) =>
    createSpace({ title: 'World', kind: 'story' }, ctx),
  )!
  await s().openSpace(space.id)
  const { project } = s().perform('New story', (ctx, d) =>
    createProject(d!, { title: 'Book one', kind: 'novel' }, ctx),
  )!
  render(
    <WorkspaceProvider store={store}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/space/${space.id}/story/${project.id}`],
        })}
      />
    </WorkspaceProvider>,
  )
  const plan = () => currentPlan(s().doc!, project.id)
  return { s, project, plan, user: userEvent.setup() }
}

/** Open one of the story's tabs, and a view inside it (D113). */
async function view(user: ReturnType<typeof userEvent.setup>, tab: string, sub?: string) {
  await user.click(await screen.findByRole('tab', { name: tab }))
  if (sub) await user.click(screen.getByRole('radio', { name: sub }))
}

describe('Story planner', () => {
  it('Plan → All in one shows every tool, and its quick actions work on the same plan', async () => {
    const { plan, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    for (const name of [
      'Story Outline',
      'Story Map',
      'Scene Details',
      'Timeline',
      'Character Arcs',
      'Subplots',
      'Storyboards',
      'Quick Actions',
    ]) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await waitFor(() => expect(scenesInOrder(plan()!.outline)).toHaveLength(1))
    const details = screen.getByRole('region', { name: 'Scene Details' })
    await user.type(within(details).getByRole('textbox', { name: 'Scene title' }), 'Arrival')
    await waitFor(() => expect(scenesInOrder(plan()!.outline)[0]!.scene.text).toBe('Arrival'))
    // The same scene is on the outline panel and the timeline.
    const outline = screen.getByRole('region', { name: 'Story Outline' })
    expect(within(outline).getByRole('button', { name: '1. Arrival' })).toBeInTheDocument()
    const timeline = screen.getByRole('region', { name: 'Timeline' })
    expect(within(timeline).getByRole('button', { name: 'Scene 1: Arrival' })).toBeInTheDocument()

    // The status circle moves the scene along.
    await user.click(within(outline).getByRole('button', { name: /is an idea — mark it drafted/ }))
    await waitFor(() => expect(scenesInOrder(plan()!.outline)[0]!.scene.status).toBe('drafted'))
  })

  it('Overview: progress, the next scene to write and the checks; tabs remember their view (D113)', async () => {
    const { user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    const details = screen.getByRole('region', { name: 'Scene Details' })
    await user.type(within(details).getByRole('textbox', { name: 'Scene title' }), 'Arrival')

    await view(user, 'Overview')
    const panel = (name: string) => screen.getByRole('heading', { name }).closest('section')!
    expect(within(panel('Progress')).getByText('0 of 1 scene done · 0 drafted')).toBeInTheDocument()
    const next = panel('Next to write')
    expect(within(next).getByText('Arrival')).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: 'Write this scene' })).toBeInTheDocument()
    expect(panel('Continuity')).toBeInTheDocument()
    // The full views aren't repeated here.
    expect(screen.queryByRole('region', { name: 'Story Outline' })).not.toBeInTheDocument()

    // "Show in the outline" opens the scene beside the outline.
    await user.click(within(next).getByRole('button', { name: 'Show in the outline' }))
    expect(screen.getByRole('radio', { name: 'Outline', checked: true })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: /Scene 1 details/ })).toBeInTheDocument()

    // A tab comes back to the view you last had open in it.
    await view(user, 'Characters', 'Clues')
    await view(user, 'Overview')
    await view(user, 'Characters')
    expect(screen.getByRole('radio', { name: 'Clues', checked: true })).toBeInTheDocument()

    // The header folds to one line on the Overview too, and stays folded.
    await view(user, 'Overview')
    expect(screen.getByRole('textbox', { name: 'Genre' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fold the header to one line' }))
    expect(screen.queryByRole('textbox', { name: 'Genre' })).not.toBeInTheDocument()
    expect(localStorage.getItem('studio.storyHeaderFolded')).toBe('yes')
    await user.click(screen.getByRole('button', { name: 'Show the story details' }))
    expect(screen.getByRole('textbox', { name: 'Genre' })).toBeInTheDocument()
    expect(localStorage.getItem('studio.storyHeaderFolded')).toBeNull()
  })

  it('a story’s target and date give a pace; its own words chart by day (D114)', async () => {
    const { s, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Overview')
    const panel = (name: string) => screen.getByRole('heading', { name }).closest('section')!
    expect(screen.queryByText(/last 30 days/)).not.toBeInTheDocument()
    await user.click(within(panel('Progress')).getByRole('button', { name: 'Set a target' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Words' }), '10000')
    const year = new Date().getFullYear() + 1
    await user.type(screen.getByLabelText('Reach it by (optional)'), `${year}-06-01`)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(s().doc!.projects[project.id]!.wordTarget).toBe(10000)
    expect(panel('Progress')).toHaveTextContent('0 of 10,000 words')
    expect(within(panel('Progress')).getByText(/words a day to reach it by/)).toBeInTheDocument()

    // Words written in the story are kept day by day, and charted.
    act(() => {
      s().perform('Write', (ctx, d) => logWords(d!, 420, ctx, project.id))
    })
    const caption = await screen.findByText('Words written in Book one, last 30 days', {
      selector: 'figcaption',
    })
    const chart = caption.closest('figure')!
    expect(within(chart).getByRole('table')).toBeInTheDocument()
  })

  it('weaves a scene into a subplot, and adds a step to a character’s journey', async () => {
    const { s, plan, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await view(user, 'Characters', 'Subplots')
    await user.type(screen.getByRole('textbox', { name: 'New subplot' }), 'The romance{Enter}')
    await user.click(await screen.findByRole('button', { name: 'The romance not in scene 1' }))
    await waitFor(() =>
      expect(scenesInOrder(plan()!.outline)[0]!.scene.threads).toEqual([plan()!.threads[0]!.id]),
    )

    // Follow an arc (made directly), then add a step in scene 1 and turn it downward.
    const typeId = Object.values(s().doc!.entityTypes).find((t) => t.presetKey === 'character')!.id
    const { entity } = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId, title: 'Maren' }, ctx),
    )!
    s().perform('Arc', (ctx, d) =>
      updatePlan(d!, plan()!.id, { arcs: [newArc(entity.id, () => 'arc1')] }, ctx),
    )
    await view(user, 'Characters', 'Arcs')
    const card = await screen.findByRole('region', { name: 'Maren’s arc' })
    await user.type(within(card).getByRole('textbox', { name: 'Maren: Wants' }), 'To be left alone')
    await user.selectOptions(
      within(card).getByRole('combobox', { name: 'Add a step to Maren’s journey' }),
      scenesInOrder(plan()!.outline)[0]!.scene.id,
    )
    await user.click(await within(card).findByRole('radio', { name: 'Away from who they become' }))
    await waitFor(() => {
      const arc = plan()!.arcs[0]!
      expect(arc.want).toBe('To be left alone')
      expect(arc.moments).toHaveLength(1)
      expect(arc.moments[0]!.kind).toBe('Turning point')
      expect(arc.moments[0]!.shift).toBe(-1)
    })
  })

  it('starts a plot board from the plan, with scenes as cards', async () => {
    const { s, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.type(
      within(screen.getByRole('region', { name: 'Scene Details' })).getByRole('textbox', {
        name: 'Scene title',
      }),
      'Arrival',
    )
    await view(user, 'Plan', 'Map')
    expect(screen.getByRole('radio', { name: 'Structure', checked: true })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Plot board' }))
    await user.click(screen.getByRole('button', { name: 'Start the plot board' }))
    const map = Object.values(s().doc!.maps).find((m) => m.storyId === project.id)
    expect(map).toBeDefined()
    expect(
      await screen.findByRole('button', { name: /From the plan/ }, { timeout: 4000 }),
    ).toBeInTheDocument()
    expect((await screen.findAllByText('Scene 1')).length).toBeGreaterThan(0)
  })

  it('runs a writing sprint that counts the words written', async () => {
    const { s, plan, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.click(screen.getByRole('button', { name: /Sprint/ }))
    await user.click(screen.getByRole('radio', { name: '10 min' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    // Writing the scene in the Writing Studio (D69): its document gets the words.
    const sceneId = scenesInOrder(plan()!.outline)[0]!.scene.id
    act(() => {
      const r = s().perform('Write', (ctx, d) => ensureSceneDocument(d!, project.id, sceneId, ctx))!
      // As the editor saves: the content, and the words added today (L10).
      s().perform('Write', (ctx, d) => [
        ...setContent(d!, r.document.id, fromProse('Four words right here'), ctx),
        ...logWords(d!, 4, ctx),
      ])
    })
    const pill = await screen.findByRole('button', { name: /Sprint: .* left, 4 words written/ })
    await user.click(pill)
    await user.click(await screen.findByRole('menuitem', { name: 'End the sprint now' }))
    const done = await screen.findByRole('dialog', { name: 'Sprint done' })
    expect(within(done).getByText('4')).toBeInTheDocument()
    await user.click(within(done).getByRole('button', { name: 'Done' }))
  })

  it('reads the story as one book; Write opens the scene’s one document', async () => {
    const { s, plan, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.click(screen.getByRole('tab', { name: 'Manuscript' }))
    expect(screen.getByText('Not written yet')).toBeInTheDocument()
    // The scene is written in the Writing Studio (D69); its words read here, in order.
    const sceneId = scenesInOrder(plan()!.outline)[0]!.scene.id
    act(() => {
      const r = s().perform('Write', (ctx, d) => ensureSceneDocument(d!, project.id, sceneId, ctx))!
      s().perform('Write', (ctx, d) =>
        setContent(d!, r.document.id, fromProse('It was cold.'), ctx),
      )
    })
    expect(await screen.findByText('It was cold.')).toBeInTheDocument()
    expect(screen.getByText('3 words')).toBeInTheDocument()
    // Write goes to that same document — never a second one.
    await user.click(screen.getByRole('button', { name: 'Write' }))
    expect(Object.values(s().doc!.documents).filter((d) => d.planNodeId === sceneId)).toHaveLength(
      1,
    )
  })

  it('exports the book: its look, title page and chapter style stay with the story (D115)', async () => {
    const { s, plan, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    const sceneId = scenesInOrder(plan()!.outline)[0]!.scene.id
    act(() => {
      const r = s().perform('Write', (ctx, d) => ensureSceneDocument(d!, project.id, sceneId, ctx))!
      s().perform('Write', (ctx, d) =>
        setContent(d!, r.document.id, fromProse('It was cold.'), ctx),
      )
    })
    await user.click(screen.getByRole('tab', { name: 'Manuscript' }))
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    await user.click(screen.getByRole('menuitem', { name: 'PDF…' }))
    let dialog = await screen.findByRole('dialog', { name: 'Export the book' })
    // Standard manuscript format is the starting look, and asks for contact details.
    expect(within(dialog).getByRole('radio', { name: /Standard manuscript/ })).toBeChecked()
    await user.click(within(dialog).getByRole('radio', { name: /Reading copy/ }))
    expect(within(dialog).queryByLabelText('Contact details')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Author name'), 'Jane Smith')
    await user.selectOptions(within(dialog).getByLabelText('Chapter headings'), 'number')
    // An ePub has no look of its own: the reader chooses.
    await user.click(within(dialog).getByRole('radio', { name: 'ePub' }))
    expect(within(dialog).queryByRole('radio', { name: /Reading copy/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Export' }))
    await waitFor(() =>
      expect(saveFile).toHaveBeenCalledWith(
        expect.any(Uint8Array),
        'Book one.epub',
        'application/epub+zip',
      ),
    )
    expect(s().doc!.projects[project.id]!.bookExport).toMatchObject({
      look: 'reading',
      author: 'Jane Smith',
      chapterStyle: 'number',
    })
    // Next time it starts from those choices.
    await user.click(screen.getByRole('button', { name: 'Export' }))
    await user.click(screen.getByRole('menuitem', { name: 'Word document…' }))
    dialog = await screen.findByRole('dialog', { name: 'Export the book' })
    expect(within(dialog).getByRole('radio', { name: /Reading copy/ })).toBeChecked()
    expect(within(dialog).getByLabelText('Author name')).toHaveValue('Jane Smith')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  })

  it('flags a name spelled two ways, and fixes it in one click (D118)', async () => {
    const { s, plan, project, user } = await setup()
    const typeId = Object.values(s().doc!.entityTypes).find((t) => t.presetKey === 'character')!.id
    const { entity } = s().perform('New', (ctx, d) =>
      createEntity(d!, { typeId, title: 'Tamsin Reyes' }, ctx),
    )!
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    const sceneId = scenesInOrder(plan()!.outline)[0]!.scene.id
    let docId = ''
    act(() => {
      const r = s().perform('Write', (ctx, d) => ensureSceneDocument(d!, project.id, sceneId, ctx))!
      docId = r.document.id
      s().perform('Write', (ctx, d) =>
        setContent(d!, docId, fromProse('Tamsin rowed out, and later Tamzin laughed.'), ctx),
      )
    })
    await user.click(screen.getByRole('tab', { name: 'Manuscript' }))
    await user.click(await screen.findByRole('button', { name: /Continuity/ }))
    expect(
      await screen.findByText(
        /“Tamzin” \(written once\) looks like a slip for “Tamsin” \(Tamsin Reyes\)/,
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change to “Tamsin”' }))
    expect(toPlainText(s().doc!.documents[docId]!.content!)).toBe(
      'Tamsin rowed out, and later Tamsin laughed.',
    )
    expect(screen.queryByText(/looks like a slip/)).not.toBeInTheDocument()
    // Undo brings the slip back; "another name" keeps it and stops the flag.
    act(() => s().undo())
    await user.click(
      await screen.findByRole('button', { name: 'It’s another name for Tamsin Reyes' }),
    )
    expect(s().doc!.entities[entity.id]!.aliases).toEqual(['Tamzin'])
    expect(screen.queryByText(/looks like a slip/)).not.toBeInTheDocument()
  })

  it('Write mode: every scene is written right in the Manuscript, into its own document (D110)', async () => {
    localStorage.removeItem('studio.manuscriptWrite')
    const { s, plan, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.click(screen.getByRole('tab', { name: 'Manuscript' }))
    const [first, second] = scenesInOrder(plan()!.outline).map((r) => r.scene.id)
    act(() => {
      const r = s().perform('Write', (ctx, d) => ensureSceneDocument(d!, project.id, first!, ctx))!
      s().perform('Write', (ctx, d) =>
        setContent(d!, r.document.id, fromProse('It was cold.'), ctx),
      )
    })
    await user.click(screen.getByRole('radio', { name: 'Write' }))
    expect(localStorage.getItem('studio.manuscriptWrite')).toBe('yes')
    // The written scene is an editor; the other offers to start here, without leaving.
    const editor = await screen.findByRole('textbox', { name: 'Scene 1: Untitled scene' })
    expect(editor).toHaveTextContent('It was cold.')
    await user.click(screen.getByRole('button', { name: 'Start writing it here' }))
    await waitFor(() =>
      expect(Object.values(s().doc!.documents).filter((d) => d.planNodeId === second)).toHaveLength(
        1,
      ),
    )
    expect(
      await screen.findByRole('textbox', { name: 'Scene 2: Untitled scene' }),
    ).toBeInTheDocument()
    // Back to reading.
    await user.click(screen.getByRole('radio', { name: 'Read' }))
    expect(screen.queryAllByRole('textbox', { name: /^Scene \d/ })).toHaveLength(0)
    expect(screen.getByText('It was cold.')).toBeInTheDocument()
    localStorage.removeItem('studio.manuscriptWrite')
  })

  it('finds and replaces across the whole story, keeping versions, as one undo step (D111)', async () => {
    const { s, plan, project, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'All in one')
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    await user.click(screen.getByRole('button', { name: 'Add Scene' }))
    const ids = scenesInOrder(plan()!.outline).map((r) => r.scene.id)
    const docIds: string[] = []
    act(() => {
      ids.forEach((sceneId, i) => {
        const r = s().perform('Write', (ctx, d) =>
          ensureSceneDocument(d!, project.id, sceneId, ctx),
        )!
        docIds.push(r.document.id)
        s().perform('Write', (ctx, d) =>
          setContent(
            d!,
            r.document.id,
            fromProse(i ? 'Wren ran. Wrenfield slept.' : 'Wren woke.'),
            ctx,
          ),
        )
      })
    })
    await user.click(screen.getByRole('tab', { name: 'Manuscript' }))
    await user.click(screen.getByRole('button', { name: /Replace/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Find and replace' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Find' }), 'Wren')
    await user.type(within(dialog).getByRole('textbox', { name: 'Replace with' }), 'Mara')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Whole words' }))
    expect(await within(dialog).findByText('2 matches in 2 documents')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Replace all' }))
    const words = (i: number) => toPlainText(s().doc!.documents[docIds[i]!]!.content!)
    await waitFor(() => expect(words(1)).toBe('Mara ran. Wrenfield slept.'))
    expect(words(0)).toBe('Mara woke.')
    // A version of each was kept first.
    for (const id of docIds) {
      const versions = await s().listRevisions(id)
      expect(versions.some((v) => v.label === 'Before replacing “Wren”')).toBe(true)
    }
    // One undo puts both back.
    act(() => void s().undo())
    expect(words(0)).toBe('Wren woke.')
    expect(words(1)).toBe('Wren ran. Wrenfield slept.')
  })

  it('starts from a chosen structure and shows it as an outline', async () => {
    const { plan, user } = await setup()
    await user.click(await screen.findByRole('radio', { name: 'Save the Cat (15 beats)' }))
    await user.click(screen.getByRole('button', { name: /Start planning/ }))
    expect(plan()?.structure).toBe('save-the-cat')
    expect(await screen.findByRole('tab', { name: 'Plan', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Outline', checked: true })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Catalyst')).toBeInTheDocument()
  })

  it('scenes typed in the outline show on the board; the caret opens their details', async () => {
    const { plan, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    // Under "Inciting incident": Enter, Tab → a scene.
    const beat = screen.getByDisplayValue('Inciting incident')
    await user.click(beat)
    await user.keyboard('{End}{Enter}{Tab}The bell goes quiet')
    await waitFor(() =>
      expect(scenesInOrder(plan()!.outline).map((r) => r.scene.text)).toEqual([
        'The bell goes quiet',
      ]),
    )
    expect(
      await screen.findByRole('complementary', { name: /Scene 1 details/ }),
    ).toBeInTheDocument()

    await view(user, 'Plan', 'Board')
    const act1 = screen.getByRole('region', { name: 'Act 1 — Setup' })
    expect(within(act1).getByRole('button', { name: /The bell goes quiet/ })).toBeInTheDocument()
  })

  it('adds scenes from the board and moves them by dragging', async () => {
    const { plan, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    await view(user, 'Plan', 'Board')
    const act1 = screen.getByRole('region', { name: 'Act 1 — Setup' })
    await user.click(within(act1).getAllByRole('button', { name: 'Scene' })[0]!)
    await user.keyboard('Wick at dawn{Enter}Ilse arrives{Enter}{Escape}')
    await waitFor(() =>
      expect(scenesInOrder(plan()!.outline).map((r) => r.scene.text)).toEqual([
        'Wick at dawn',
        'Ilse arrives',
      ]),
    )
    // Drag "Ilse arrives" into Act 3.
    const card = within(act1).getByRole('button', { name: /Ilse arrives/ })
    const act3 = screen.getByRole('region', { name: 'Act 3 — Resolution' })
    const drop = within(act3).getAllByRole('button', { name: 'Scene' })[0]!.closest('li')!
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    fireEvent.dragStart(card, { dataTransfer })
    fireEvent.dragOver(drop, { dataTransfer })
    fireEvent.drop(drop, { dataTransfer })
    await waitFor(() => {
      const refs = scenesInOrder(plan()!.outline)
      expect(refs.map((r) => [r.scene.text, r.act?.text])).toEqual([
        ['Wick at dawn', 'Act 1 — Setup'],
        ['Ilse arrives', 'Act 3 — Resolution'],
      ])
    })
  })

  it('tries a variation without touching the original', async () => {
    const { s, project, plan, user } = await setup()
    await user.click(await screen.findByRole('button', { name: /Start planning/ }))
    const original = plan()!
    await user.click(screen.getByRole('button', { name: /Version/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Try a variation…' }))
    const name = await screen.findByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.type(name, 'Darker ending{Enter}')
    await waitFor(() => expect(plansOf(s().doc!, project.id)).toHaveLength(2))
    expect(plan()!.title).toBe('Darker ending')
    expect(s().doc!.plans[original.id]).toEqual(original)
  })
})
