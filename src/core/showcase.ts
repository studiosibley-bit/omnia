/**
 * The full example story (D55): one story with every planner tool filled in,
 * so you can see how it all fits together — a world of people, places, a
 * group, lore, events and a note; a story with a premise, synopsis, genre,
 * themes and conflict; three acts, nine chapters and eighteen scenes with
 * summaries, purposes, conflicts, times (with a flashback and scenes at the
 * same time), points of view, places and casts; three subplots, four clues,
 * three character arcs with their journeys, connections between parts, the
 * story's own fields, drafted prose with earlier versions, a word goal, and a
 * plot board with what-ifs.
 *
 * Two things are left on purpose for the continuity checks to find: one clue
 * that's never paid off, and a cousin who's in two places on the same night.
 *
 * Built entirely through ordinary operations — no special data.
 */
import { liftDrafts } from './manuscript'
import { applyPatches, emptyDoc, type SpaceDoc } from './doc'
import { addNode, connectNodes, nodesOf } from './maps'
import { mentionToken } from './mentions'
import type {
  ArcMoment,
  DocRevision,
  DraftRevision,
  Entity,
  FieldKey,
  FieldValue,
  ID,
  PlanLink,
  PlanNode,
  Space,
} from './model/types'
import { fromText } from './outline'
import * as ops from './ops'
import type { OpContext } from './ops'
import type { Patch } from './patch'
import { startPlan, updatePlan } from './plans'
import { startStoryMap } from './storyMap'

const DAY = 86_400_000

export function buildShowcaseWorld(ctx: OpContext): {
  space: Space
  patches: Patch[]
  /** Earlier versions of the drafted scenes, stored apart (see the workspace's putRevisions). */
  revisions: DocRevision[]
} {
  const all: Patch[] = []
  const created = ops.createSpace(
    {
      title: 'Wrenfield (full example)',
      kind: 'story',
      description:
        'A complete example story with every tool filled in. Look around, change anything, or delete it when you’re done.',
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
    const f = doc.entities[e.id]!.fields.find((x) => x.key === key || x.label === key)
    if (f) apply(ops.setFieldValue(doc, e.id, f.id, value, ctx))
  }
  const tags = (e: Entity, list: string[]) =>
    apply(ops.updateEntity(doc, e.id, { tags: list }, ctx))
  const link = (from: Entity, to: Entity, kind: string, directed = true, notes = '') =>
    apply(ops.addLink(doc, { fromId: from.id, toId: to.id, kind, directed, notes }, ctx).patches)
  const refLink = (from: Entity, key: FieldKey, to: Entity) => {
    const f = doc.entities[from.id]!.fields.find((x) => x.key === key)
    if (!f) return
    apply(
      ops.addLink(doc, { fromId: from.id, toId: to.id, kind: f.label, fieldId: f.id }, ctx).patches,
    )
  }
  const m = (e: Entity) => mentionToken(e.id, e.title)

  /* ---------- Places ---------- */
  const wrenfield = make(
    'location',
    'Wrenfield',
    'A hill town of stone walls and cider presses, three hours from anywhere.',
  )
  const orchard = make(
    'location',
    'The Glass Orchard',
    'Forty trees whose apples ripen into glass — each one holding a memory.',
  )
  const harrow = make('location', 'Harrow House', 'The keeper’s cottage at the top of the orchard.')
  const workshop = make('location', 'Quill’s Workshop', 'A glassblower’s shed that smells of ash.')
  const manor = make('location', 'Vane Manor', 'Too big for the hill, and newer than it pretends.')
  const mill = make(
    'location',
    'The Old Mill',
    'Where the town’s teenagers have always gone to talk.',
  )
  for (const p of [orchard, harrow, workshop, manor, mill]) refLink(p, 'partOf', wrenfield)
  set(
    orchard,
    'Atmosphere',
    'The leaves chime in a wind. At dusk the apples glow faintly, like lamps.',
  )
  set(harrow, 'Atmosphere', 'Low ceilings, a kitchen that is always warm, jars on every sill.')
  set(manor, 'Atmosphere', 'Cold rooms full of things in cases.')

  /* ---------- People ---------- */
  const nell = make('character', 'Nell Harrow', '“I came to sign the papers, not to stay.”')
  set(nell, 'role', 'Protagonist')
  set(nell, 'Age', '29')
  set(nell, 'Occupation', 'Archivist at a city museum')
  set(nell, 'status', 'Alive')
  set(nell, 'Motivations', 'To settle her grandmother’s estate quickly — before it can hurt.')
  tags(nell, ['guarded', 'precise', 'grieving'])

  const ottilie = make(
    'character',
    'Ottilie Harrow',
    'Keeper of the Glass Orchard for fifty years.',
  )
  set(ottilie, 'role', 'Supporting')
  set(ottilie, 'Age', '81 (at her death)')
  set(ottilie, 'Occupation', 'Orchard keeper')
  set(ottilie, 'status', 'Dead')
  tags(ottilie, ['patient', 'secretive'])

  const jonah = make('character', 'Jonah Pell', 'Nell’s oldest friend; now the town constable.')
  set(jonah, 'role', 'Love interest')
  set(jonah, 'Age', '30')
  set(jonah, 'Occupation', 'Constable')
  set(jonah, 'Motivations', 'To keep Wrenfield safe — and, quietly, to keep Nell here.')
  tags(jonah, ['steady', 'kind'])

  const marguerite = make(
    'character',
    'Marguerite Vane',
    'A collector who wants the orchard’s memories in glass cases.',
  )
  set(marguerite, 'role', 'Antagonist')
  set(marguerite, 'Age', '58')
  set(marguerite, 'Occupation', 'Collector')
  set(marguerite, 'Motivations', 'To own what Ottilie refused to sell her forty years ago.')
  tags(marguerite, ['charming', 'relentless'])

  const tobias = make('character', 'Tobias Vane', 'Marguerite’s son, who does what he’s told.')
  set(tobias, 'role', 'Supporting')
  set(tobias, 'Age', '24')
  tags(tobias, ['uneasy', 'loyal'])

  const edda = make('character', 'Edda Quill', 'The old glassblower who knows the Guild’s secrets.')
  set(edda, 'role', 'Mentor')
  set(edda, 'Age', '77')
  set(edda, 'Occupation', 'Glassblower')

  const pip = make('character', 'Pip Harrow', 'Nell’s twelve-year-old cousin, who sees everything.')
  set(pip, 'role', 'Supporting')
  set(pip, 'Age', '12')
  tags(pip, ['curious', 'brave'])

  link(nell, ottilie, 'grandchild of')
  link(nell, pip, 'cousin', false)
  link(nell, jonah, 'friend', false, 'Since they were six.')
  link(marguerite, tobias, 'parent of')
  link(edda, nell, 'mentor of')
  link(marguerite, ottilie, 'rival', false, 'An old quarrel over one apple.')
  link(nell, harrow, 'lives at')
  link(ottilie, orchard, 'keeper of')

  /* ---------- A group, lore, events and a note ---------- */
  const guild = make(
    'organization',
    'The Orchard Guild',
    'The keepers who swore to tend the glass trees.',
  )
  set(guild, 'role', 'Guild')
  refLink(guild, 'leader', edda)
  link(ottilie, guild, 'member of', true, 'Keeper, fifty years')
  link(edda, guild, 'member of', true, 'Last living member')

  const glass = make('lore', 'Glass apples', 'How the orchard keeps a town’s memories.')
  set(glass, 'loreKind', 'Magic or technology')
  apply(
    ops.setFieldByKey(
      doc,
      glass.id,
      { key: 'body', label: 'How it works', kind: 'outline' },
      {
        nodes: fromText(
          'Each autumn, one apple on each tree ripens into glass\n  It holds a memory from someone in Wrenfield\n  Hold it to your ear and you can hear it\nA cut tree’s apples go dark within a week\nOnly a keeper can graft a new tree\n  The graft needs a memory freely given',
          ctx.newId,
        ),
      },
      ctx,
    ),
  )

  const story = ops.createProject(
    doc,
    {
      title: 'The Glass Orchard',
      kind: 'novel',
      description: `When ${m(ottilie)} dies, ${m(nell)} comes home to sell ${m(orchard)} — and finds someone is stealing its trees, one memory at a time.`,
    },
    ctx,
  )
  apply(story.patches)
  const storyId = story.project.id

  const fire = make(
    'event',
    'The Wrenfield fire',
    'Half the high street burned. Ottilie gave a tree’s memories to rebuild it.',
    storyId,
  )
  set(fire, 'date', { label: '1998, autumn', sort: 1998 })
  link(fire, ottilie, 'involves')
  link(fire, wrenfield, 'happens at')
  const frost = make('event', 'The early frost', 'The night the orchard nearly dies.', storyId)
  set(frost, 'date', { label: '2018, day 11', sort: 2018 })
  link(frost, orchard, 'happens at')

  const note = make('note', 'Research: glassblowing')
  set(note, 'body', {
    nodes: [
      { id: ctx.newId(), text: 'Gather, blow, marver — the rhythm of the work', children: [] },
      {
        id: ctx.newId(),
        text: `${m(edda)}’s hands: burn scars, steady as anything`,
        children: [{ id: ctx.newId(), text: 'She hums when she works', children: [] }],
      },
      {
        id: ctx.newId(),
        text: 'Annealing: glass cooled too fast will shatter later',
        children: [],
      },
    ],
  })

  /* ---------- The plan ---------- */
  apply(startPlan(doc, storyId, 'blank', ctx).patches)
  const planId = doc.projects[storyId]!.planId!

  const mood = ctx.newId()
  const stakes = ctx.newId()
  const id = () => ctx.newId()
  const scene = (text: string, extra: Partial<PlanNode> = {}): PlanNode => ({
    id: id(),
    kind: 'scene',
    text,
    children: [],
    ...extra,
  })
  const unit = (
    kind: string,
    text: string,
    summary: string,
    children: PlanNode[],
    extra: Partial<PlanNode> = {},
  ): PlanNode => ({ id: id(), kind, text, summary, children, ...extra })

  const tStolen = id()
  const tLove = id()
  const tTobias = id()

  /* --- Act One --- */
  const s1 = scene(`${m(nell)} comes home for the funeral`, {
    when: '2018, day 1, morning',
    povId: nell.id,
    placeId: harrow.id,
    cast: [nell.id, pip.id, edda.id],
    status: 'done',
    summary: `The bus, the hill, the house that smells of her grandmother. ${m(pip)} meets her at the door.`,
    purpose: 'Establish Nell’s plan to sell and leave, and how much she’s avoiding.',
    conflict: 'Nell wants this over with; everyone in Wrenfield wants her to stay.',
    description: 'Grey October light. Jars of dried apple rings on every sill.',
    extra: { [mood]: 'Hushed, heavy', [stakes]: 'Low — for now' },
  })
  const s2 = scene('The orchard at dusk', {
    when: '2018, day 1, evening',
    povId: nell.id,
    placeId: orchard.id,
    cast: [nell.id, pip.id],
    threads: [tStolen],
    status: 'done',
    summary: 'Pip takes Nell up to the trees. Three of them are stumps, cut clean.',
    purpose: 'The inciting mystery: someone is stealing the trees.',
    conflict: 'Nell would rather not care. She does.',
    keyEvent: true,
    extra: { [mood]: 'Eerie, glowing' },
  })
  const s3 = scene(`${m(ottilie)} teaches Nell to listen`, {
    when: '1998, midsummer',
    povId: nell.id,
    placeId: orchard.id,
    cast: [ottilie.id, nell.id],
    status: 'drafted',
    summary: 'A flashback: nine-year-old Nell hears her first glass apple.',
    purpose: 'Show what the orchard meant to her before she left.',
    description: 'Warm, golden. The only scene in summer.',
    extra: { [mood]: 'Golden, tender' },
  })
  const s4 = scene(`${m(edda)}’s workshop`, {
    when: '2018, day 2, morning',
    povId: nell.id,
    placeId: workshop.id,
    cast: [nell.id, edda.id],
    threads: [tStolen],
    status: 'drafted',
    summary: 'Edda tells Nell only a keeper could have cut the trees without killing the roots.',
    purpose: 'Raise the question of who knows the grafts.',
  })
  const s5 = scene(`${m(jonah)} takes a statement`, {
    when: '2018, day 2, afternoon',
    povId: nell.id,
    placeId: harrow.id,
    cast: [nell.id, jonah.id],
    threads: [tLove],
    status: 'drafted',
    summary: 'Jonah writes down the facts and remembers exactly how she takes her tea.',
    purpose: 'Bring back the friendship — and what was never said.',
    conflict: 'Ten years of silence between them.',
  })
  const s6 = scene(`${m(marguerite)} makes an offer`, {
    when: '2018, day 3, afternoon',
    povId: nell.id,
    placeId: manor.id,
    cast: [nell.id, marguerite.id, tobias.id],
    threads: [tStolen, tTobias],
    status: 'drafted',
    summary: 'A generous price for the orchard, and a glass case already waiting.',
    purpose: 'Give Nell the easy way out.',
    conflict: 'The offer is exactly what she came for.',
    keyEvent: true,
    extra: { [stakes]: 'The orchard’s future' },
  })

  /* --- Act Two --- */
  const s7 = scene('Nell and Pip keep watch', {
    when: '2018, day 5, night',
    povId: nell.id,
    placeId: orchard.id,
    cast: [nell.id, pip.id],
    threads: [tStolen],
    summary: 'Waiting in the rows, Pip hands her a fallen apple. It speaks in Ottilie’s voice.',
    purpose: 'The orchard reaches her.',
  })
  const s8 = scene(`${m(tobias)} in the rows`, {
    when: '2018, day 5, night',
    povId: tobias.id,
    placeId: orchard.id,
    cast: [tobias.id],
    threads: [tStolen, tTobias],
    summary:
      'The same night, across the orchard: Tobias saws through a fourth tree and drops his ring.',
    purpose: 'Let the reader know before Nell does.',
    conflict: 'He hates every stroke of the saw.',
  })
  const s9 = scene('Edda tells the Guild story', {
    when: '2018, day 6, morning',
    povId: nell.id,
    placeId: workshop.id,
    cast: [nell.id, edda.id],
    threads: [tStolen],
    summary: `How the ${m(guild)} began, and the one keeper who was ever expelled.`,
    purpose: 'Deepen the lore; point toward Marguerite’s family.',
  })
  const s10 = scene(`${m(jonah)} and Nell at the mill`, {
    when: '2018, day 6, night',
    povId: nell.id,
    placeId: mill.id,
    cast: [nell.id, jonah.id, pip.id],
    threads: [tLove],
    summary: 'Old haunts, a bottle of cider, nearly a confession. Pip interrupts.',
    purpose: 'Advance the romance; show what Nell would be giving up.',
  })
  const s11 = scene(`${m(pip)} follows the cart`, {
    when: '2018, day 6, night',
    povId: pip.id,
    placeId: manor.id,
    cast: [pip.id],
    threads: [tStolen],
    summary:
      'Pip trails a covered cart to Vane Manor and sees glass glowing in the cellar windows.',
    purpose: 'Get the evidence to Nell through the one person no one watches.',
    description:
      'Left in on purpose for the example: Pip is also at the mill this same night — the continuity checks spot it.',
  })
  const s12 = scene('The memory of the fire', {
    when: '2018, day 7, evening',
    povId: nell.id,
    placeId: harrow.id,
    cast: [nell.id],
    threads: [tStolen],
    summary: `Nell finds the torn ledger page. ${m(ottilie)} once gave a whole tree to rebuild the town after ${m(fire)}.`,
    purpose: 'Midpoint: the orchard isn’t property, it’s the town’s memory.',
    keyEvent: true,
    extra: { [mood]: 'Raw', [stakes]: 'Who Nell is' },
  })

  /* --- Act Three --- */
  const s13 = scene(`${m(tobias)} confesses to Jonah`, {
    when: '2018, day 9, morning',
    povId: tobias.id,
    placeId: wrenfield.id,
    cast: [tobias.id, jonah.id],
    threads: [tTobias],
    summary: 'At the station, Tobias tells Jonah everything — and asks him to wait one night.',
    purpose: 'Turn the antagonist’s son.',
  })
  const s14 = scene('Nell refuses to sell', {
    when: '2018, day 9, afternoon',
    povId: nell.id,
    placeId: manor.id,
    cast: [nell.id, marguerite.id],
    threads: [tStolen],
    summary: 'She returns the contract unsigned. Marguerite stops being charming.',
    purpose: 'Nell commits.',
    conflict: 'Marguerite threatens to take the rest of the trees before the frost.',
    keyEvent: true,
  })
  const s15 = scene('The frost comes early', {
    when: '2018, day 11, night',
    povId: nell.id,
    placeId: orchard.id,
    cast: [nell.id, jonah.id, pip.id, edda.id],
    threads: [tStolen, tLove],
    summary:
      'Fires between the rows all night to save the trees. The cut stumps show who knew the grafts.',
    purpose: 'Climax: the town turns out for the orchard.',
    extra: { [mood]: 'Smoke and firelight', [stakes]: 'Everything' },
  })
  const s16 = scene(`${m(marguerite)} in the orchard`, {
    when: '2018, day 11, night',
    povId: tobias.id,
    placeId: orchard.id,
    cast: [marguerite.id, tobias.id],
    threads: [tStolen, tTobias],
    summary: 'In the smoke, Marguerite comes for the last old tree. Tobias stands in front of it.',
    purpose: 'Resolve the mystery and Tobias’s arc together.',
  })
  const s17 = scene('Nell plants a new tree', {
    when: '2018, day 14, morning',
    povId: nell.id,
    placeId: orchard.id,
    cast: [nell.id, pip.id, jonah.id],
    threads: [tLove],
    summary: 'The graft needs a memory freely given. Nell gives hers of Ottilie.',
    purpose: 'Resolution: Nell becomes the keeper.',
  })
  const s18 = scene('The first glass blossom', {
    when: '2019, spring',
    povId: pip.id,
    placeId: orchard.id,
    cast: [pip.id, nell.id],
    summary: 'Months later, the new tree flowers — and one blossom is glass.',
    purpose: 'Closing image.',
  })

  // Connections between parts (D50).
  const linkTo = (from: PlanNode, to: PlanNode, kind: string): PlanLink => {
    const l = { id: id(), toId: to.id, kind }
    from.links = [...(from.links ?? []), l]
    return l
  }
  linkTo(s3, s17, 'foreshadows')
  linkTo(s12, s3, 'flashback to')
  linkTo(s8, s13, 'leads to')
  linkTo(s14, s6, 'mirrors')
  linkTo(s15, s2, 'pays off')

  // Drafted prose, with earlier versions of the first scene.
  s1.draft = [
    'The bus left Nell at the bottom of the hill, the way it always had, and drove off before she could change her mind.',
    'Wrenfield looked smaller. The stone walls were lower than she remembered and the cider presses had moss on their wheels. Halfway up she stopped to breathe and told herself it was the climb.',
    'Harrow House had not moved. The door was open — it was always open — and in it stood a girl of twelve with her grandmother’s chin and a coat three sizes too big.',
    '“You’re late,” said Pip. “Everyone said you’d be late.”',
    '“I’m here to sign some papers,” Nell said. “That’s all.”',
    'Pip looked at her for a long moment, the way Ottilie used to look at a sky before rain. Then she stepped aside and let her in.',
  ].join('\n\n')
  const now = ctx.now()
  s1.draftAt = now - 2 * 3_600_000
  s1.revisions = [
    {
      id: id(),
      at: now - 3 * DAY,
      text: 'The bus left Nell at the bottom of the hill. Wrenfield looked smaller. Pip was waiting at the door.',
    },
    {
      id: id(),
      at: now - DAY,
      text: 'The bus left Nell at the bottom of the hill, the way it always had.\n\nWrenfield looked smaller. Harrow House had not moved. In the doorway stood Pip, in a coat three sizes too big.\n\n“You’re late,” said Pip.',
      note: 'First full pass',
    },
  ] satisfies DraftRevision[]
  s2.draft = [
    'The orchard began where the garden gave up. Pip walked ahead, swinging a torch she didn’t need: the apples were already glowing, a soft green light caught in glass, the way Nell remembered and had tried very hard to forget.',
    'The leaves chimed when the wind moved them.',
    '“Here,” said Pip, and stopped.',
    'Where the old Bramley should have been there was a stump, cut so clean the rings shone like a record. Beyond it, another. Beyond that, a third.',
    '“Someone took them,” Pip said. “Gran said only a keeper knows where to cut so the roots don’t scream.”',
    'Nell knelt and put her palm flat on the wood. It was still warm.',
  ].join('\n\n')
  s3.draft = [
    'It was the summer Nell was nine, and her grandmother had decided she was old enough to listen.',
    '“Not with your ears,” Ottilie said, and pressed a glass apple into her cupped hands. “With your hands first. Then your ears.”',
    'The apple was warm as an egg. Nell held it to her cheek and heard, very faintly, a man laughing at something a long time ago.',
    '“Whose is it?”',
    '“Mr. Abernethy’s. His wedding day.” Ottilie smiled. “He gave it to the tree when his wife died, so someone would remember it with him.”',
  ].join('\n\n')
  s4.draft = [
    'Edda Quill’s workshop smelled of ash and oranges. She did not stop working when Nell came in; she turned the pipe in the glory hole and said, “You saw the stumps.”',
    '“Who could do that?”',
    '“Cut a glass tree so the roots live? Me. Your grandmother.” She lifted the gather, glowing. “And one other, once. A long time ago.”',
  ].join('\n\n')
  s5.draft = [
    'Jonah Pell had his father’s notebook and none of his father’s hurry. He wrote down the number of trees, the time Pip found them, the width of the cuts.',
    'Then he put the pen down and made two cups of tea without asking, and hers had exactly the right amount of milk.',
    '“Ten years,” he said, not looking at her. “You could have written.”',
  ].join('\n\n')
  s7.draft =
    'They waited until the moon was behind the hill. Pip was asleep against her shoulder when an apple fell into Nell’s lap, and when she lifted it to her ear, her grandmother said her name.'

  const momentsNell: ArcMoment[] = [
    {
      id: id(),
      sceneId: s1.id,
      kind: 'Setback',
      text: 'Can’t bring herself to walk into the orchard',
      shift: -1,
    },
    {
      id: id(),
      sceneId: s6.id,
      kind: 'Decision',
      text: 'Agrees to think about selling',
      shift: -1,
    },
    {
      id: id(),
      sceneId: s7.id,
      kind: 'Revelation',
      text: 'Hears Ottilie’s voice in a glass apple',
      shift: 1,
    },
    {
      id: id(),
      sceneId: s12.id,
      kind: 'Revelation',
      text: 'Understands what her grandmother gave up',
      shift: 1,
    },
    { id: id(), sceneId: s14.id, kind: 'Decision', text: 'Refuses to sell', shift: 1 },
    {
      id: id(),
      sceneId: s17.id,
      kind: 'Victory',
      text: 'Gives a memory to graft a new tree',
      shift: 1,
    },
  ]

  apply(
    updatePlan(
      doc,
      planId,
      {
        premise:
          'What if an orchard could hold a town’s memories — and someone was stealing them one tree at a time?',
        synopsis: [
          'When orchard keeper Ottilie Harrow dies, her granddaughter Nell comes home to Wrenfield meaning to sell the Glass Orchard and leave. But three of its trees have been cut — cleanly, by someone who knew how — and each tree held memories the town can’t get back.',
          'Collector Marguerite Vane offers Nell a fortune for the orchard. While Nell and her cousin Pip keep watch, Marguerite’s son Tobias is cutting another tree on his mother’s orders. Edda, the last of the Orchard Guild, tells Nell about the one keeper ever expelled; Pip follows a cart to Vane Manor; and Nell finds the page torn from the Guild’s ledger: Ottilie once gave an entire tree’s memories to rebuild the town after the fire.',
          'Nell refuses to sell. When an early frost threatens the whole orchard, the town turns out with fires between the rows — and in the smoke Marguerite comes for the last old tree, until Tobias stands in front of it. In spring Nell grafts a new tree with a memory of her own, and becomes the keeper.',
        ].join('\n\n'),
        genre: 'Magical realism · Mystery',
        themes: ['Grief', 'Memory', 'Home', 'Inheritance'],
        conflict:
          'Nell wants to sell and leave; Marguerite wants the orchard’s memories for herself; Wrenfield needs someone to keep them.',
        fields: [
          { id: mood, label: 'Mood' },
          { id: stakes, label: 'Stakes' },
        ],
        wordGoal: 80_000,
        outline: {
          nodes: [
            unit(
              'act',
              'Act One — The Return',
              'Nell comes home to sell, and finds the orchard being stolen.',
              [
                unit('chapter', 'Chapter 1 — The Funeral', 'Home, and three missing trees.', [
                  s1,
                  s2,
                ]),
                unit(
                  'chapter',
                  'Chapter 2 — What the Glass Remembers',
                  'What the orchard was, and who could hurt it.',
                  [s3, s4, s5],
                ),
                unit('chapter', 'Chapter 3 — An Offer', 'The easy way out.', [s6]),
              ],
              {
                purpose: 'Set up the mystery and Nell’s wish to leave.',
                extra: { [mood]: 'Quiet, wary', [stakes]: 'An inheritance' },
              },
            ),
            unit(
              'act',
              'Act Two — The Thieves',
              'Watching, digging, and finding out what the orchard really is.',
              [
                unit('chapter', 'Chapter 4 — Night Watch', 'Two sides of the same night.', [
                  s7,
                  s8,
                ]),
                unit('chapter', 'Chapter 5 — The Ledger', 'Old stories, new evidence.', [
                  s9,
                  s10,
                  s11,
                ]),
                unit('chapter', 'Chapter 6 — Midpoint', 'What Ottilie gave.', [s12]),
              ],
              { extra: { [mood]: 'Restless', [stakes]: 'The orchard' } },
            ),
            unit(
              'act',
              'Act Three — The Harvest',
              'Confession, refusal, the frost — and what grows back.',
              [
                unit('chapter', 'Chapter 7 — Confrontation', 'Choosing sides.', [s13, s14]),
                unit('chapter', 'Chapter 8 — The Frost', 'One long night.', [s15, s16]),
                unit('chapter', 'Chapter 9 — What Grows Back', 'A new keeper.', [s17, s18]),
              ],
              { extra: { [mood]: 'Fierce, then gentle', [stakes]: 'Everything' } },
            ),
          ],
        },
        threads: [
          {
            id: tStolen,
            name: 'The stolen trees',
            color: 'blue',
            description: 'Who is cutting the glass trees — and why now?',
          },
          {
            id: tLove,
            name: 'Nell & Jonah',
            color: 'rose',
            description: 'Two old friends who never said it.',
          },
          {
            id: tTobias,
            name: 'Tobias’s conscience',
            color: 'amber',
            description: 'The collector’s son starts to doubt his mother.',
          },
        ],
        clues: [
          {
            id: id(),
            text: 'The trees were cut by someone who knew the grafts',
            plantedIn: s2.id,
            revealedIn: s15.id,
          },
          {
            id: id(),
            text: 'A page torn from the Guild ledger',
            plantedIn: s4.id,
            revealedIn: s12.id,
          },
          {
            id: id(),
            text: 'A Vane signet ring in the orchard mud',
            plantedIn: s8.id,
            revealedIn: s16.id,
          },
          // Left open on purpose — the continuity checks point it out.
          {
            id: id(),
            text: 'Ottilie’s last apple is missing from the sill',
            plantedIn: s1.id,
            revealedIn: null,
          },
        ],
        arcs: [
          {
            id: id(),
            entityId: nell.id,
            start: 'Treats home as something to sell and leave behind',
            end: 'Chooses to stay and keep what the town remembers',
            want: 'To sell the orchard and get back to her life in the city',
            need: 'To grieve — and to let people in',
            flaw: 'Runs from anything that might hurt',
            conflict: 'Loyalty to her grandmother against the life she built away',
            shape: 'Positive — they grow',
            moments: momentsNell,
          },
          {
            id: id(),
            entityId: tobias.id,
            start: 'Does whatever his mother asks',
            end: 'Stands up to her',
            want: 'His mother’s approval',
            need: 'To stand on his own',
            flaw: 'Cowardice dressed up as loyalty',
            conflict: 'Family against what’s right',
            shape: 'Positive — they grow',
            moments: [
              {
                id: id(),
                sceneId: s8.id,
                kind: 'Conflict',
                text: 'Cuts a tree and hates himself',
                shift: -1,
              },
              { id: id(), sceneId: s13.id, kind: 'Decision', text: 'Confesses to Jonah', shift: 1 },
              {
                id: id(),
                sceneId: s16.id,
                kind: 'Victory',
                text: 'Stands between his mother and the last tree',
                shift: 1,
              },
            ],
          },
          {
            id: id(),
            entityId: jonah.id,
            start: 'Keeps the peace and keeps quiet',
            end: 'Says what he feels',
            want: 'To keep Wrenfield safe',
            need: 'To stop waiting',
            shape: 'Flat — they hold firm and change others',
            moments: [
              {
                id: id(),
                sceneId: s5.id,
                kind: 'Turning point',
                text: 'Remembers exactly how she takes her tea',
                shift: 0,
              },
              {
                id: id(),
                sceneId: s15.id,
                kind: 'Decision',
                text: 'Tells Nell he stayed for her',
                shift: 1,
              },
            ],
          },
        ],
      },
      ctx,
    ),
  )

  /* ---------- The story's plot board, with what-ifs ---------- */
  const board = startStoryMap(doc, storyId, ctx)
  apply(board.patches)
  const cards = nodesOf(doc, board.map.id)
  const cardFor = (n: PlanNode) => cards.find((c) => c.planNodeId === n.id)!
  const idea = (text: string, x: number, y: number) => {
    const r = addNode(doc, { mapId: board.map.id, text, x, y, color: 'amber' }, ctx)
    apply(r.patches)
    return r.node
  }
  const line = (fromId: ID, toId: ID, label: string) =>
    apply(connectNodes(doc, fromId, toId, ctx, label).patches)
  const w1 = idea('What if Pip cut the first tree, to make Nell come home?', 480, -150)
  line(w1.id, cardFor(s2).id, 'what if…')
  const w2 = idea('What if Ottilie once sold Marguerite a single apple?', 1440, -150)
  line(w2.id, cardFor(s6).id, 'because of')
  line(cardFor(s8).id, cardFor(s13).id, 'causes')
  line(cardFor(s12).id, cardFor(s14).id, 'leads to')
  idea('Maybe: the new tree’s first apple holds Ottilie’s voice', 1680, 520)

  /* ---------- The drafted scenes as documents in the Writing Studio (D69) ---------- */
  const lifted = liftDrafts(
    doc.space.id,
    Object.values(doc.plans),
    doc.projects,
    Object.values(doc.documents),
    ctx.newId,
    ctx.now(),
  )
  apply([
    ...lifted.plans.map((p) => ({
      table: 'plans' as const,
      id: p.id,
      before: doc.plans[p.id]!,
      after: p,
    })),
    ...lifted.documents.map((d) => ({
      table: 'documents' as const,
      id: d.id,
      before: null,
      after: d,
    })),
  ])
  return { space: created.space, patches: all, revisions: lifted.revisions }
}
