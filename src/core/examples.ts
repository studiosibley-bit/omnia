/**
 * Example planning and research spaces (audit R7): small, connected and
 * filled in, so those kinds of space have something to learn from too — the
 * way the story-world examples do. Built entirely through ordinary operations.
 */
import { citationOf } from './citations'
import { applyPatches, emptyDoc, type SpaceDoc } from './doc'
import { mentionToken } from './mentions'
import type { Entity, FieldKey, FieldValue, ID, RichContent, Space } from './model/types'
import * as ops from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { entryProjectOf } from './projectLinks'
import { dayNumber, dayToIso, longDay } from './realDates'
import { createDocument, setContent } from './writing'
import { setProjectTarget } from './writingStats'

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function builder(created: { space: Space; patches: Patch[] }, ctx: OpContext) {
  let doc: SpaceDoc = applyPatches(emptyDoc(created.space), created.patches)
  const all: Patch[] = [...created.patches]
  const apply = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    all.push(...patches)
  }
  const type = (key: string) => Object.values(doc.entityTypes).find((t) => t.presetKey === key)!.id
  const make = (key: string, title: string, summary = ''): Entity => {
    const r = ops.createEntity(doc, { typeId: type(key), title, summary }, ctx)
    apply(r.patches)
    return r.entity
  }
  const set = (e: Entity, key: FieldKey | string, value: FieldValue) => {
    const entity = doc.entities[e.id]!
    const f = entity.fields.find((x) => x.key === key || x.label === key)
    if (f) apply(ops.setFieldValue(doc, e.id, f.id, value, ctx))
  }
  /** Point a keyed reference field (a task's Project, a topic's Part of) at another entry. */
  const refLink = (from: Entity, key: FieldKey, to: Entity) => {
    const f = doc.entities[from.id]!.fields.find((x) => x.key === key)!
    apply(
      ops.addLink(doc, { fromId: from.id, toId: to.id, kind: f.label, fieldId: f.id }, ctx).patches,
    )
  }
  const link = (from: Entity, to: Entity, kind: string) =>
    apply(ops.addLink(doc, { fromId: from.id, toId: to.id, kind, directed: true }, ctx).patches)
  const bullets = (...items: Array<string | [string, string[]]>) => ({
    nodes: items.map((it) => {
      const [text, kids] = typeof it === 'string' ? [it, []] : it
      return {
        id: ctx.newId(),
        text,
        children: kids.map((k) => ({ id: ctx.newId(), text: k, children: [] })),
      }
    }),
  })
  const today = dayNumber(new Date(ctx.now()))
  /** A real date, `days` from today. */
  const day = (days: number): FieldValue => {
    const n = today + days
    return { label: longDay(n), sort: n, iso: dayToIso(n) }
  }
  const write = (
    title: string,
    kind: Parameters<typeof createDocument>[1]['kind'],
    projectId: ID | null,
    content: RichContent,
  ) => {
    const r = createDocument(doc, { title, kind, projectId }, ctx)
    apply(r.patches)
    apply(setContent(doc, r.document.id, content, ctx))
    return r.document
  }
  return {
    get doc() {
      return doc
    },
    all,
    apply,
    make,
    set,
    refLink,
    link,
    bullets,
    day,
    write,
  }
}

type Inline = string | RichContent
const mention = (e: Entity): RichContent => ({
  type: 'mention',
  attrs: { id: e.id, label: e.title },
})
const cite = (source: Entity): RichContent => ({
  type: 'footnote',
  attrs: { note: citationOf(source), sourceId: source.id },
})
const para = (...parts: Inline[]): RichContent => ({
  type: 'paragraph',
  content: parts.map((p) => (typeof p === 'string' ? { type: 'text', text: p } : p)),
})
const heading = (text: string, level = 2): RichContent => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
})
const body = (...blocks: RichContent[]): RichContent => ({ type: 'doc', content: blocks })

/* ------------------------------------------------------------------ */
/* Planning                                                            */
/* ------------------------------------------------------------------ */

/**
 * "Spring Book Fair (example)": two projects with tasks, due dates and
 * priorities; the people doing them; ideas at different stages, one that
 * became a project; a meeting note; and writing filed under each project,
 * with a word target on the newsletter.
 */
export function buildPlanningExample(ctx: OpContext): { space: Space; patches: Patch[] } {
  const b = builder(
    ops.createSpace(
      {
        title: 'Spring Book Fair (example)',
        kind: 'planning',
        description: 'An example plan to explore. Change anything — or delete it when you’re done.',
      },
      ctx,
    ),
    ctx,
  )

  /* People */
  const dana = b.make('person', 'Dana Ortiz', 'Runs the volunteers. Best reached by text.')
  b.set(dana, 'role', 'Volunteer lead')
  const sam = b.make('person', 'Sam Lee', 'Keeps the money straight.')
  b.set(sam, 'role', 'Treasurer')
  const priya = b.make('person', 'Priya Natarajan', 'Local author; said yes to a reading.')
  b.set(priya, 'role', 'Guest author')

  /* Projects */
  const fair = b.make(
    'project',
    'Spring book fair',
    'A Saturday of second-hand books, readings and cake in the library hall.',
  )
  b.set(fair, 'status', 'In progress')
  b.set(fair, 'due', b.day(24))
  b.set(fair, 'Goal', 'Raise £1,500 for the children’s reading room, and bring 300 people in.')
  const news = b.make(
    'project',
    'Newsletter relaunch',
    'Bring back the monthly Friends newsletter.',
  )
  b.set(news, 'status', 'Not started')
  b.set(news, 'due', b.day(45))
  b.set(news, 'Goal', 'One issue a month, out on the first Monday.')

  /* Tasks */
  const task = (
    title: string,
    project: Entity,
    due: number,
    priority: string,
    done = false,
    who?: Entity,
  ) => {
    const t = b.make('task', title)
    b.refLink(t, 'project', project)
    b.set(t, 'due', b.day(due))
    b.set(t, 'priority', priority)
    if (done) b.set(t, 'done', true)
    if (who) b.link(t, who, 'involves')
    return t
  }
  task('Book the library hall', fair, -6, 'High', true, sam)
  task('Ask for book donations', fair, 3, 'High', false, dana)
  task('Confirm the reading with Priya', fair, 5, 'Medium', false, priya)
  task('Print posters', fair, 10, 'Medium')
  task('Volunteer rota', fair, 14, 'High', false, dana)
  task('Choose a newsletter template', news, 20, 'Low')

  /* Ideas */
  const corner = b.make('idea', 'Author reading corner', 'Cushions, a lamp, a 20-minute slot.')
  b.set(corner, 'stage', 'Ready')
  b.link(corner, fair, 'became part of')
  const swap = b.make('idea', 'Book swap shelf all year', 'Leave one, take one, in the foyer.')
  b.set(swap, 'stage', 'Exploring')
  const podcast = b.make('idea', 'Friends podcast', 'Maybe one day.')
  b.set(podcast, 'stage', 'Parked')

  /* A meeting note */
  const m = (e: Entity) => mentionToken(e.id, e.title)
  const note = b.make('note', 'Kick-off meeting')
  b.set(
    note,
    'body',
    b.bullets(
      [`${m(fair)}: date agreed`, ['Saturday, 10 till 4', 'Doors at 9:30 for volunteers']],
      `${m(dana)} will find twelve volunteers`,
      `${m(sam)} to open a float of £100`,
      [`Ask ${m(priya)} about a reading`, ['Kids’ slot at 11?']],
    ),
  )

  /* Writing filed under each project — the same documents as on the projects' pages */
  const fairId = entryProjectOf(b.doc, fair.id)!.id
  const newsId = entryProjectOf(b.doc, news.id)!.id
  b.write(
    'Letter to volunteers',
    'business',
    fairId,
    body(
      para('Dear friends,'),
      para(
        'The ',
        mention(fair),
        ' is on! We need hands for setting up, the till, the cake table and tidying away. ',
        'If you can give two hours, reply to ',
        mention(dana),
        ' with the slot you’d like.',
      ),
      para('Thank you — it couldn’t happen without you.'),
    ),
  )
  b.write(
    'Poster wording',
    'notes',
    fairId,
    body(
      heading('Spring Book Fair', 1),
      para('Thousands of books, from 50p. Readings for children at 11.'),
      para('Saturday · Library hall · 10 till 4 · Cake!'),
    ),
  )
  b.write(
    'Issue 1 — draft',
    'article',
    newsId,
    body(
      heading('We’re back', 1),
      para(
        'After a long quiet spell, the Friends newsletter returns. This month: the ',
        mention(fair),
        ', a word from our treasurer ',
        mention(sam),
        ', and a book swap shelf we’d love your thoughts on.',
      ),
    ),
  )
  b.apply(setProjectTarget(b.doc, newsId, { wordTarget: 1500 }, ctx))

  return { space: b.doc.space, patches: b.all }
}

/* ------------------------------------------------------------------ */
/* Research                                                            */
/* ------------------------------------------------------------------ */

/**
 * "Glass and Light (example)": topics nested inside each other, sources with
 * authors and key points, notes that mention them, and a short essay that
 * cites the sources in footnotes — so each source lists where it's used.
 */
export function buildResearchExample(ctx: OpContext): { space: Space; patches: Patch[] } {
  const b = builder(
    ops.createSpace(
      {
        title: 'Glass and Light (example)',
        kind: 'research',
        description:
          'An example research space to explore. Change anything — or delete it when you’re done.',
      },
      ctx,
    ),
    ctx,
  )

  /* Topics */
  const glass = b.make('topic', 'Glass', 'What it is, how it’s made, how it’s coloured.')
  b.set(glass, 'Summary', 'A solid that never quite settled into crystals.')
  const furnaces = b.make('topic', 'Furnaces and tools', 'Heat, pipes, punties and jacks.')
  b.refLink(furnaces, 'partOf', glass)
  const colour = b.make('topic', 'Colour in glass', 'Metals that tint it, and why.')
  b.refLink(colour, 'partOf', glass)
  b.set(colour, 'Open questions', 'Why does gold make red? How did medieval makers control it?')

  /* Sources */
  const source = (title: string, author: string, date: string, points: string, url?: string) => {
    const s = b.make('source', title)
    b.set(s, 'author', author)
    b.set(s, 'Date', { label: date, sort: Number(date.slice(-4)) || 0 })
    b.set(s, 'Key points', points)
    if (url) b.set(s, 'link', url)
    return s
  }
  const hand = source(
    'The Glassmaker’s Handbook',
    'R. Ashby',
    '1998',
    'Furnace temperatures; how a gather is taken; annealing slowly so it doesn’t crack.',
  )
  const ruby = source(
    'Gold Ruby: A History',
    'M. Okafor',
    '2011',
    'A tiny amount of gold turns glass deep red — but only after reheating.',
  )
  const windows = source(
    'Light Through Windows',
    'H. Lindqvist',
    '2019',
    'Cobalt for blue, copper for green; window glass was coloured in the pot.',
  )
  b.link(hand, furnaces, 'about')
  b.link(ruby, colour, 'about')
  b.link(windows, colour, 'about')

  /* Notes */
  const m = (e: Entity) => mentionToken(e.id, e.title)
  const visit = b.make('note', 'Studio visit')
  b.set(
    visit,
    'body',
    b.bullets(
      ['Watched a bowl being made', ['Gather, blow, marver — then into the glory hole']],
      `The jacks are older than I thought — see ${m(hand)}`,
      `Ask about ruby glass (${m(ruby)})`,
    ),
  )
  const questions = b.make('note', 'Questions to chase')
  b.set(
    questions,
    'body',
    b.bullets(`How hot is a glory hole?`, `Does ${m(colour)} change as it cools?`),
  )

  /* An essay that cites its sources (as they are now, with author and date) */
  const c = (e: Entity) => cite(b.doc.entities[e.id]!)
  b.write(
    'How glass gets its colour',
    'essay',
    null,
    body(
      heading('How glass gets its colour', 1),
      para(
        'Clear glass is mostly sand, soda and lime, melted far hotter than a kitchen oven',
        c(hand),
        '. Colour comes from a pinch of metal added to the pot.',
      ),
      para(
        'Cobalt gives the deep blue of old church windows; copper, a sea green',
        c(windows),
        '. Gold is stranger: it leaves the glass almost clear until it is warmed again, when a ruby red blooms through it',
        c(ruby),
        '.',
      ),
      para('See also ', mention(colour), ' and ', mention(furnaces), '.'),
    ),
  )

  return { space: b.doc.space, patches: b.all }
}
