import { describe, expect, it } from 'vitest'
import { addComment, deleteComment, replyToComment, resolveComment } from './comments'
import { applyPatches, type SpaceDoc } from './doc'
import type { Patch } from './patch'
import type { RichContent } from './model/types'
import { createProject } from './ops'
import { footnotesOf, toHtml, toMarkdown, toPlainText, withoutComments } from './richText'
import { testContext, testSpace } from './testing'
import { createDocument, saveAsTemplate } from './writing'
import type { Space } from './model/types'
import {
  allSpacesToday,
  dayKey,
  effectiveGoal,
  logWords,
  projectWords,
  projectTargets,
  setDailyGoal,
  setProjectTarget,
  wordsAdded,
  writingStats,
} from './writingStats'

// Thursday 3 December 2026, mid-morning (local time).
const THU = new Date(2026, 11, 3, 10).getTime()
const DAY = 86_400_000

function setup(start = THU) {
  const ctx = testContext(start)
  const t = testSpace('story', ctx)
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  return { ctx, doc: () => doc, apply }
}

describe('writing goals and progress (D72)', () => {
  it('logs only words added, by local day', () => {
    const s = setup()
    s.apply(logWords(s.doc(), 120, s.ctx))
    s.apply(logWords(s.doc(), -500, s.ctx)) // cutting doesn't count against the day
    s.apply(logWords(s.doc(), 30, s.ctx))
    expect(s.doc().space.writing?.days).toEqual({ [dayKey(THU)]: 150 })
    expect(logWords(s.doc(), 0, s.ctx)).toEqual([])
  })

  it('counts a sprint the same way: words added, never less for cutting (L10)', () => {
    const s = setup()
    s.apply(logWords(s.doc(), 200, s.ctx))
    const start = wordsAdded(s.doc())
    s.apply(logWords(s.doc(), 90, s.ctx))
    s.apply(logWords(s.doc(), -400, s.ctx))
    s.apply(logWords(s.doc(), 10, s.ctx))
    expect(wordsAdded(s.doc()) - start).toBe(100)
  })

  it('works out today, the streak, the week and the recent days', () => {
    const s = setup(THU - 3 * DAY) // Monday
    s.apply(logWords(s.doc(), 100, s.ctx))
    s.ctx.advance(DAY) // Tuesday
    s.apply(logWords(s.doc(), 200, s.ctx))
    s.ctx.advance(DAY) // Wednesday
    s.apply(logWords(s.doc(), 300, s.ctx))
    s.apply(setDailyGoal(s.doc(), 250, s.ctx))
    // Thursday, nothing yet: the streak still stands (counted to yesterday).
    let st = writingStats(s.doc(), THU, 7)
    expect(st).toMatchObject({ today: 0, goal: 250, streak: 3, week: 600, daysWritten: 3 })
    expect(st.best).toEqual({ day: dayKey(THU - DAY), words: 300 })
    expect(st.average).toBe(200)
    expect(st.recent).toHaveLength(7)
    expect(st.recent[6]).toEqual({ day: dayKey(THU), words: 0 })
    // A day missed breaks it.
    st = writingStats(s.doc(), THU + 2 * DAY, 7)
    expect(st.streak).toBe(0)
    s.apply(setDailyGoal(s.doc(), undefined, s.ctx))
    expect(s.doc().space.writing?.dailyGoal).toBeUndefined()
    expect(s.doc().space.writing?.days).toBeDefined()
  })

  it('tracks project targets and what each day needs', () => {
    const s = setup()
    const { project } = s.apply(createProject(s.doc(), { title: 'Novel', kind: 'novel' }, s.ctx))
    s.apply(
      createDocument(
        s.doc(),
        {
          title: 'One',
          kind: 'novel',
          projectId: project.id,
          content: {
            type: 'doc',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'one two three four' }] },
            ],
          },
        },
        s.ctx,
      ),
    )
    s.apply(
      setProjectTarget(s.doc(), project.id, { wordTarget: 1004, targetDate: '2026-12-12' }, s.ctx),
    )
    const [t] = projectTargets(s.doc(), THU)
    // 1000 to go over 10 days (the 3rd to the 12th, both counted).
    expect(t).toMatchObject({ words: 4, target: 1004, daysLeft: 10, perDay: 100 })
    expect(() => setProjectTarget(s.doc(), project.id, { targetDate: 'soon' }, s.ctx)).toThrow()
  })
})

describe('comments and footnotes (D72)', () => {
  const content: RichContent = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'The tide ', marks: [{ type: 'bold' }] },
          { type: 'text', text: 'came in', marks: [{ type: 'comment', attrs: { id: 'c1' } }] },
          { type: 'footnote', attrs: { note: 'High tide was at 6.' } },
          { type: 'text', text: ' early.' },
        ],
      },
    ],
  }

  it('keeps comments with replies, resolves and deletes them', () => {
    const s = setup()
    const { document: d } = s.apply(
      createDocument(s.doc(), { title: 'Draft', kind: 'novel', content }, s.ctx),
    )
    s.apply(addComment(s.doc(), d.id, { id: 'c1', text: '  Too slow?  ', quote: 'came in' }, s.ctx))
    s.apply(replyToComment(s.doc(), d.id, 'c1', 'Agreed', s.ctx))
    s.apply(resolveComment(s.doc(), d.id, 'c1', true, s.ctx))
    expect(s.doc().documents[d.id]!.comments).toMatchObject([
      {
        id: 'c1',
        text: 'Too slow?',
        quote: 'came in',
        resolved: true,
        replies: [{ text: 'Agreed' }],
      },
    ])
    expect(() => addComment(s.doc(), d.id, { id: 'c2', text: ' ', quote: '' }, s.ctx)).toThrow()
    // A template carries neither the comments nor their marks.
    const { document: t } = s.apply(saveAsTemplate(s.doc(), d.id, s.ctx))
    expect(t.comments).toBeUndefined()
    expect(JSON.stringify(t.content)).not.toContain('comment')
    s.apply(deleteComment(s.doc(), d.id, 'c1', s.ctx))
    expect(s.doc().documents[d.id]!.comments).toEqual([])
  })

  it('exports footnotes and leaves them out of the running text', () => {
    expect(footnotesOf(content)).toEqual(['High tide was at 6.'])
    expect(toPlainText(content)).toBe('The tide came in early.')
    expect(toMarkdown(content)).toBe('**The tide **came in[^1] early.\n\n[^1]: High tide was at 6.')
    expect(toHtml(content)).toContain('<sup><a href="#fn1" id="ref1">1</a></sup>')
    expect(toHtml(content)).toContain('<li id="fn1">High tide was at 6.</li>')
    expect(withoutComments(content).content![0]!.content![1]!.marks).toBeUndefined()
    expect(withoutComments(content).content![0]!.content![0]!.marks).toEqual([{ type: 'bold' }])
  })
})

describe('one goal for every space, and a story’s own record (D114)', () => {
  it('logs words for the project the document is in, as well as the space', () => {
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Book', kind: 'novel' }, s.ctx)).project
    s.apply(logWords(s.doc(), 200, s.ctx, story.id))
    s.apply(logWords(s.doc(), 50, s.ctx, story.id))
    s.apply(logWords(s.doc(), 30, s.ctx)) // a loose document: the space only
    s.apply(logWords(s.doc(), -100, s.ctx, story.id))
    expect(s.doc().projects[story.id]!.writingDays).toEqual({ [dayKey(THU)]: 250 })
    expect(s.doc().space.writing?.days).toEqual({ [dayKey(THU)]: 280 })
    expect(projectWords(s.doc(), story.id)).toBe(0)
  })

  it('adds up today, the streak and the week across spaces', () => {
    const space = (title: string, days: Record<string, number>, deletedAt?: number) =>
      ({ id: title, title, writing: { days }, deletedAt }) as unknown as Space
    const today = dayKey(THU)
    const wed = dayKey(THU - DAY)
    const tue = dayKey(THU - 2 * DAY)
    const t = allSpacesToday(
      [
        space('Novel', { [today]: 300, [tue]: 100 }),
        space('Notes', { [today]: 50, [wed]: 20 }),
        space('Gone', { [today]: 999 }, 1),
      ],
      THU,
    )
    expect(t.today).toBe(350)
    expect(t.streak).toBe(3) // Tue in Novel, Wed in Notes, today in both
    expect(t.week).toBe(470) // Monday on
    expect(t.bySpace.map((x) => [x.space.title, x.words])).toEqual([
      ['Novel', 300],
      ['Notes', 50],
    ])
  })

  it('keeps the old per-space goal until one is set for all', () => {
    const spaces = [
      { writing: { dailyGoal: 500 } },
      { writing: { dailyGoal: 800 } },
      { writing: {} },
    ] as Pick<Space, 'writing' | 'deletedAt'>[]
    expect(effectiveGoal(undefined, spaces)).toBe(800)
    expect(effectiveGoal(1000, spaces)).toBe(1000)
    expect(effectiveGoal(0, spaces)).toBeUndefined() // "no goal", chosen
    expect(effectiveGoal(undefined, [])).toBeUndefined()
    // An example's goal isn't the writer's.
    const example = { writing: { dailyGoal: 900, sample: { days: {}, dailyGoal: 900 } } }
    expect(effectiveGoal(undefined, [example])).toBeUndefined()
  })

  it('leaves an example’s made-up history out of the library’s Today', () => {
    const today = dayKey(THU)
    const t = allSpacesToday(
      [
        {
          id: 'ex',
          title: 'Example',
          writing: { days: { [today]: 500 }, sample: { days: { [today]: 380 } } },
        } as unknown as Space,
      ],
      THU,
    )
    expect(t.today).toBe(120) // only what was really written in it today
  })
})
