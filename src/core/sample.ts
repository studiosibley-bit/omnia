/**
 * A small, complete sample world for first-time users: everything connected
 * the way a real project would be, so each tool has something to show.
 * Built entirely through ordinary operations — no special data.
 */
import { applyPatches, emptyDoc, type SpaceDoc } from './doc'
import { addNode, createMap } from './maps'
import { fromText } from './outline'
import { startPlan, updatePlan } from './plans'
import { mentionToken } from './mentions'
import type { Entity, FieldKey, FieldValue, ID, PlanNode, Space } from './model/types'
import * as ops from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'

export function buildSampleWorld(ctx: OpContext): { space: Space; patches: Patch[] } {
  const all: Patch[] = []
  const created = ops.createSpace(
    {
      title: 'The Tidelands (sample)',
      kind: 'story',
      description: 'A sample world to explore. Change anything — or delete it when you’re ready.',
    },
    ctx,
  )
  let doc: SpaceDoc = applyPatches(emptyDoc(created.space), created.patches)
  all.push(...created.patches)
  const apply = (patches: Patch[]) => {
    doc = applyPatches(doc, patches)
    all.push(...patches)
  }
  const type = (key: string) => Object.values(doc.entityTypes).find((t) => t.presetKey === key)!.id
  const make = (key: string, title: string, summary = '', containerId?: ID): Entity => {
    const r = ops.createEntity(doc, { typeId: type(key), title, summary, containerId }, ctx)
    apply(r.patches)
    return r.entity
  }
  const set = (e: Entity, key: FieldKey | string, value: FieldValue) => {
    const entity = doc.entities[e.id]!
    const f = entity.fields.find((x) => x.key === key || x.label === key)
    if (f) apply(ops.setFieldValue(doc, e.id, f.id, value, ctx))
  }
  const link = (from: Entity, to: Entity, kind: string, directed = true, notes = '') =>
    apply(ops.addLink(doc, { fromId: from.id, toId: to.id, kind, directed, notes }, ctx).patches)
  const refLink = (from: Entity, key: FieldKey, to: Entity) => {
    const f = doc.entities[from.id]!.fields.find((x) => x.key === key)!
    apply(
      ops.addLink(doc, { fromId: from.id, toId: to.id, kind: f.label, fieldId: f.id }, ctx).patches,
    )
  }
  const m = (e: Entity) => mentionToken(e.id, e.title)

  /* ---------- Places ---------- */
  const tidelands = make(
    'location',
    'The Tidelands',
    'A drowned coast of salt marsh, fog and old lights.',
  )
  const saltmere = make('location', 'Saltmere', 'The last fishing town before the marsh.')
  const light = make(
    'location',
    'The Gullet Light',
    'A lighthouse on a rock the sea is slowly taking back.',
  )
  refLink(saltmere, 'partOf', tidelands)
  refLink(light, 'partOf', saltmere)
  set(light, 'Atmosphere', 'Wind in every crack. The lamp hums when storms are near.')

  /* ---------- People ---------- */
  const maren = make('character', 'Maren Ashvale', '“Someone has to keep the light.”')
  set(maren, 'role', 'Protagonist')
  set(maren, 'Age', '41')
  set(maren, 'Occupation', 'Lighthouse keeper')
  set(maren, 'status', 'Alive')
  set(
    maren,
    'Motivations',
    'To keep the light burning until she knows the drowned village is truly empty.',
  )
  apply(ops.updateEntity(doc, maren.id, { tags: ['stubborn', 'loyal', 'watchful'] }, ctx))
  const ilse = make('character', 'Ilse Ashvale', 'Left for the city; came back with questions.')
  set(ilse, 'role', 'Supporting')
  const vell = make(
    'character',
    'Captain Oren Vell',
    'Wants the light shut down — for reasons of his own.',
  )
  set(vell, 'role', 'Antagonist')
  const cassian = make('character', 'Brother Cassian', 'The last old keeper of the Order.')
  set(cassian, 'role', 'Supporting')
  link(maren, ilse, 'sibling', false)
  link(maren, vell, 'rival', false)
  link(cassian, maren, 'mentor of')
  link(maren, light, 'lives at')

  /* ---------- A group with a roster ---------- */
  const order = make(
    'organization',
    'The Order of the Lamp',
    'Keepers sworn to the lights of the coast.',
  )
  set(order, 'role', 'Order')
  refLink(order, 'leader', cassian)
  link(maren, order, 'member of', true, 'Keeper of the Gullet')
  link(ilse, order, 'member of', true, 'Lapsed novice')

  /* ---------- Lore ---------- */
  const tidefolk = make('lore', 'The Tidefolk', 'The marsh people of Saltmere.')
  set(tidefolk, 'loreKind', 'Culture')
  for (const [label, text] of [
    ['Values', 'Patience with the sea, honesty about the weather, and never wasting salt.'],
    ['Food', 'Smoked eel, samphire, black bread. Nothing caught on a new moon.'],
    ['Celebrations', 'Lantern Night: every window lit for the drowned.'],
  ] as const) {
    const r = ops.addField(doc, tidefolk.id, { label, kind: 'longText' }, ctx)
    apply(r.patches)
    apply(ops.setFieldValue(doc, tidefolk.id, r.field.id, text, ctx))
  }
  const lampcraft = make('lore', 'Lampcraft', 'How the keepers’ lamps hold back the deep.')
  set(lampcraft, 'loreKind', 'Magic or technology')
  apply(
    ops.setFieldByKey(
      doc,
      lampcraft.id,
      { key: 'body', label: 'How it works', kind: 'outline' },
      {
        nodes: fromText(
          'A lit lamp keeps the drowned from rising\n  Only while someone is awake to tend it\nEvery night of tending costs a memory\n  Small kindnesses are forgotten first\nNo lamp can be relit by the same keeper twice',
          ctx.newId,
        ),
      },
      ctx,
    ),
  )

  /* ---------- A story, and events in time ---------- */
  const story = ops.createProject(
    doc,
    {
      title: 'The Drowned Year',
      kind: 'novel',
      description: `${m(maren)} must keep ${m(light)} burning through a winter that wants it dark.`,
    },
    ctx,
  )
  apply(story.patches)
  const bell = make(
    'event',
    'The bell goes quiet',
    'The bell buoy stops ringing for the first time in forty years.',
    story.project.id,
  )
  set(bell, 'date', { label: 'Autumn, 412 AE', sort: 412 })
  const storm = make(
    'event',
    'The long storm',
    `Three days of wind. ${m(vell)}’s boat is seen near the rock.`,
    story.project.id,
  )
  set(storm, 'date', { label: 'Winter, 413 AE', sort: 413 })
  link(bell, maren, 'involves')
  link(storm, light, 'happens at')

  /* ---------- A note that ties it together ---------- */
  const note = make('note', 'Chapter one ideas')
  set(note, 'body', {
    nodes: [
      { id: ctx.newId(), text: `Open on ${m(maren)} trimming the wick at dawn`, children: [] },
      {
        id: ctx.newId(),
        text: `${m(ilse)} arrives on the supply boat`,
        children: [{ id: ctx.newId(), text: 'She hasn’t written in nine years', children: [] }],
      },
      { id: ctx.newId(), text: `Hint that ${m(cassian)} knows why the bell stopped`, children: [] },
    ],
  })

  /* ---------- A plan for the story ---------- */
  const started = startPlan(doc, story.project.id, 'three-act', ctx)
  apply(started.patches)
  {
    const plan = doc.plans[started.plan.id]!
    const scene = (text: string, extra: Partial<PlanNode> = {}): PlanNode => ({
      id: ctx.newId(),
      kind: 'scene',
      text,
      children: [],
      ...extra,
    })
    const bellThread = ctx.newId()
    const dawn = scene(`${m(maren)} trims the wick at dawn`, {
      povId: maren.id,
      placeId: light.id,
      status: 'drafted',
      summary: 'Routine, solitude, the hum of the lamp. Establish the cost of keeping it.',
    })
    const quiet = scene('The bell goes quiet', {
      povId: maren.id,
      threads: [bellThread],
      summary: 'For the first time in forty years, the bell buoy stops ringing.',
    })
    const arrives = scene(`${m(ilse)} arrives on the supply boat`, {
      povId: maren.id,
      placeId: saltmere.id,
      cast: [ilse.id],
    })
    const storm = scene(`Three days of wind; ${m(vell)}’s boat near the rock`, {
      threads: [bellThread],
      cast: [vell.id],
    })
    const truth = scene(`${m(cassian)} tells her what the lamps really cost`, {
      threads: [bellThread],
      cast: [cassian.id],
    })
    const [act1, act2, act3] = plan.outline.nodes
    const fill = (node: PlanNode | undefined, beat: number, scenes: PlanNode[]): PlanNode =>
      ({
        ...node!,
        children: node!.children.map((b, i) => (i === beat ? { ...b, children: scenes } : b)),
      }) as PlanNode
    apply(
      updatePlan(
        doc,
        plan.id,
        {
          premise:
            'What if keeping a light burning cost you your memories, one kindness at a time?',
          outline: {
            nodes: [
              fill(fill(act1, 0, [dawn]), 1, [quiet, arrives]),
              fill(act2, 1, [storm]),
              fill(act3, 0, [truth]),
            ],
          },
          threads: [{ id: bellThread, name: 'Why the bell stopped', color: 'rose' }],
          clues: [
            {
              id: ctx.newId(),
              text: 'The buoy’s chain was cut, not worn',
              plantedIn: quiet.id,
              revealedIn: truth.id,
            },
            {
              id: ctx.newId(),
              text: 'Vell knows the old keepers’ names',
              plantedIn: storm.id,
              revealedIn: null,
            },
          ],
          arcs: [
            {
              id: ctx.newId(),
              entityId: maren.id,
              start: 'Keeps everyone out; the light is all she trusts',
              end: '',
              moments: [{ id: ctx.newId(), sceneId: arrives.id, text: 'Lets Ilse stay the night' }],
            },
          ],
        },
        ctx,
      ),
    )
  }

  /* ---------- A map of the story ---------- */
  const made = createMap(doc, { title: 'Story map', style: 'branches' }, ctx)
  apply(made.patches)
  const card = (parentId: ID, input: { text?: string; entityId?: ID; side?: 'left' | 'right' }) => {
    const r = addNode(doc, { mapId: made.map.id, parentId, ...input }, ctx)
    apply(r.patches)
    return r.node.id
  }
  const centre = made.centre!.id
  const marenCard = card(centre, { entityId: maren.id, side: 'right' })
  card(marenCard, { text: 'Keeps the light, whatever it costs' })
  card(marenCard, { text: 'Forgetting small kindnesses' })
  const mysteries = card(centre, { text: 'Mysteries', side: 'right' })
  card(mysteries, { text: 'Why did the bell stop?' })
  card(mysteries, { text: 'What does Vell want with the rock?' })
  card(centre, { entityId: vell.id, side: 'left' })
  const ilseCard = card(centre, { entityId: ilse.id, side: 'left' })
  card(ilseCard, { text: 'Nine years of silence' })

  return { space: created.space, patches: all }
}
