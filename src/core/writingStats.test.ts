import { describe, expect, it } from 'vitest'
import { addComment, deleteComment, replyToComment, resolveComment } from './comments'
import { applyPatches, type SpaceDoc } from './doc'
import type { Patch } from './patch'
import type { RichContent } from './model/types'
import { createProject } from './ops'
import { footnotesOf, toHtml, toMarkdown, toPlainText, withoutComments } from './richText'
import { testContext, testSpace } from './testing'
import { createDocument, saveAsTemplate } from './writing'
import {
  dayKey,
  logWords,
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
