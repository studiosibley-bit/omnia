/**
 * "Lighthouses (example)" (D101): research with everything filled in.
 * Topics inside topics, each with a summary and open questions; sources with
 * authors, links, dates and key points; notes that mention them; an essay
 * that cites its sources in footnotes (so each source lists where it's
 * used); a timeline document, a visit journal with comments and an earlier
 * version, and a template; a whiteboard of how it fits together, a
 * brainstorm of questions, and a map of the lights.
 */
import { atlasItem, layerOf, type Placed } from './atlasKit'
import { landscape } from './art'
import {
  body,
  bold,
  cite,
  commented,
  heading,
  list,
  mention,
  para,
  quote,
  startExample,
  type ExampleResult,
} from './kit'
import { createAtlas } from '../atlas'
import { addNode, connectNodes, createMap } from '../maps'
import type { Entity, ID } from '../model/types'
import * as ops from '../ops'
import type { OpContext } from '../ops'

export function buildResearchExample(ctx: OpContext): ExampleResult {
  const k = startExample(
    {
      title: 'Lighthouses (example)',
      kind: 'research',
      description:
        'Research with every part of Omnia filled in — topics, sources, notes, maps and writing that cites its sources. Look around, change anything, or delete it when you’re done.',
    },
    ctx,
  )
  const { make, fill, tags, link, refLink, m } = k
  const id = () => ctx.newId()

  /* ---------- Topics, inside each other ---------- */
  const topic = (title: string, summary: string, longer: string, open: string, parent?: Entity) => {
    const t = make('topic', title, summary)
    if (parent) refLink(t, 'partOf', parent)
    fill(t, { Summary: longer, 'Open questions': open })
    return t
  }
  const lights = topic(
    'Lighthouses',
    'Towers that warn ships away from danger, and guide them home.',
    'For over two thousand years — since the Pharos of Alexandria — coasts have marked their dangers with fire on a tower. This research follows how the light was made, who kept it, and a few famous towers.',
    'Why did so many countries hand their lights to a single national body?',
  )
  const optics = topic(
    'How the light works',
    'Getting a small flame seen twenty miles out to sea.',
    'A bare flame is lost a few miles out. The trick is gathering its light into a beam: first with mirrors, then with lenses.',
    'How far could an oil lamp be seen with and without a lens?',
    lights,
  )
  const lenses = topic(
    'Fresnel lenses',
    'Rings of glass prisms that bend light into one beam.',
    'Augustin-Jean Fresnel’s lens is built from rings of prisms instead of one thick piece of glass, so it is far lighter and lets through far more light. Lenses come in “orders” by size; first-order lenses are the largest.',
    'How were the prisms ground so precisely in the 1820s?',
    optics,
  )
  const fuel = topic(
    'Lamps and fuel',
    'From candles and whale oil to electricity.',
    'Lights burned candles, then whale oil, colza (rapeseed) oil and paraffin, before electricity. Each change made the light brighter and the keeper’s work different.',
    'When did the last oil-lit lighthouse go electric?',
    optics,
  )
  const keepers = topic(
    'Keepers’ lives',
    'The people who kept the lights burning, night after night.',
    'Keepers trimmed wicks, wound clockwork, cleaned lenses and logged the weather — often for weeks at a time on a rock with two colleagues. Most lights were automated by the end of the twentieth century.',
    'What did keepers do with the long quiet hours?',
    lights,
  )
  const famous = topic(
    'Famous lights',
    'A few towers with stories worth knowing.',
    'Some lighthouses are famous for how they were built, some for what happened there.',
    'Which lights are still working today, and which are museums?',
    lights,
  )
  tags(lenses, ['science'])
  tags(keepers, ['people'])

  /* ---------- Sources ---------- */
  const source = (
    title: string,
    summary: string,
    author: string,
    date: ReturnType<typeof k.day>,
    points: string,
    url: string,
  ) => {
    const s = make('source', title, summary)
    fill(s, { author, link: url, Date: date, 'Key points': points })
    return s
  }
  const wikiFresnel = source(
    'Fresnel lens',
    'An encyclopedia article on the lens and its history.',
    'Wikipedia contributors',
    k.day(-21),
    'Invented by Augustin-Jean Fresnel; first used in a lighthouse at Cordouan, France, in 1823. Lenses are classed in “orders” by size.',
    'https://en.wikipedia.org/wiki/Fresnel_lens',
  )
  const stevensons = source(
    'The Lighthouse Stevensons',
    'A history of the family who built Scotland’s lighthouses.',
    'Bella Bathurst',
    { label: '1999', sort: 1999 },
    'Four generations of Stevensons built most of Scotland’s lights. Robert Stevenson’s Bell Rock, finished in 1810, stands on a reef covered by the sea at high tide.',
    'https://en.wikipedia.org/wiki/Bell_Rock_Lighthouse',
  )
  const eddystone = source(
    'Eddystone Lighthouse',
    'An encyclopedia article on the four towers on the Eddystone rocks.',
    'Wikipedia contributors',
    k.day(-18),
    'The first tower was swept away in the Great Storm of 1703. John Smeaton’s granite tower of 1759 set the pattern for later rock lighthouses, and its top now stands on Plymouth Hoe.',
    'https://en.wikipedia.org/wiki/Eddystone_Lighthouse',
  )
  const darling = source(
    'Grace Darling',
    'An encyclopedia article on the keeper’s daughter.',
    'Wikipedia contributors',
    k.day(-12),
    'In September 1838 Grace Darling and her father, keeper of the Longstone light, rowed out in a storm to rescue survivors of the wrecked steamship Forfarshire.',
    'https://en.wikipedia.org/wiki/Grace_Darling',
  )
  const interview = source(
    'Talk with a former keeper',
    'My notes from a talk at the harbour museum.',
    'Harbour museum talk (my notes)',
    k.day(-6),
    'Three keepers to a rock light, four weeks on and four off. The worst job was carrying fuel up the stairs; the best was the quiet.',
    'https://example.com/harbour-museum-talks',
  )
  link(wikiFresnel, lenses, 'about')
  link(stevensons, famous, 'about')
  link(stevensons, keepers, 'about')
  link(eddystone, famous, 'about')
  link(darling, keepers, 'about')
  link(interview, keepers, 'about')
  link(interview, fuel, 'about')
  tags(interview, ['my notes'])

  /* ---------- Notes ---------- */
  const reading = make('note', 'Reading notes: the Stevensons', 'What I took from the book.')
  k.set(
    reading,
    'body',
    k.bullets(
      [
        `${m(stevensons)}`,
        [
          'Robert Stevenson built the Bell Rock, 1807–1810',
          'His grandson was Robert Louis Stevenson, the writer',
        ],
      ],
      [
        'Building on a reef',
        ['Work only at low tide', 'Each granite block cut to lock into the next'],
      ],
      `Compare with Smeaton’s tower — see ${m(eddystone)}`,
    ),
  )
  const questions = make('note', 'Questions to chase', 'Things I still don’t know.')
  k.set(
    questions,
    'body',
    k.bullets(
      `How bright is a first-order lens? (${m(lenses)})`,
      [`What did keepers eat on a rock light?`, [`Ask at the next museum talk — ${m(interview)}`]],
      `Did ${m(darling)} keep the light after her father?`,
    ),
  )
  const visit = make('note', 'Museum visit', 'A morning at the harbour museum.')
  k.set(
    visit,
    'body',
    k.bullets(
      [
        'Saw a real lens prism, the size of my arm',
        ['Heavier than it looks', 'Every edge polished by hand'],
      ],
      `The keeper’s logbook on display: weather every four hours`,
    ),
  )
  tags(questions, ['to do'])

  /* ---------- Writing ---------- */
  const c = (e: Entity) => cite(k.doc.entities[e.id]!)
  const essayFolder = k.folder('Essays', null)
  k.write(
    'Seen from twenty miles away',
    'essay',
    { parentId: essayFolder.id },
    body(
      heading('Seen from twenty miles away', 1),
      para(
        'A candle in a window is lost after a mile or two. A lighthouse can be seen from twenty miles out — and for most of history the light inside was not much more than a very good lamp.',
      ),
      heading('Gathering the light'),
      para(
        'The breakthrough came in the 1820s, when Augustin-Jean Fresnel built a lens out of rings of glass prisms. Lighter and clearer than a solid lens, it bent the lamp’s light into a single beam; the first went into the tower at Cordouan in 1823',
        c(wikiFresnel),
        '.',
      ),
      heading('Building on the rock'),
      para(
        'The towers had to survive the sea as well. The first lighthouse on the Eddystone rocks was swept away in the Great Storm of 1703; John Smeaton’s granite tower of 1759 showed how to build one that lasted',
        c(eddystone),
        '. Half a century later Robert Stevenson raised the Bell Rock on a reef that the tide covers twice a day',
        c(stevensons),
        '.',
      ),
      heading('Keeping it lit'),
      para(
        'None of it worked without the keepers. When the steamship Forfarshire was wrecked in 1838, it was the keeper of the Longstone light and his daughter Grace who rowed out to the survivors',
        c(darling),
        '.',
      ),
      quote(para('“The best was the quiet.” — a former keeper', c(interview))),
      para('See also ', mention(lenses), ', ', mention(fuel), ' and ', mention(keepers), '.'),
    ),
    { status: 'revising', goal: 1500, tags: ['essay'], favorite: true },
  )
  k.write(
    'Timeline of lamps and fuel',
    'research',
    {},
    body(
      heading('Timeline of lamps and fuel', 1),
      list(
        [
          [bold('Ancient times: '), 'open fires on towers, like the Pharos of Alexandria'],
          [bold('1700s: '), 'candles, then oil lamps with mirrors behind them'],
          [bold('1820s: '), 'Fresnel lenses — the same lamp, seen much farther'],
          [bold('1800s: '), 'whale oil, then colza (rapeseed) oil, then paraffin'],
          [bold('1900s: '), 'electric lamps; later, automatic lights with no keeper'],
        ],
        true,
      ),
    ),
    { status: 'draft', tags: ['timeline'] },
  )
  const c1 = id()
  const c2 = id()
  const journal = k.write(
    'Field trip journal',
    'journal',
    {},
    body(
      heading('Saturday at the harbour museum', 2),
      para(
        'The lens was the thing. ',
        commented('A tower of glass rings taller than me', c1),
        ', and in the middle, a lamp no bigger than a teapot.',
      ),
      para(
        'The talk was by a man who kept rock lights for twenty years. ',
        commented('He said the worst job was carrying the fuel up', c2),
        ' — two hundred steps, twice a day.',
      ),
    ),
    { tags: ['visit'] },
  )
  k.comment(
    journal,
    c1,
    'Find out which order of lens this was.',
    'A tower of glass rings taller than me',
    ['The label said first order — the biggest.'],
  )
  k.comment(
    journal,
    c2,
    'Good quote for the essay.',
    'He said the worst job was carrying the fuel up',
  )
  k.version(
    journal,
    4,
    body(para('Went to the museum. Saw a lens. Talk by a former keeper.')),
    'Notes on the bus',
  )
  k.write(
    'Source summary',
    'research',
    { template: true },
    body(
      heading('Source title', 1),
      para(bold('Author and date: ')),
      para(bold('Where I found it: ')),
      para(bold('The main point, in one sentence: ')),
      para(bold('Quotes worth keeping: ')),
      para(bold('What it doesn’t answer: ')),
    ),
  )
  k.writingLog([300, 0, 0, 520, 410, 0, 260, 0, 380, 0, 0, 640, 300, 450], 300)

  /* ---------- Maps ---------- */
  // A whiteboard of how it fits together.
  const board = createMap(k.doc, { title: 'How it fits together', style: 'whiteboard' }, ctx)
  k.apply(board.patches)
  const card = (
    entity: Entity,
    x: number,
    y: number,
    color: Parameters<typeof addNode>[1]['color'],
  ) => {
    const r = addNode(
      k.doc,
      { mapId: board.map.id, entityId: entity.id, text: '', x, y, color },
      ctx,
    )
    k.apply(r.patches)
    return r.node
  }
  const nLights = card(lights, 600, 0, 'teal')
  const nOptics = card(optics, 200, 220, 'teal')
  const nKeepers = card(keepers, 600, 220, 'teal')
  const nFamous = card(famous, 1000, 220, 'teal')
  const nFresnel = card(wikiFresnel, 200, 440, 'blue')
  const nDarling = card(darling, 600, 440, 'blue')
  const nEddy = card(eddystone, 1000, 440, 'blue')
  const hunch = addNode(
    k.doc,
    {
      mapId: board.map.id,
      text: 'Hunch: better lenses meant fewer, taller towers?',
      x: 200,
      y: 640,
      color: 'amber',
    },
    ctx,
  )
  k.apply(hunch.patches)
  for (const [a, b, label] of [
    [nLights, nOptics, 'how'],
    [nLights, nKeepers, 'who'],
    [nLights, nFamous, 'where'],
    [nFresnel, hunch.node, 'suggests'],
  ] as const)
    k.apply(connectNodes(k.doc, a.id, b.id, ctx, label).patches)
  void nDarling
  void nEddy

  // A brainstorm of questions, branching from a centre.
  const brain = createMap(k.doc, { title: 'Questions', style: 'branches' }, ctx)
  k.apply(brain.patches)
  const centre = brain.centre!
  k.apply([
    {
      table: 'mapNodes',
      id: centre.id,
      before: k.doc.mapNodes[centre.id]!,
      after: { ...k.doc.mapNodes[centre.id]!, text: 'What I want to find out' },
    },
  ])
  const branch = (
    parentId: ID,
    text: string,
    color?: Parameters<typeof addNode>[1]['color'],
    entityId?: ID,
  ) => {
    const r = addNode(
      k.doc,
      {
        mapId: brain.map.id,
        parentId,
        text,
        ...(color ? { color } : {}),
        ...(entityId ? { entityId } : {}),
      },
      ctx,
    )
    k.apply(r.patches)
    return r.node
  }
  const q1 = branch(centre.id, 'The light', 'blue')
  branch(q1.id, 'How far does each lens order reach?')
  branch(q1.id, '', undefined, fuel.id)
  const q2 = branch(centre.id, 'The people', 'rose')
  branch(q2.id, 'Were there many women keepers?')
  branch(q2.id, '', undefined, darling.id)
  const q3 = branch(centre.id, 'The towers', 'green')
  branch(q3.id, 'How do you build on a rock under water?')

  // A map of the lights in this research.
  const atlas = createAtlas(k.doc, { title: 'Lights in this research', look: 'minimal' }, ctx)
  k.apply(atlas.patches)
  const L = (name: string) => layerOf(k.doc, atlas.map.id, name)
  // Roughly where they are: x from longitude, y from latitude.
  const at = (lat: number, lon: number) => ({
    x: Math.round((lon + 7) * 75),
    y: Math.round((59 - lat) * 120),
  })
  const bellRock = at(56.43, -2.39)
  const eddy = at(50.18, -4.27)
  const longstone = at(55.64, -1.61)
  const cordouan = at(45.59, -1.17)
  const shape = (pts: Array<[number, number]>): Array<[number, number]> =>
    pts.map(([lat, lon]) => {
      const p = at(lat, lon)
      return [p.x, p.y]
    })
  // Rough coastlines, enough to tell where things are.
  const britain = shape([
    [58.6, -5.0],
    [58.6, -3.0],
    [57.7, -1.8],
    [56.0, -2.6],
    [55.0, -1.4],
    [53.6, 0.1],
    [52.9, 1.7],
    [51.4, 1.4],
    [50.8, 0.3],
    [50.6, -2.0],
    [50.3, -3.6],
    [50.1, -5.7],
    [51.6, -5.1],
    [52.5, -4.1],
    [53.4, -4.5],
    [54.6, -3.6],
    [55.7, -4.9],
    [57.0, -5.8],
  ])
  const france = shape([
    [51.0, 1.6],
    [50.0, 1.5],
    [49.4, 0.1],
    [49.6, -1.3],
    [48.6, -1.6],
    [48.7, -4.6],
    [47.8, -4.3],
    [47.2, -2.2],
    [46.2, -1.2],
    [45.6, -1.1],
    [44.6, -1.25],
    [43.4, -1.6],
    [43.3, 3.0],
    [51.0, 3.0],
  ])
  const items: Placed[] = [
    {
      kind: 'area',
      asset: 'area:sea',
      layer: L('Geography'),
      points: [
        [-60, -60],
        [840, -60],
        [840, 2000],
        [-60, 2000],
      ],
      color: '#5f8fb3',
      fill: '#cfe0ec',
      smooth: false,
    },
    {
      kind: 'area',
      asset: 'area:land',
      layer: L('Geography'),
      points: britain,
      label: 'Britain',
      color: '#8a7553',
      fill: '#eee6cf',
      smooth: false,
    },
    {
      kind: 'area',
      asset: 'area:land',
      layer: L('Geography'),
      points: france,
      label: 'France',
      color: '#8a7553',
      fill: '#eee6cf',
      smooth: false,
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: L('Buildings'),
      ...bellRock,
      size: 44,
      color: '#c0392b',
      label: 'Bell Rock',
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: L('Buildings'),
      ...eddy,
      size: 44,
      color: '#c0392b',
      label: 'Eddystone',
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: L('Buildings'),
      ...longstone,
      size: 44,
      color: '#c0392b',
      label: 'Longstone',
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: L('Buildings'),
      ...cordouan,
      size: 44,
      color: '#c0392b',
      label: 'Cordouan',
    },
    {
      kind: 'entry',
      entity: stevensons,
      layer: L('Notes'),
      x: bellRock.x + 150,
      y: bellRock.y - 60,
      size: 44,
    },
    {
      kind: 'entry',
      entity: darling,
      layer: L('Notes'),
      x: longstone.x + 150,
      y: longstone.y + 60,
      size: 44,
    },
    { kind: 'entry', entity: eddystone, layer: L('Notes'), x: eddy.x, y: eddy.y + 150, size: 44 },
    {
      kind: 'entry',
      entity: wikiFresnel,
      layer: L('Notes'),
      x: cordouan.x - 200,
      y: cordouan.y,
      size: 44,
    },
  ]
  k.apply(atlasItem.add(k.doc, atlas.map.id, items, ctx))
  k.apply(
    atlasItem.describe(
      k.doc,
      atlas.map.id,
      'Roughly where each light in this research stands.',
      ctx,
    ),
  )

  /* ---------- Cover ---------- */
  k.apply(
    ops.updateSpace(
      k.doc.space,
      {
        coverImageId: k.picture(
          landscape({
            seed: 201,
            sky: ['#7fb2d9', '#e9f1f6'],
            bands: ['#5b8fb0', '#3f7396', '#2b5a7a'],
            lighthouse: { x: 0.68 },
            orb: { color: '#fffbe8', x: 0.2, y: 0.25, r: 48 },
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
