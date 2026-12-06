/**
 * "The Hollis Family Reunion (example)" (D101): a plan with everything
 * filled in. Four projects at every stage, each with its writing; tasks
 * with due dates (some done, one overdue), priorities and who's doing them;
 * the people, with portraits and how to reach them; ideas at every stage,
 * one that became a project; meeting notes and lists; a brainstorm map, a
 * whiteboard schedule and a drawn map of the campsite; writing in folders,
 * with comments, an earlier version, a template and a word target.
 */
import { atlasItem, layerOf, type Placed } from './atlasKit'
import { landscape, portrait } from './art'
import { body, bold, commented, heading, list, para, startExample, type ExampleResult } from './kit'
import { createAtlas } from '../atlas'
import { addNode, connectNodes, createMap } from '../maps'
import type { Entity, ID } from '../model/types'
import * as ops from '../ops'
import type { OpContext } from '../ops'
import { entryProjectOf } from '../projectLinks'
import { setProjectTarget } from '../writingStats'

export function buildPlanningExample(ctx: OpContext): ExampleResult {
  const k = startExample(
    {
      title: 'The Hollis Family Reunion (example)',
      kind: 'planning',
      description:
        'A plan with every part of Omnia filled in — projects, tasks, people, ideas, maps and writing. Look around, change anything, or delete it when you’re done.',
    },
    ctx,
  )
  const { make, fill, set, tags, link, refLink, m } = k
  const pic = k.picture
  const id = () => ctx.newId()

  /* ---------- People ---------- */
  const person = (
    title: string,
    summary: string,
    role: string,
    contact: string,
    notes: string,
    look: Omit<Parameters<typeof portrait>[0], 'seed'>,
    seed: number,
  ) => {
    const p = make('person', title, summary)
    fill(p, { role, Contact: contact, Notes: notes })
    k.update(p, { imageIds: [pic(portrait({ seed, ...look }), 600, 750)] })
    return p
  }
  const june = person(
    'June Hollis',
    'Organising the whole thing — again.',
    'Organiser',
    '(555) 010-2231 · june@example.com',
    'Best reached by text in the evenings. Has the master spreadsheet in her head.',
    {
      bg: ['#f2d0a9', '#b97a56'],
      skin: '#e8b996',
      hair: '#6b4a3a',
      coat: '#3f6e5a',
      accent: '#f4e8d0',
      hairStyle: 'bun',
    },
    101,
  )
  const ray = person(
    'Ray Hollis',
    'Grandpa. Guest of honour; turns 90 this summer.',
    'Guest of honour',
    'Landline only: (555) 010-0490',
    'Hard of hearing — call, don’t text. Wants a small fuss, not a big one.',
    {
      bg: ['#d8d2c4', '#7a7264'],
      skin: '#d9a888',
      hair: '#efeae2',
      coat: '#5a4a3a',
      accent: '#c9b28a',
      hairStyle: 'bald',
    },
    102,
  )
  const maya = person(
    'Maya Ortiz',
    'June’s cousin. In charge of food.',
    'Food lead',
    '(555) 010-7712 · maya@example.com',
    'Vegetarian. Has offered her big smoker for the Saturday barbecue.',
    {
      bg: ['#f4c7b8', '#a8594a'],
      skin: '#b07850',
      hair: '#1f1611',
      coat: '#a8463a',
      accent: '#f2e3c6',
      hairStyle: 'curly',
    },
    103,
  )
  const theo = person(
    'Theo Hollis',
    'June’s son; doing the slideshow and the website.',
    'Photos & tech',
    'theo@example.com',
    'Answers email faster than his phone. Away for exams until the 20th.',
    {
      bg: ['#b9cfe8', '#3d5a80'],
      skin: '#efc4a4',
      hair: '#3a2a1e',
      coat: '#2f4858',
      accent: '#e0e0e0',
      hairStyle: 'short',
    },
    104,
  )
  const priya = person(
    'Priya Hollis-Shah',
    'Lives nearest the lake; our person on the ground.',
    'Venue contact',
    '(555) 010-3358',
    'Knows the camp manager. Can pick up keys the day before.',
    {
      bg: ['#d6c8ee', '#6b5a9a'],
      skin: '#c58c64',
      hair: '#16110f',
      coat: '#4a3f6b',
      accent: '#e8c25a',
      hairStyle: 'long',
    },
    105,
  )
  const dale = person(
    'Dale Fletcher',
    'Lake Wren Camp manager.',
    'Venue manager',
    'office@lakewren.example.com · (555) 010-9000',
    'Office open 9–4 weekdays. Needs final numbers two weeks before.',
    {
      bg: ['#c3dcc0', '#4e7a52'],
      skin: '#e0b090',
      hair: '#7a5a3a',
      coat: '#4e6b3a',
      accent: '#e8e0c8',
      hairStyle: 'short',
    },
    106,
  )
  tags(june, ['family', 'organiser'])
  tags(ray, ['family'])
  tags(maya, ['family', 'food'])
  tags(theo, ['family'])
  tags(priya, ['family'])
  tags(dale, ['venue'])
  link(june, ray, 'daughter of', {
    description: 'June looks after Grandpa’s calendar.',
    status: 'Active',
    strength: 90,
  })
  link(theo, june, 'son of')
  link(maya, june, 'cousin', { directed: false })

  /* ---------- Projects ---------- */
  const project = (
    title: string,
    summary: string,
    status: string,
    due: number,
    goal: string,
    notes: string,
  ) => {
    const p = make('project', title, summary)
    set(p, 'status', status)
    set(p, 'due', k.day(due))
    fill(p, { Goal: goal, Notes: notes })
    return p
  }
  const weekend = project(
    'Reunion weekend',
    'Three days at Lake Wren Camp for all four branches of the family.',
    'In progress',
    52,
    'Get 60 Hollises in one place for Grandpa’s 90th, with nobody stuck doing all the work.',
    'Friday arrivals, Saturday party, Sunday brunch and goodbyes.',
  )
  const cookbook = project(
    'Family cookbook',
    'Everyone’s best recipe in one printed book, for Grandpa.',
    'In progress',
    40,
    'Thirty recipes, with a photo and a story for each.',
    'Started as an idea at the kick-off call. Maya is collecting recipes.',
  )
  const slideshow = project(
    'Photo slideshow',
    'Ninety years of photos, set to music, for Saturday night.',
    'On hold',
    48,
    'A twenty-minute slideshow, one photo for each year of Grandpa’s life.',
    'On hold until Theo is back from exams.',
  )
  const saveDate = project(
    'Save-the-date cards',
    'Cards in the post to every household.',
    'Done',
    -10,
    'Every household knows the date by the end of the month.',
    'Sent to 24 households. Two came back — addresses fixed.',
  )
  tags(weekend, ['big one'])

  /* ---------- Tasks ---------- */
  const task = (
    title: string,
    proj: Entity,
    due: number,
    priority: 'Low' | 'Medium' | 'High',
    details: string,
    who?: Entity,
    done = false,
  ) => {
    const t = make('task', title, details.split('.')[0]!)
    refLink(t, 'project', proj)
    set(t, 'due', k.day(due))
    set(t, 'priority', priority)
    set(t, 'Details', details)
    if (done) set(t, 'done', true)
    if (who) link(t, who, 'involves')
    return t
  }
  task(
    'Book the camp',
    weekend,
    -30,
    'High',
    'Deposit paid. Confirmation is in June’s email.',
    priya,
    true,
  )
  task(
    'Send save-the-dates',
    saveDate,
    -12,
    'High',
    'Twenty-four households. Use the address list in Notes.',
    june,
    true,
  )
  task(
    'Confirm numbers with the camp',
    weekend,
    -1,
    'High',
    'Dale needs final numbers two weeks before. Count the RSVPs first.',
    dale,
  )
  task(
    'Chase missing RSVPs',
    weekend,
    2,
    'High',
    'Eleven households still to answer. Text first, then call.',
    june,
  )
  task(
    'Order the birthday cake',
    weekend,
    9,
    'Medium',
    'Lemon, Grandpa’s favourite. Ninety candles is a fire risk — one big 9 and a 0.',
    maya,
  )
  task(
    'Plan the Saturday menu',
    weekend,
    14,
    'Medium',
    'Barbecue for 60, with plenty for vegetarians. See the menu note.',
    maya,
  )
  task(
    'Book a minibus from the station',
    weekend,
    21,
    'Low',
    'For the cousins coming by train on Friday afternoon.',
  )
  task(
    'Make name badges',
    weekend,
    45,
    'Low',
    'Colour by family branch so people can find each other.',
  )
  task('Collect recipes', cookbook, 6, 'High', 'Thirty so far is the goal; we have nineteen.', maya)
  task(
    'Photograph the dishes',
    cookbook,
    25,
    'Medium',
    'Cook them at Maya’s on a Sunday and take photos in daylight.',
    theo,
  )
  task(
    'Get the book printed',
    cookbook,
    35,
    'Medium',
    'Quotes from two printers. Need it by the 40-day mark.',
  )
  task(
    'Scan the old albums',
    slideshow,
    30,
    'Medium',
    'Grandpa’s albums are in Priya’s attic.',
    theo,
  )
  task('Pick the music', slideshow, 40, 'Low', 'Songs Grandpa danced to.', ray)

  /* ---------- Ideas ---------- */
  const idea = (
    title: string,
    summary: string,
    stage: string,
    details: Parameters<typeof k.bullets>,
  ) => {
    const i = make('idea', title, summary)
    set(i, 'stage', stage)
    set(i, 'body', k.bullets(...details))
    return i
  }
  const recipes = idea('A book of family recipes', 'Everyone sends their best recipe.', 'Ready', [
    'Grandma Ruth’s peach cobbler has to be first',
    ['Ask each branch for three recipes', ['With a photo', 'With a story about it']],
  ])
  link(recipes, cookbook, 'became')
  const tshirts = idea('Matching T-shirts', 'One colour per family branch.', 'Exploring', [
    'Would anyone actually wear them?',
    ['Cost: about £8 each for 60', ['Ask June’s friend who does printing']],
  ])
  idea('A time capsule', 'Everyone adds something; open it at the 100th.', 'Spark', [
    'Letters to whoever’s here in ten years',
    'Where would we keep it?',
  ])
  idea('Hire a band', 'Live music for Saturday night.', 'Parked', [
    'Too expensive this year',
    'Maybe for Grandpa’s 100th',
  ])
  const quiz = idea(
    'Family quiz night',
    'Teams by branch, questions about the family.',
    'Exploring',
    [
      'Rounds: baby photos, who said it, family geography',
      [`Ask ${m(ray)} for stories nobody knows`, ['Record them for the slideshow too']],
    ],
  )
  link(quiz, weekend, 'part of')
  tags(tshirts, ['maybe'])

  /* ---------- Notes ---------- */
  const kick = make('note', 'Kick-off call', 'The first planning call, with all four branches.')
  set(
    kick,
    'body',
    k.bullets(
      [
        `${m(weekend)}: dates agreed`,
        ['Friday to Sunday, at Lake Wren Camp', 'Grandpa’s birthday is the Saturday'],
      ],
      [`${m(maya)} will lead food`, ['Barbecue Saturday, brunch Sunday']],
      `${m(theo)} will do a slideshow — after exams`,
      [`New idea: ${m(recipes)}`, ['Everyone loved it — it’s a project now']],
      'Next call in two weeks',
    ),
  )
  const menu = make('note', 'Saturday menu', 'What we’re feeding sixty people.')
  set(
    menu,
    'body',
    k.bullets(
      ['Barbecue', ['Burgers and sausages', 'Halloumi and vegetable skewers', 'Corn on the cob']],
      ['Sides', ['Potato salad (Aunt Bea’s)', 'Green salad', 'Bread rolls']],
      ['Pudding', ['Birthday cake', 'Peach cobbler', 'Ice cream for the kids']],
    ),
  )
  const packing = make('note', 'Packing list', 'What the organisers bring.')
  set(
    packing,
    'body',
    k.bullets(
      ['For the party', ['Bunting', 'Candles (a 9 and a 0)', 'Extension leads for the slideshow']],
      ['First aid', ['Plasters', 'Sun cream', 'Midge spray — the lake is famous for them']],
    ),
  )
  tags(menu, ['food'])

  /* ---------- Writing for each project ---------- */
  const weekendId = entryProjectOf(k.doc, weekend.id)!.id
  const cookId = entryProjectOf(k.doc, cookbook.id)!.id
  const slideId = entryProjectOf(k.doc, slideshow.id)!.id
  const saveId = entryProjectOf(k.doc, saveDate.id)!.id

  const c1 = id()
  const c2 = id()
  const invite = k.write(
    'Invitation letter',
    'business',
    { projectId: weekendId },
    body(
      para('Dear Hollises, near and far,'),
      para(
        'Grandpa Ray turns ninety this summer, and ',
        commented('we’d love every one of you there to celebrate', c1),
        '. Join us at Lake Wren Camp for a long weekend: arrive Friday, party Saturday, brunch and goodbyes on Sunday.',
      ),
      para(
        'Cabins sleep four to six. ',
        commented('The camp needs numbers soon', c2),
        ', so please reply to ',
        { type: 'mention', attrs: { id: june.id, label: june.title } },
        ' with how many of you are coming.',
      ),
      para('With love,'),
      para('June'),
    ),
    { status: 'done', tags: ['send'] },
  )
  k.comment(
    invite,
    c1,
    'Lovely. Should we say “bring photos” here too?',
    'we’d love every one of you there to celebrate',
    ['Yes — and old letters, for the slideshow.'],
  )
  k.comment(invite, c2, 'Put the actual date: two weeks before.', 'The camp needs numbers soon')
  k.version(
    invite,
    5,
    body(para('Dear all, Grandpa turns 90. Reunion at Lake Wren Camp. Please reply to June.')),
    'First draft',
  )
  k.write(
    'Welcome speech',
    'custom',
    { projectId: weekendId },
    body(
      heading('Welcome, everyone', 1),
      para(
        'Ninety years ago, in a farmhouse with no electricity, Raymond Hollis was born — and as far as we can tell he’s been telling jokes ever since.',
      ),
      para('Look around this room. Every one of us is here because of him.'),
      list([['Thank the camp'], ['Thank Maya for the food'], ['Raise a glass to Grandpa']], true),
    ),
    { status: 'revising', goal: 400 },
  )
  const recipesFolder = k.folder('Recipes', cookId)
  k.write(
    'Grandma Ruth’s peach cobbler',
    'notes',
    { projectId: cookId, parentId: recipesFolder.id },
    body(
      heading('Grandma Ruth’s peach cobbler', 1),
      para(
        { type: 'text', text: 'Serves 8. ', marks: [{ type: 'italic' }] },
        'From Ruth’s handwritten card, kept in the flour tin.',
      ),
      heading('You need', 3),
      list([
        ['6 ripe peaches, sliced'],
        ['1 cup sugar'],
        ['1 cup flour'],
        ['1 cup milk'],
        ['½ cup butter, melted'],
      ]),
      heading('Method', 3),
      list(
        [
          ['Melt the butter in the dish in a hot oven.'],
          ['Whisk flour, sugar and milk; pour over the butter. Don’t stir.'],
          ['Scatter the peaches on top. Bake 45 minutes until golden.'],
        ],
        true,
      ),
      heading('The story', 3),
      para(
        'Ruth made this every summer the peaches came in. Grandpa still asks for it on his birthday.',
      ),
    ),
    { status: 'done', favorite: true, tags: ['recipe', 'pudding'] },
  )
  k.write(
    'Aunt Bea’s potato salad',
    'notes',
    { projectId: cookId, parentId: recipesFolder.id },
    body(
      heading('Aunt Bea’s potato salad', 1),
      list([
        ['New potatoes'],
        ['Spring onions'],
        ['Mayonnaise and a spoon of mustard'],
        ['Lots of black pepper'],
      ]),
      para('Bea says the secret is dressing the potatoes while they’re warm.'),
    ),
    { status: 'draft', tags: ['recipe'] },
  )
  k.write(
    'Slideshow running order',
    'notes',
    { projectId: slideId },
    body(
      heading('Running order', 1),
      list(
        [
          ['1930s — the farm'],
          ['1950s — the navy, and meeting Ruth'],
          ['1970s — the shop'],
          ['Now — all of us'],
        ],
        true,
      ),
    ),
    { status: 'draft' },
  )
  k.write(
    'Save-the-date wording',
    'notes',
    { projectId: saveId },
    body(
      heading('Save the date!', 1),
      para('Grandpa Ray turns 90 — come and celebrate at Lake Wren Camp. Details to follow.'),
    ),
    { status: 'done' },
  )
  k.write(
    'Recipe card',
    'notes',
    { template: true },
    body(
      heading('Recipe name', 1),
      para(bold('From: ')),
      para(bold('Serves: ')),
      heading('You need', 3),
      heading('Method', 3),
      heading('The story', 3),
    ),
  )
  k.apply(setProjectTarget(k.doc, cookId, { wordTarget: 9000 }, ctx))
  k.writingLog([0, 250, 0, 400, 180, 0, 0, 320, 0, 210, 150, 0, 380, 260], 200)

  /* ---------- Maps ---------- */
  // A brainstorm that branches from a centre.
  const brain = createMap(k.doc, { title: 'Weekend brainstorm', style: 'branches' }, ctx)
  k.apply(brain.patches)
  const centre = brain.centre!
  k.apply([
    {
      table: 'mapNodes',
      id: centre.id,
      before: k.doc.mapNodes[centre.id]!,
      after: { ...k.doc.mapNodes[centre.id]!, entityId: weekend.id },
    },
  ])
  const branch = (
    parentId: ID,
    text: string,
    entityId?: ID,
    color?: Parameters<typeof addNode>[1]['color'],
  ) => {
    const r = addNode(
      k.doc,
      {
        mapId: brain.map.id,
        parentId,
        text,
        ...(entityId ? { entityId } : {}),
        ...(color ? { color } : {}),
      },
      ctx,
    )
    k.apply(r.patches)
    return r.node
  }
  const kids = branch(centre.id, 'For the kids', undefined, 'amber')
  branch(kids.id, 'Treasure hunt round the lake')
  branch(kids.id, 'Face painting')
  const grown = branch(centre.id, 'For everyone', undefined, 'green')
  branch(grown.id, '', quiz.id)
  branch(grown.id, 'Boat trip on Sunday morning')
  const keep = branch(centre.id, 'Keepsakes', undefined, 'violet')
  branch(keep.id, '', cookbook.id)
  branch(keep.id, '', slideshow.id)
  branch(keep.id, 'Group photo on the jetty')

  // A whiteboard: Saturday's schedule, cards placed by hand.
  const board = createMap(k.doc, { title: 'Saturday schedule', style: 'whiteboard' }, ctx)
  k.apply(board.patches)
  const card = (
    text: string,
    x: number,
    y: number,
    color: Parameters<typeof addNode>[1]['color'],
    entityId?: ID,
  ) => {
    const r = addNode(
      k.doc,
      { mapId: board.map.id, text, x, y, color, ...(entityId ? { entityId } : {}) },
      ctx,
    )
    k.apply(r.patches)
    return r.node
  }
  const t1 = card('10:00 — Treasure hunt', 0, 0, 'amber')
  const t2 = card('12:30 — Barbecue lunch', 320, 0, 'green')
  const t3 = card('15:00 — Group photo on the jetty', 640, 0, 'blue')
  const t4 = card('19:00 — Cake and speeches', 960, 0, 'rose')
  const t5 = card('20:00 — Slideshow', 1280, 0, 'violet')
  card('', 320, 180, 'green', maya.id)
  card('', 1280, 180, 'violet', theo.id)
  card('Rain plan: everything moves into the main hall', 640, 220, 'amber')
  for (const [a, b] of [
    [t1, t2],
    [t2, t3],
    [t3, t4],
    [t4, t5],
  ] as const)
    k.apply(connectNodes(k.doc, a.id, b.id, ctx, 'then').patches)

  // A drawn map of the campsite.
  const camp = createAtlas(k.doc, { title: 'Lake Wren Camp', look: 'illustrated' }, ctx)
  k.apply(camp.patches)
  const L = (name: string) => layerOf(k.doc, camp.map.id, name)
  const items: Placed[] = [
    {
      kind: 'area',
      asset: 'area:lake',
      layer: L('Geography'),
      points: [
        [620, 380],
        [980, 330],
        [1100, 560],
        [900, 760],
        [640, 700],
      ],
      label: 'Lake Wren',
      color: '#2f7fc1',
      fill: '#bcd8ec',
    },
    {
      kind: 'area',
      asset: 'area:forest',
      layer: L('Geography'),
      points: [
        [-40, -40],
        [320, -60],
        [300, 140],
        [40, 180],
      ],
      label: 'Pine wood',
      color: '#2f7a4a',
      fill: '#b5d0a6',
    },
    {
      kind: 'area',
      asset: 'area:fields',
      layer: L('Geography'),
      points: [
        [80, 520],
        [420, 500],
        [440, 760],
        [60, 760],
      ],
      label: 'Games field',
      color: '#c2933a',
      fill: '#efe1b0',
    },
    {
      kind: 'path',
      asset: 'line:road',
      layer: L('Roads & paths'),
      points: [
        [-60, 360],
        [200, 330],
        [420, 370],
        [620, 420],
      ],
      label: 'Camp road',
      color: '#8f7350',
      width: 8,
      lineStyle: 'double',
    },
    {
      kind: 'path',
      asset: 'line:path',
      layer: L('Roads & paths'),
      points: [
        [300, 360],
        [330, 220],
        [460, 160],
        [560, 200],
      ],
      label: 'Cabin path',
      color: '#8a6a45',
      width: 3,
      lineStyle: 'dashed',
    },
    {
      kind: 'icon',
      asset: 'building',
      layer: L('Buildings'),
      x: 300,
      y: 430,
      size: 64,
      color: '#8a5fb0',
      label: 'Main hall',
    },
    {
      kind: 'icon',
      asset: 'house',
      layer: L('Buildings'),
      x: 420,
      y: 140,
      size: 44,
      color: '#b8693a',
      label: 'Cabins 1–4',
    },
    {
      kind: 'icon',
      asset: 'house',
      layer: L('Buildings'),
      x: 560,
      y: 150,
      size: 44,
      color: '#b8693a',
      label: 'Cabins 5–8',
    },
    {
      kind: 'icon',
      asset: 'dock',
      layer: L('Buildings'),
      x: 660,
      y: 470,
      size: 44,
      color: '#2f7fc1',
      label: 'Jetty',
    },
    {
      kind: 'icon',
      asset: 'camp',
      layer: L('Buildings'),
      x: 180,
      y: 640,
      size: 44,
      color: '#b8693a',
      label: 'Fire pit',
    },
    {
      kind: 'icon',
      asset: 'star',
      layer: L('Notes'),
      x: 640,
      y: 420,
      size: 32,
      color: '#b8902a',
      label: 'Group photo here',
    },
    { kind: 'entry', entity: weekend, layer: L('Places'), x: 300, y: 520, size: 56 },
    { kind: 'entry', entity: dale, layer: L('Characters'), x: 160, y: 380, size: 44 },
    { kind: 'text', layer: L('Notes'), x: 860, y: 140, label: 'Car park →', size: 24 },
  ]
  k.apply(atlasItem.add(k.doc, camp.map.id, items, ctx))
  k.apply(
    atlasItem.describe(k.doc, camp.map.id, 'Where everything is. Cabins sleep four to six.', ctx),
  )

  /* ---------- Cover ---------- */
  k.apply(
    ops.updateSpace(
      k.doc.space,
      {
        coverImageId: pic(
          landscape({
            seed: 131,
            sky: ['#f7c59f', '#fde8c9'],
            bands: ['#9ab88a', '#6f9a6a', '#4f7a55'],
            orb: { color: '#fff1c9', x: 0.2, y: 0.32, r: 60 },
          }),
          1200,
          700,
        ),
      },
      ctx,
    ),
  )

  return k.finish()
}
