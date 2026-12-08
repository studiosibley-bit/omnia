/**
 * "The Lantern Coast (example)" (D101): a story world with everything filled
 * in. Characters with portraits, every field, playlists and relationships;
 * places inside places, with a sea chart and pins; three groups with
 * crests; lore of every kind, every question answered; a timeline of events;
 * notes; and two stories — a novel planned scene by scene (threads, clues,
 * arcs, connections, drafts with earlier versions, a plot board, a cover, a
 * mood board, a playlist and a word target) and a short film with its script.
 * Also: a brainstorm map, a drawn map of the coast that opens into a town
 * map, writing in folders with comments and a template, and a writing log.
 *
 * Two things are left on purpose for the continuity checks to find: a clue
 * that's never paid off, and Tamsin in two places on the same night.
 */
import { atlasItem, layerOf, type Placed } from './atlasKit'
import { crest, glow, landscape, portrait, seaChart } from './art'
import {
  body,
  bold,
  commented,
  DAY,
  heading,
  italic,
  para,
  quote,
  startExample,
  type ExampleResult,
} from './kit'
import { createAtlas } from '../atlas'
import { fromFountain } from '../documentExport'
import { liftDrafts } from '../manuscript'
import { addNode, connectNodes, createMap, nodesOf } from '../maps'
import type { ArcMoment, Entity, ID, MoodItem, PlanLink, PlanNode } from '../model/types'
import * as ops from '../ops'
import type { OpContext } from '../ops'
import { startPlan, updatePlan } from '../plans'
import { dayNumber, dayToIso } from '../realDates'
import { startStoryMap } from '../storyMap'
import { createDocument, setContent, updateDocument } from '../writing'
import { setProjectTarget } from '../writingStats'

export function buildStoryExample(ctx: OpContext): ExampleResult {
  const k = startExample(
    {
      title: 'The Lantern Coast (example)',
      kind: 'story',
      description:
        'A story world with every part of Omnia filled in — people, places, lore, two stories, maps and writing. Look around, change anything, or delete it when you’re done.',
    },
    ctx,
  )
  const { make, fill, set, tags, link, refLink, m, extra } = k
  const pic = k.picture

  /* ================================================================ */
  /* Pictures                                                          */
  /* ================================================================ */

  const NIGHT: [string, string] = ['#1b2340', '#c9775a']
  const coverSpace = pic(
    landscape({
      seed: 11,
      sky: NIGHT,
      bands: ['#3c4a6b', '#2a3552', '#1a2238'],
      orb: { color: '#f6e3b4', x: 0.82, y: 0.22, r: 34 },
      stars: true,
      lighthouse: { x: 0.3, beam: '#ffe7a3' },
      fog: '#c8cfdc',
      town: { band: 1, color: '#ffcf7a' },
    }),
    1200,
    700,
  )
  const face = (seed: number, o: Omit<Parameters<typeof portrait>[0], 'seed'>) =>
    pic(portrait({ seed, ...o }), 600, 750)

  /* ================================================================ */
  /* Places                                                            */
  /* ================================================================ */

  const coast = make(
    'location',
    'The Lantern Coast',
    'Two hundred miles of cliff, marsh and harbour, where the sea fog never quite leaves.',
  )
  fill(coast, {
    Kind: 'Region',
    Description:
      'A long western shore of black cliffs and grey shingle, broken by one deep harbour and a dozen fishing coves. Every headland has a light.',
    Atmosphere:
      'Salt on everything. Gulls, bells, the smell of lamp oil and wet rope. At dusk the whole coast lights up, lamp by lamp, from north to south.',
    History:
      'Settled by fishers who learned that the fog — the Grey — carries the drowned ashore, and that only firelight in glass keeps them out.',
  })
  tags(coast, ['region', 'coast'])

  const port = make(
    'location',
    'Port Ember',
    'The coast’s one city: steep streets, a deep harbour, and four hundred lamps.',
  )
  refLink(port, 'partOf', coast)
  fill(port, {
    Kind: 'Harbour city',
    Description:
      'Built up the sides of a drowned valley, so every street is a stair. The harbour wall carries a lamp every twenty paces.',
    Atmosphere:
      'Busy by day; at dusk the lamplighters go out with their long poles and the city holds its breath until every lamp is lit.',
    History:
      'Burned twice and flooded once. The Lamplighters’ Guild was founded here after the first great fog.',
  })
  tags(port, ['city', 'harbour'])

  const hall = make(
    'location',
    'The Lamplighters’ Hall',
    'The Guild’s hall on Wick Street, with its tower of spare lamps.',
  )
  refLink(hall, 'partOf', port)
  fill(hall, {
    Kind: 'Guildhall',
    Description:
      'A narrow stone hall with a round tower at one end, where every lamp in the city has its spare, cleaned and waiting.',
    Atmosphere:
      'Warm, oily, quiet. A clock that ticks too loudly. Names of lost lamplighters carved on the door frame.',
    History: 'Built in the Guild’s first year; the tower was added after the Night of No Lights.',
  })

  const bell = make(
    'location',
    'The Drowned Bell',
    'A harbour tavern with a ship’s bell over the door that rings by itself in fog.',
  )
  refLink(bell, 'partOf', port)
  fill(bell, {
    Kind: 'Tavern',
    Description: 'Low beams, net floats hung from the ceiling, a fire that never goes out.',
    Atmosphere: 'Loud until the bell rings — then everyone goes very still.',
    History:
      'The bell came off a ship lost with all hands. Nobody hung it; it was just there one morning.',
  })

  const craneHouse = make(
    'location',
    'Crane House',
    'The magistrate’s tall white house above the harbour, lit by gas.',
  )
  refLink(craneHouse, 'partOf', port)
  fill(craneHouse, {
    Kind: 'Mansion',
    Description: 'The only house in Port Ember lit by gas instead of emberglass — and proud of it.',
    Atmosphere: 'Bright, cold, ticking with clocks. Every curtain open, as if daring the fog.',
    History: 'Built by Selwyn Crane’s grandfather with money from the first steam ships.',
  })

  const cinder = make(
    'location',
    'Cinder Light',
    'The lighthouse on Cinder Rock, dark since its keeper vanished.',
  )
  refLink(cinder, 'partOf', coast)
  fill(cinder, {
    Kind: 'Lighthouse',
    Description:
      'A red-and-white tower on a rock a mile out from the harbour mouth, reached by rowing boat at slack tide.',
    Atmosphere:
      'Wind in the railings. The lamp room smells of cold oil. Mara’s coat still hangs by the door.',
    History: 'The oldest light on the coast. Its keepers have always been Calloways.',
  })
  extra(cinder, 'Light', 'One white flash every ten seconds — when it’s lit.', 'text')
  tags(cinder, ['lighthouse', 'abandoned'])

  const gull = make(
    'location',
    'Gullhaven',
    'A fishing village south of the city, where Tamsin’s family keeps boats.',
  )
  refLink(gull, 'partOf', coast)
  fill(gull, {
    Kind: 'Fishing village',
    Description: 'Thirty cottages around a shingle cove, nets drying on every wall.',
    Atmosphere: 'Tar, woodsmoke, children shrieking at the waves.',
    History:
      'Lost half its boats in the Night of No Lights, and has never quite trusted the city since.',
  })

  const marsh = make(
    'location',
    'The Saltmarsh',
    'Reed beds north of the city where the fog lies thickest.',
  )
  refLink(marsh, 'partOf', coast)
  fill(marsh, {
    Kind: 'Marsh',
    Description:
      'Miles of reeds and black water channels. The old causeway is the only safe way across.',
    Atmosphere: 'Silent. Your own footsteps sound like someone else’s.',
    History: 'Where the drowned are said to gather before they walk into town.',
  })

  /* Pictures of places */
  const placePic = (e: Entity, seed: number, o: Partial<Parameters<typeof landscape>[0]>) =>
    k.update(e, {
      imageIds: [
        pic(
          landscape({ seed, sky: NIGHT, bands: ['#3c4a6b', '#2a3552', '#1a2238'], ...o }),
          1200,
          700,
        ),
      ],
    })
  placePic(port, 21, {
    town: { band: 1, color: '#ffcf7a' },
    orb: { color: '#f6e3b4', x: 0.15, y: 0.2, r: 26 },
    stars: true,
  })
  placePic(cinder, 22, { lighthouse: { x: 0.55, beam: '#ffe7a3' }, stars: true, fog: '#c8cfdc' })
  placePic(gull, 23, {
    sky: ['#8fb3c9', '#f1d6b0'],
    bands: ['#6f8fa3', '#56738a', '#3c5266'],
    orb: { color: '#fff4d6', x: 0.7, y: 0.3, r: 50 },
  })
  placePic(marsh, 24, {
    sky: ['#58627a', '#a9b1bd'],
    bands: ['#5f6b5a', '#4a5546', '#343d31'],
    fog: '#dfe3e8',
  })

  /* The coast's sea chart, with pins (D59) */
  const chart = pic(
    seaChart({
      seed: 25,
      title: 'The Lantern Coast',
      labels: [
        { text: 'The Saltmarsh', x: 0.25, y: 0.16 },
        { text: 'Port Ember', x: 0.36, y: 0.47, size: 36 },
        { text: 'Gullhaven', x: 0.24, y: 0.8 },
      ],
      lights: [
        { x: 0.66, y: 0.44 },
        { x: 0.6, y: 0.74 },
      ],
    }),
    1400,
    1000,
  )
  k.update(coast, {
    mapImageId: chart,
    pins: [
      { id: ctx.newId(), x: 0.36, y: 0.44, entityId: port.id },
      { id: ctx.newId(), x: 0.66, y: 0.44, entityId: cinder.id },
      { id: ctx.newId(), x: 0.24, y: 0.77, entityId: gull.id },
      { id: ctx.newId(), x: 0.25, y: 0.13, entityId: marsh.id },
      { id: ctx.newId(), x: 0.6, y: 0.74, label: 'Gull Point light' },
    ],
  })

  /* ================================================================ */
  /* People                                                            */
  /* ================================================================ */

  const wren = make('character', 'Wren Calloway', '“Someone has to keep the lights.”')
  fill(wren, {
    born: k.when('Year 395', 395),
    role: 'Protagonist',
    Age: '17',
    Occupation: 'Apprentice lamplighter',
    status: 'Alive',
    Appearance:
      'Small and wiry, with ink-black hair in a braid and soot permanently under her nails. Wears her mother’s oilskin coat, rolled at the cuffs.',
    Personality:
      'Stubborn, practical, quick with her hands and slow to trust. Talks to lamps when she thinks no one is listening.',
    History:
      'Raised in Cinder Light by her mother until she was seven. When Mara vanished into the fog, old Bram took Wren in and taught her the trade.',
    Motivations:
      'To find out what happened to her mother — and to prove a girl from the Rock belongs in the Guild.',
    Fears: 'The sound of the Drowned Bell. Being the one who let a lamp go out.',
  })
  extra(
    wren,
    'Lamp she carries',
    'Her mother’s brass hand-lamp, with a cracked emberglass chimney.',
    'text',
  )
  tags(wren, ['stubborn', 'brave', 'grieving'])
  k.update(wren, {
    imageIds: [
      face(31, {
        bg: ['#3d5a80', '#16213a'],
        skin: '#e0b494',
        hair: '#1d1a22',
        coat: '#2f4858',
        accent: '#c9a227',
        hairStyle: 'braid',
        rim: '#ffd27a',
        lantern: '#ffd27a',
      }),
    ],
    songs: k.songs([
      {
        title: 'Bright Morning Stars',
        artist: 'Traditional',
        note: 'What she sings on her round, under her breath.',
      },
      {
        title: 'The Water Is Wide',
        artist: 'Traditional',
        note: 'For the mile of sea between her and Cinder Light.',
      },
    ]),
  })

  const mara = make(
    'character',
    'Mara Calloway',
    'Keeper of Cinder Light, lost in the fog ten years ago.',
  )
  fill(mara, {
    born: k.when('Year 364', 364),
    role: 'Supporting',
    Age: '38 (when she vanished)',
    Occupation: 'Lighthouse keeper',
    status: 'Unknown',
    Appearance:
      'Tall, weathered, grey-eyed, with a white streak in her dark hair from the night of a great storm.',
    Personality: 'Calm in a crisis and restless in calm weather. Kept her promises, all of them.',
    History:
      'Kept Cinder Light for fifteen years. One winter night she rowed out into the Grey after a voice she said she knew, and never came back.',
    Motivations: 'To keep the light — and to find out who was calling her from the fog.',
    Fears: 'That Wren would inherit the Rock and its loneliness.',
  })
  tags(mara, ['missing', 'keeper'])
  k.update(mara, {
    imageIds: [
      face(32, {
        bg: ['#4b5d6e', '#1c252e'],
        skin: '#d9a888',
        hair: '#2b2328',
        coat: '#3e4a3d',
        accent: '#e6ddc8',
        hairStyle: 'long',
        rim: '#c8cfdc',
      }),
    ],
    songs: k.songs([
      {
        title: 'Shenandoah',
        artist: 'Traditional',
        note: 'A song about the far side of the water.',
      },
    ]),
  })

  const bram = make('character', 'Bram Hollow', 'Retired lamplighter; Wren’s teacher and guardian.')
  fill(bram, {
    born: k.when('Year 341', 341),
    role: 'Supporting',
    Age: '71',
    Occupation: 'Retired lamplighter',
    status: 'Alive',
    Appearance: 'Big, slow and white-bearded, with burn scars up both forearms.',
    Personality:
      'Gruff, patient, funny when he forgets to be gruff. Keeps too many secrets for a kind man.',
    History:
      'Lit Port Ember’s lamps for fifty years. Was a boy apprentice on the Night of No Lights.',
    Motivations: 'To see Wren safely into the Guild — and never to let the lights go out again.',
    Fears: 'What he did on the Night of No Lights.',
  })
  tags(bram, ['mentor', 'secretive'])
  k.update(bram, {
    imageIds: [
      face(33, {
        bg: ['#7a6a58', '#2a2420'],
        skin: '#c99a7a',
        hair: '#e7e1d6',
        coat: '#5b3a29',
        accent: '#d9cbb0',
        hairStyle: 'bald',
      }),
    ],
  })

  const tamsin = make(
    'character',
    'Tamsin Reyes',
    'Wren’s best friend, a fisher’s daughter from Gullhaven.',
  )
  fill(tamsin, {
    born: k.when('Year 395', 395),
    role: 'Supporting',
    Age: '17',
    Occupation: 'Fisher',
    status: 'Alive',
    Appearance: 'Sun-browned, curly-haired, always in a knitted jumper three sizes too big.',
    Personality: 'Loud, loyal, fearless on the water and terrified of anything with paperwork.',
    History:
      'Pulled Wren out of the harbour when they were nine. They have been inseparable since.',
    Motivations:
      'To keep her family’s boats working, and to keep Wren from doing anything stupid alone.',
    Fears: 'That the fog took her father too — he came back from the Grey not quite himself.',
  })
  tags(tamsin, ['loyal', 'fearless'])
  k.update(tamsin, {
    imageIds: [
      face(34, {
        bg: ['#6b8fa3', '#233340'],
        skin: '#a9714f',
        hair: '#2a1b12',
        coat: '#8a3b32',
        accent: '#e8d9b5',
        hairStyle: 'curly',
      }),
    ],
  })

  const crane = make(
    'character',
    'Selwyn Crane',
    'Magistrate of Port Ember, who wants the old lamps gone.',
  )
  fill(crane, {
    born: k.when('Year 360', 360),
    role: 'Antagonist',
    Age: '52',
    Occupation: 'Magistrate',
    status: 'Alive',
    Appearance: 'Silver-haired and immaculate, with a watch chain and very clean hands.',
    Personality:
      'Charming, reasonable, and certain. Never raises his voice; never changes his mind.',
    History:
      'Lost his wife Elinor to the Grey twenty years ago. Has quietly studied the fog ever since — and found someone in it who will bargain.',
    Motivations:
      'To bring Elinor back. The Ferryman has promised: one night with no lights, and she walks home.',
    Fears: 'Growing old without ever seeing her again.',
  })
  tags(crane, ['charming', 'grieving', 'dangerous'])
  k.update(crane, {
    imageIds: [
      face(35, {
        bg: ['#c9d3dd', '#5d6b78'],
        skin: '#e8c4a8',
        hair: '#c7c9cc',
        coat: '#1f2a36',
        accent: '#f4f4f0',
        hairStyle: 'short',
      }),
    ],
  })

  const juno = make(
    'character',
    'Juno Crane',
    'The magistrate’s daughter, who builds his fog engines.',
  )
  fill(juno, {
    born: k.when('Year 394', 394),
    role: 'Supporting',
    Age: '18',
    Occupation: 'Engineer',
    status: 'Alive',
    Appearance:
      'Tall, freckled, red hair pinned up with pencils. Goggles on her forehead more often than not.',
    Personality:
      'Brilliant, impatient, secretly lonely. Believes in machines because machines tell the truth.',
    History:
      'Taught herself engineering from her grandfather’s books. Designed the fog engine at sixteen.',
    Motivations:
      'To make something that matters — and for her father to look at her the way he looks at her mother’s portrait.',
    Fears: 'That her engine is the thing that hurts the city.',
  })
  tags(juno, ['brilliant', 'torn'])
  k.update(juno, {
    imageIds: [
      face(36, {
        bg: ['#d9b48f', '#5a3e2b'],
        skin: '#f1c9aa',
        hair: '#b5532e',
        coat: '#3b4f5c',
        accent: '#c9a227',
        hairStyle: 'bun',
      }),
    ],
  })

  const fenn = make(
    'character',
    'Aldous Fenn',
    'Guildmaster of the Lamplighters, a careful old man.',
  )
  fill(fenn, {
    born: k.when('Year 348', 348),
    role: 'Minor',
    Age: '64',
    Occupation: 'Guildmaster',
    status: 'Alive',
    Appearance: 'Thin, stooped, spectacles on a ribbon.',
    Personality: 'Cautious to a fault. Would rather keep the Guild than keep the lights.',
    History: 'Rose through the Guild on paperwork rather than lamp rounds.',
    Motivations: 'To keep the Guild alive under the new magistrate, whatever it costs.',
    Fears: 'Being the last Guildmaster.',
  })
  k.update(fenn, {
    imageIds: [
      face(37, {
        bg: ['#8f8778', '#34302a'],
        skin: '#e3b898',
        hair: '#9a948a',
        coat: '#3d3a52',
        accent: '#b8902a',
        hairStyle: 'short',
      }),
    ],
  })

  const ferryman = make('character', 'The Ferryman', 'Something in the fog that makes bargains.')
  fill(ferryman, {
    born: k.when('Before the first lamp was lit', 0),
    role: 'Antagonist',
    Age: 'Older than the coast',
    Occupation: 'Ferryman of the drowned',
    status: 'Unknown',
    Appearance:
      'A tall shape in a grey coat, standing in a boat that leaves no wake. Its face is always just out of the light.',
    Personality: 'Polite. Patient. Never lies — but never says all of it.',
    History: 'Every story of the Grey has someone in it who met the Ferryman and made a deal.',
    Motivations: 'To carry the drowned ashore. One night of darkness would bring them all.',
    Fears: 'Emberglass. Being refused.',
  })
  tags(ferryman, ['mysterious', 'spirit'])
  k.update(ferryman, {
    imageIds: [
      face(38, {
        bg: ['#9aa6b2', '#2c333b'],
        skin: '#b7c0c8',
        hair: '#4a525c',
        coat: '#4a525c',
        accent: '#2c333b',
        hairStyle: 'hood',
      }),
    ],
  })

  /* Relationships (with their details, D43) */
  link(wren, mara, 'child of', {
    description: 'Mara raised Wren alone on the Rock.',
    history: 'Seven years together in Cinder Light; ten years apart since the fog.',
    status: 'Unknown',
    strength: 95,
  })
  link(wren, tamsin, 'best friend', {
    directed: false,
    notes: 'Since Tamsin pulled her out of the harbour.',
    description: 'Each other’s first call for anything.',
    status: 'Active',
    strength: 90,
  })
  link(bram, wren, 'mentor of', {
    description: 'Taught her every lamp in the city.',
    history: 'Took her in the week Mara vanished.',
    status: 'Active',
    strength: 80,
  })
  link(crane, juno, 'parent of', {
    description: 'A father who sees his wife in his daughter, and can’t bear it.',
    status: 'Strained',
    strength: 55,
  })
  link(wren, juno, 'rival', {
    directed: false,
    description: 'The lamplighter and the engine-builder.',
    history: 'Enemies at first sight; allies by the Long Dark.',
    status: 'Strained',
    strength: 40,
  })
  link(crane, ferryman, 'bargains with', {
    description: 'Elinor’s return, for one night of darkness.',
  })
  link(mara, ferryman, 'followed', { notes: 'Into the Grey, ten years ago.' })
  link(wren, cinder, 'born at')
  link(mara, cinder, 'keeper of')
  link(bram, hall, 'lives at')
  link(tamsin, gull, 'lives at')
  link(crane, craneHouse, 'lives at')
  link(juno, craneHouse, 'lives at')

  /* ================================================================ */
  /* Groups                                                            */
  /* ================================================================ */

  const crestPic = (seed: number, o: Omit<Parameters<typeof crest>[0], 'seed'>) =>
    pic(crest({ seed, ...o }), 600, 700)

  const guild = make(
    'organization',
    'The Lamplighters’ Guild',
    'Keepers of every lamp on the coast.',
  )
  set(guild, 'role', 'Guild')
  refLink(guild, 'leader', fenn)
  refLink(guild, 'where', hall)
  fill(guild, {
    Purpose:
      'To light every lamp at dusk, put them out at dawn, and never let the Grey into a lit street.',
    History:
      'Founded after the first great fog, when a glassblower found that fire behind emberglass turned the drowned back. Nearly broken by the Night of No Lights; never trusted by the magistrates since.',
  })
  k.update(guild, {
    imageIds: [
      crestPic(41, {
        field: '#1f3550',
        rim: '#c9a227',
        charge: 'flame',
        chargeColor: '#f2b544',
        bg: '#12141c',
      }),
    ],
  })
  tags(guild, ['tradition'])
  link(wren, guild, 'member of', { notes: 'Apprentice, third year' })
  link(bram, guild, 'member of', { notes: 'Lamplighter, retired' })
  link(mara, guild, 'member of', { notes: 'Keeper of Cinder Light' })
  link(fenn, guild, 'member of', { notes: 'Guildmaster' })

  const council = make('organization', 'The Harbour Council', 'The merchants who run Port Ember.')
  set(council, 'role', 'Faction')
  refLink(council, 'leader', crane)
  refLink(council, 'where', craneHouse)
  fill(council, {
    Purpose: 'Trade, taxes and progress — which this year means steam.',
    History: 'Has wanted to be rid of the Guild’s lamp tax for a hundred years.',
  })
  k.update(council, {
    imageIds: [
      crestPic(42, {
        field: '#5d6b78',
        rim: '#e6e6e6',
        charge: 'key',
        chargeColor: '#f4f4f0',
        bg: '#1c2026',
      }),
    ],
  })
  link(juno, council, 'member of', { notes: 'Engineer to the Council' })

  const calloways = make(
    'organization',
    'The Calloways',
    'The family that has always kept Cinder Light.',
  )
  set(calloways, 'role', 'Family')
  refLink(calloways, 'leader', mara)
  refLink(calloways, 'where', cinder)
  fill(calloways, {
    Purpose: 'To keep the light on the Rock, keeper to keeper, mother to daughter.',
    History: 'Six generations of keepers. Wren is the last of them.',
  })
  k.update(calloways, {
    imageIds: [
      crestPic(43, {
        field: '#7a2e2a',
        rim: '#f1ece2',
        charge: 'tower',
        chargeColor: '#f1ece2',
        bg: '#14181f',
      }),
    ],
  })
  link(wren, calloways, 'member of', { notes: 'The last Calloway' })
  link(mara, calloways, 'member of', { notes: 'Keeper, sixth generation' })

  /* ================================================================ */
  /* Lore — one of every kind, every question answered                  */
  /* ================================================================ */

  const lore = (title: string, summary: string, kind: string, answers: Record<string, string>) => {
    const e = make('lore', title, summary)
    set(e, 'loreKind', kind)
    for (const [label, value] of Object.entries(answers)) extra(e, label, value)
    return e
  }

  const coastfolk = lore(
    'Coastfolk',
    'The people of the Lantern Coast and their ways.',
    'Culture',
    {
      Values:
        'Keeping your word, keeping your lamp lit, and never turning anyone away from a fire.',
      'Daily life':
        'Up before light for the boats; home before dusk for the lamps. Nobody is out in fog.',
      Food: 'Smoked fish, seaweed bread, black tea with salt butter. Never eat anything that washes up after fog.',
      Manners:
        'You greet someone by asking “Lit?” and answer “Lit.” Blowing out someone else’s candle is a grave insult.',
      Celebrations: 'Longest Night, when every window holds a candle till morning.',
      'Coming of age':
        'At sixteen you light your first lamp alone and carry it home through the dark.',
      Language:
        '“May your wick hold.” “Grey take it.” Children are named for birds, for luck at sea.',
      'Art & dress':
        'Oilskins, knitted jumpers with each family’s pattern, and glass beads in the hair.',
      Outsiders: 'Welcomed, fed, and watched closely the first time the fog comes in.',
      Conflict: 'City against villages; Guild against Council; old lamps against new engines.',
    },
  )
  const keeping = lore(
    'The Keeping of Lights',
    'What coastfolk believe about light and the dead.',
    'Religion or belief',
    {
      'Core belief':
        'The dead go into the sea, and the sea gives them back in fog. Light shows them the way to rest.',
      'Gods or powers': 'No gods — only the Lady of the Lamp, who lit the first fire on the shore.',
      Rituals: 'A candle in the window at dusk; a lamp carried at every funeral.',
      'Holy days': 'Longest Night, and the first clear night after any fog.',
      Leaders: 'Lamp-wardens, chosen by their streets.',
      Afterlife: 'The drowned who are lit home rest; those left in the dark become the Grey.',
      Taboos: 'Putting out a lamp before dawn. Speaking to anything in the fog.',
      Divisions:
        'Some say the drowned should be let in, once a year, to visit. Most call that madness.',
      Followers: 'Nearly everyone on the coast — even the Council, when it’s foggy.',
    },
  )
  const drowned = lore('The Drowned', 'The dead who walk in with the fog.', 'Species', {
    Appearance:
      'Grey figures, soaking wet, who look like the people they were — until they’re close.',
    Lifespan: 'They do not age. Some have walked the coast for three hundred years.',
    'Senses & abilities': 'They can call in the voices of people you’ve lost. They never tire.',
    Weaknesses: 'Firelight through emberglass. They cannot cross a lit threshold.',
    Habitat: 'The Grey; the Saltmarsh; the sea floor between fogs.',
    Diet: 'Warmth. A house they enter goes cold and never warms again.',
    Society: 'They follow the Ferryman, who speaks for them.',
    Reputation: 'Feared as monsters — though most of them only want to go home.',
  })
  const ember = lore(
    'Emberglass',
    'The glass that makes firelight keep the dead away.',
    'Magic or technology',
    {
      'How it works':
        'Fire seen through emberglass throws a warm light the Drowned cannot walk into.',
      'Who can use it': 'Anyone can light it; only the Guild’s glassblowers can make it.',
      Cost: 'Each pane is blown with a drop of the maker’s blood, and makers age a year for every hundred panes.',
      Limits: 'It needs real flame. Gas, steam or electric light behind it does nothing.',
      Exceptions: 'The First Lantern, which burns without fuel.',
      Learning: 'A seven-year apprenticeship in the Guild’s glasshouse.',
      Society: 'Taxed, resented, and depended on. The Council calls it superstition — in daylight.',
    },
  )
  const lantern = lore('The First Lantern', 'The lamp that first held back the Grey.', 'Artifact', {
    Appearance:
      'A plain iron lantern with a single pane of red-gold glass, warm to the touch even when unlit.',
    Purpose: 'It lights itself, and its light reaches farther than any lamp on the coast.',
    Origin:
      'Made by the Lady of the Lamp — or by the Guild’s first glassblower, who may have been the same woman.',
    Keepers:
      'The Guildmasters, until the Night of No Lights; then hidden by a boy apprentice named Bram.',
    Now: 'Under the floor of the Lamplighters’ Hall tower. The Ferryman wants it in the sea.',
    Legends:
      'That it holds the soul of its maker. That it will burn out the day the last Calloway dies.',
  })
  const nightNo = lore(
    'The Night of No Lights',
    'The night, forty years ago, when every lamp went out.',
    'History or legend',
    {
      'What happened':
        'A storm and a fog came together, and every lamp on the coast went out at once.',
      When: 'Forty years ago, on the eve of Longest Night.',
      Who: 'The whole coast — and a boy apprentice, Bram Hollow, who was meant to guard the First Lantern.',
      Memory: 'Every family lost someone. The names are read aloud on Longest Night.',
      Truth:
        'The lamps didn’t blow out: a Guildmaster put them out, after bargaining with the Ferryman.',
      Consequences:
        'The Guild nearly fell; the Council has distrusted it ever since; Bram has never forgiven himself.',
    },
  )
  const grey = lore('The Grey', 'The sea fog that carries the drowned ashore.', 'Other', {
    'What it is': 'A thick, cold sea fog that rolls in without warning, mostly in winter.',
    'Why it matters':
      'Everything on the coast is built around keeping it — and what walks in it — out.',
  })
  link(ember, guild, 'made by')
  link(lantern, hall, 'hidden at')
  link(nightNo, bram, 'involves')
  link(drowned, grey, 'walk in')
  link(drowned, ferryman, 'led by')
  link(keeping, coastfolk, 'believed by')
  k.update(ember, {
    imageIds: [
      pic(
        glow({ seed: 51, bg: ['#2a1d14', '#07050a'], glow: '#ff9d4d', shape: 'shard' }),
        800,
        600,
      ),
    ],
  })
  k.update(lantern, {
    imageIds: [
      pic(
        glow({ seed: 52, bg: ['#1e2a3a', '#05070c'], glow: '#ffb347', shape: 'lantern' }),
        800,
        600,
      ),
    ],
  })
  k.update(drowned, {
    imageIds: [
      pic(glow({ seed: 53, bg: ['#3a4450', '#0d1014'], glow: '#c8d6e0', shape: 'orb' }), 800, 600),
    ],
  })
  k.update(nightNo, {
    imageIds: [
      pic(glow({ seed: 54, bg: ['#262019', '#070605'], glow: '#d9a35b', shape: 'bell' }), 800, 600),
    ],
  })
  tags(ember, ['magic'])
  tags(grey, ['weather', 'danger'])

  /* ================================================================ */
  /* The novel                                                          */
  /* ================================================================ */

  const novel = ops.createProject(
    k.doc,
    {
      title: 'The Last Lamplighter',
      kind: 'novel',
      description: `When the magistrate replaces the lamps with steam engines, ${m(wren)} — the last apprentice lamplighter — must find out what he’s bargained with before the fog comes in.`,
    },
    ctx,
  )
  k.apply(novel.patches)
  const novelId = novel.project.id

  /* Events (a timeline) */
  const event = (
    title: string,
    summary: string,
    date: [string, number],
    where: Entity,
    happened: string,
    consequences: string,
    container?: ID,
  ) => {
    const e = make('event', title, summary, container)
    set(e, 'date', k.when(date[0], date[1]))
    refLink(e, 'where', where)
    fill(e, { 'What happened': happened, Consequences: consequences })
    return e
  }
  const founding = event(
    'The founding of the Guild',
    'The first lamps are lit on the harbour wall.',
    ['Year 1', 1],
    port,
    'After the first great fog, the glassblowers of Port Ember light emberglass lamps along the harbour and the Drowned turn back.',
    'Every town on the coast asks for lamps. The Lamplighters’ Guild is born.',
  )
  const noLights = event(
    'The Night of No Lights',
    'Every lamp on the coast goes out at once.',
    ['Year 372, Longest Night', 372],
    coast,
    'A storm and a fog together — and the Guildmaster puts out the lamps on the Ferryman’s word.',
    'Hundreds lost. The First Lantern hidden. The Council’s distrust of the Guild begins.',
  )
  const lost = event(
    'Mara vanishes',
    'The keeper of Cinder Light rows into the Grey.',
    ['Year 402, midwinter', 402],
    cinder,
    'Mara hears a voice she knows in the fog and rows out after it. Her boat is found empty on Gullhaven shingle.',
    'Cinder Light goes dark. Wren goes to live with Bram.',
  )
  const engines = event(
    'The fog engines unveiled',
    'The Council shows off Juno’s steam engines.',
    ['Year 412, day 2', 412.02],
    hall,
    'The magistrate announces that steam fog-engines will replace the Guild’s lamps by winter.',
    'The Guild is given notice. Wren starts asking questions.',
    novelId,
  )
  const longDark = event(
    'The Long Dark',
    'The night the city’s lamps are put out.',
    ['Year 412, day 10', 412.1],
    port,
    'On Crane’s order, every emberglass lamp in Port Ember is put out — and the Grey comes in.',
    'The Drowned walk the streets until Cinder Light is lit again.',
    novelId,
  )
  link(noLights, bram, 'involves')
  link(lost, mara, 'involves')
  link(engines, crane, 'involves')
  link(engines, juno, 'involves')
  link(longDark, crane, 'caused by')
  link(founding, guild, 'involves')
  tags(longDark, ['climax'])

  /* Notes */
  const names = make('note', 'Names for the coast', 'Names for people, places and streets.')
  set(
    names,
    'body',
    k.bullets(
      [
        'Bird names for coastfolk',
        ['Wren, Tamsin (“twin”), Kittiwake, Linnet', 'Surnames: Calloway, Reyes, Hollow'],
      ],
      [
        'Places still to name',
        ['The cove where Mara’s boat was found', 'The street with the oldest lamp'],
      ],
      `${m(port)} streets are “stairs”: Wick Stair, Oil Stair, Bell Stair`,
    ),
  )
  const sequel = make('note', 'Ideas for book two', 'Threads left loose on purpose.')
  set(
    sequel,
    'body',
    k.bullets(
      [
        `What happens to ${m(juno)} after the Long Dark?`,
        ['Does she rebuild the engines to burn emberglass?'],
      ],
      `${m(tamsin)}’s father and what he saw in the Grey`,
      [`The Ferryman isn’t finished`, [`It knows ${m(wren)}’s name — how?`]],
    ),
  )
  tags(sequel, ['later'])

  /* Sources: the research behind the book (D116) */
  const quotes = (e: { id: string }, list: Array<[string, string]>) =>
    k.apply(
      ops.setFieldByKey(
        k.doc,
        e.id,
        { key: 'quotes', label: 'Quotes', kind: 'outline' },
        { nodes: list.map(([text, cite]) => ({ id: ctx.newId(), text, cite, children: [] })) },
        ctx,
      ),
    )
  const lamplighters = make(
    'source',
    'Lamplighter',
    'An encyclopedia article on the people who lit the street lamps.',
  )
  fill(lamplighters, {
    author: 'Wikipedia contributors',
    link: 'https://en.wikipedia.org/wiki/Lamplighter',
    Date: k.day(-40),
    'Key points':
      'Lamplighters lit the street lamps at dusk and put them out at dawn, on foot, with a long pole that carried a small flame and a hook to open the lamp. Most of the job disappeared when lamps went electric.',
  })
  link(lamplighters, bram, 'about')
  link(lamplighters, guild, 'about')
  const longfellow = make(
    'source',
    'The Lighthouse',
    'Longfellow’s poem about a light that never goes out. The feeling the book is after.',
  )
  fill(longfellow, {
    author: 'Henry Wadsworth Longfellow',
    link: 'https://en.wikipedia.org/wiki/Henry_Wadsworth_Longfellow',
    Date: k.when('1850', 1850),
    'Key points':
      'A lighthouse keeps its promise to the ships whatever the weather. Use for the last chapter: the lamps lit again after the Long Dark.',
  })
  quotes(longfellow, [
    [
      'The rocky ledge runs far into the sea, / And on its outer point, some miles away, / The lighthouse lifts its massive masonry',
      'first verse',
    ],
    [
      'Steadfast, serene, immovable, the same / Year after year, through all the silent night',
      'later verse',
    ],
  ])
  link(longfellow, longDark, 'about')
  tags(longfellow, ['tone'])

  /* ---------- The plan ---------- */
  k.apply(startPlan(k.doc, novelId, 'blank', ctx).patches)
  const planId = k.doc.projects[novelId]!.planId!
  const id = () => ctx.newId()
  const mood = id()
  const weather = id()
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

  const tEngines = id()
  const tMother = id()
  const tJuno = id()

  const s1 = scene('Wren’s last round', {
    when: 'Year 412, day 1, evening',
    povId: wren.id,
    placeId: port.id,
    cast: [wren.id, bram.id, tamsin.id],
    status: 'done',
    summary: `${m(wren)} lights the harbour wall with ${m(bram)} watching, and ${m(tamsin)} heckling from a boat.`,
    purpose: 'Show the city, the lamps, and how much Wren loves the work.',
    conflict: 'Bram says it may be her last round — the Council has plans.',
    description: 'Golden lamps coming on one by one against a violet sky.',
    extra: { [mood]: 'Warm, proud', [weather]: 'Clear, cold' },
  })
  const s2 = scene('The magistrate’s announcement', {
    when: 'Year 412, day 2, morning',
    povId: wren.id,
    placeId: hall.id,
    cast: [wren.id, crane.id, juno.id, fenn.id],
    threads: [tEngines, tJuno],
    eventId: engines.id,
    status: 'done',
    keyEvent: true,
    summary: `${m(crane)} tells the Guild its lamps will be replaced by ${m(juno)}’s fog engines before winter.`,
    purpose: 'The inciting incident: the Guild’s world ends.',
    conflict: 'Wren speaks out of turn and makes an enemy of Juno in one sentence.',
    extra: { [mood]: 'Shocked', [weather]: 'Rain' },
  })
  const s3 = scene('Mara teaches Wren to trim a wick', {
    when: 'Year 402, midwinter',
    povId: wren.id,
    placeId: cinder.id,
    cast: [mara.id, wren.id],
    threads: [tMother],
    status: 'drafted',
    summary: 'A flashback: seven-year-old Wren in the lamp room, the night before Mara vanishes.',
    purpose: 'Show what Wren lost, and plant the voice in the fog.',
    description: 'The only warm, safe scene on the Rock.',
    extra: { [mood]: 'Tender', [weather]: 'Fog rolling in' },
  })
  const s4 = scene('Stories at the Drowned Bell', {
    when: 'Year 412, day 2, night',
    povId: wren.id,
    placeId: bell.id,
    cast: [wren.id, tamsin.id],
    threads: [tMother],
    status: 'drafted',
    summary:
      'A Gullhaven fisher swears he saw a light burning in Cinder Light — which has been dark for ten years.',
    purpose: 'Give Wren a reason to go to the Rock.',
    conflict: 'Tamsin doesn’t want her to go.',
    extra: { [mood]: 'Rowdy, then hushed', [weather]: 'Fog' },
  })
  const s5 = scene('The first engine is lit', {
    when: 'Year 412, day 5, evening',
    povId: wren.id,
    placeId: port.id,
    cast: [wren.id, juno.id, crane.id],
    threads: [tEngines, tJuno],
    keyEvent: true,
    summary:
      'The engine roars and steams on the harbour wall. The fog comes in anyway — and a grey figure walks past it.',
    purpose: 'Prove the engines don’t work; only Wren sees it.',
    conflict: 'Nobody believes her. Juno almost does.',
    extra: { [mood]: 'Uneasy', [weather]: 'Sudden fog' },
  })
  const s6 = scene('Juno’s father’s letters', {
    when: 'Year 412, day 5, night',
    povId: juno.id,
    placeId: craneHouse.id,
    cast: [juno.id],
    threads: [tEngines, tJuno],
    summary: `${m(juno)} finds letters in her father’s desk, addressed to “the Ferryman”.`,
    purpose: 'Let the reader know what Crane is doing before Wren does.',
    conflict: 'She could take them to the Guild. She puts them back.',
    extra: { [mood]: 'Dread', [weather]: 'Fog' },
  })
  const s7 = scene('Rowing to Cinder Rock', {
    when: 'Year 412, day 7, dawn',
    povId: wren.id,
    placeId: cinder.id,
    cast: [wren.id, tamsin.id],
    threads: [tMother],
    summary:
      'Wren and Tamsin row out at slack tide. In the lamp room: Mara’s logbook, and its last entry.',
    purpose: 'Bring Wren home to the Rock; find the first real clue.',
    extra: { [mood]: 'Eerie', [weather]: 'Calm, grey' },
  })
  const s8 = scene('The Ferryman', {
    when: 'Year 412, day 7, night',
    povId: wren.id,
    placeId: cinder.id,
    cast: [wren.id, ferryman.id],
    threads: [tMother, tEngines],
    keyEvent: true,
    summary: `${m(ferryman)} comes for the lighthouse and finds Wren. It offers her mother back — for one night of darkness.`,
    purpose: 'Midpoint: the real stakes, and Wren’s temptation.',
    conflict: 'She wants to say yes.',
    extra: { [mood]: 'Terrifying, quiet', [weather]: 'Thick fog' },
  })
  const s9 = scene('Bram’s confession', {
    when: 'Year 412, day 8, morning',
    povId: wren.id,
    placeId: hall.id,
    cast: [wren.id, bram.id],
    threads: [tEngines],
    summary: `${m(bram)} tells the truth about ${m(nightNo)} — and where he hid ${m(lantern)}.`,
    purpose: 'Arm Wren; deepen Bram.',
    extra: { [mood]: 'Raw', [weather]: 'Rain' },
  })
  const s10 = scene('Lights out', {
    when: 'Year 412, day 10, dusk',
    povId: wren.id,
    placeId: port.id,
    cast: [wren.id, crane.id, fenn.id],
    threads: [tEngines],
    eventId: longDark.id,
    keyEvent: true,
    summary:
      'The Council orders every emberglass lamp put out. The fog rolls in behind the last one.',
    purpose: 'Crisis: the worst has happened.',
    conflict: 'Fenn obeys. Wren is arrested for trying to stop him.',
    extra: { [mood]: 'Despair', [weather]: 'Fog' },
  })
  const s11 = scene('Juno chooses', {
    when: 'Year 412, day 10, night',
    povId: juno.id,
    placeId: craneHouse.id,
    cast: [juno.id, tamsin.id],
    threads: [tJuno],
    summary: 'Juno steals the cell keys from her father’s desk and gives them to Tamsin.',
    purpose: 'Turn Juno.',
    description:
      'Left in on purpose for the example: Tamsin is also at Cinder Light this same night — the continuity checks spot it.',
    extra: { [mood]: 'Defiant', [weather]: 'Fog' },
  })
  const s12 = scene('The last lamplighter', {
    when: 'Year 412, day 10, night',
    povId: wren.id,
    placeId: cinder.id,
    cast: [wren.id, tamsin.id, ferryman.id, mara.id],
    threads: [tMother, tEngines, tJuno],
    keyEvent: true,
    summary:
      'Wren lights Cinder Light with the First Lantern. Her mother’s voice asks her not to. She lights it anyway.',
    purpose: 'Climax: Wren lets her mother go and saves the city.',
    extra: { [mood]: 'Fierce, then grief', [weather]: 'Fog breaking' },
    songs: [
      {
        id: id(),
        title: 'The Parting Glass',
        artist: 'Traditional',
        note: 'For the last thing Mara says.',
      },
    ],
  })
  const s13 = scene('Morning on the coast', {
    when: 'Year 412, day 11, morning',
    povId: wren.id,
    placeId: gull.id,
    cast: [wren.id, tamsin.id, juno.id, bram.id],
    summary:
      'The fog lifts. The Guild names Wren keeper of Cinder Light; Juno starts redesigning her engines.',
    purpose: 'Resolution.',
    extra: { [mood]: 'Hopeful', [weather]: 'Bright' },
  })
  s7.imageIds = [
    pic(
      landscape({
        seed: 61,
        sky: ['#8a98a8', '#d7dde3'],
        bands: ['#6f7f8f', '#55657a', '#3c4b5c'],
        lighthouse: { x: 0.62 },
        fog: '#eef1f4',
      }),
      1200,
      700,
    ),
  ]

  // Connections between parts (D50).
  const linkTo = (from: PlanNode, to: PlanNode, kind: string): PlanLink => {
    const l = { id: id(), toId: to.id, kind }
    from.links = [...(from.links ?? []), l]
    return l
  }
  linkTo(s3, s12, 'foreshadows')
  linkTo(s9, s3, 'flashback to')
  linkTo(s5, s10, 'leads to')
  linkTo(s11, s6, 'pays off')
  linkTo(s8, s12, 'mirrors')
  linkTo(s11, s12, 'happens alongside')

  // Drafted prose, with earlier versions of the first scene.
  s1.draft = [
    'The harbour wall had forty-one lamps, and Wren Calloway knew every one of them by name.',
    'She went along it the way her mother had taught her to climb the lighthouse stair: without looking down, without hurrying, one hand always on something solid. The pole on her shoulder was taller than she was. At the top of it, the little brass hook caught each lamp’s ring and tipped it open, and the wick took the flame from her taper the way a cat takes a stroke — as if it had been waiting.',
    'Behind her, the lamps came on one by one, gold against a violet sky.',
    '“Crooked!” Tamsin yelled from a boat below. “That one’s crooked!”',
    '“It’s not crooked.” Wren didn’t look down. “You’re crooked.”',
    'At the end of the wall Bram was waiting with his hands in his pockets and the look he wore when there was bad news he hadn’t decided how to say.',
    '“Good round,” he said. “Might be your last, girl.”',
  ].join('\n\n')
  s1.draftAt = ctx.now() - 2 * 3_600_000
  s1.revisions = [
    {
      id: id(),
      at: ctx.now() - 6 * DAY,
      text: 'Wren lit the harbour lamps. Bram was waiting at the end. “Might be your last,” he said.',
    },
    {
      id: id(),
      at: ctx.now() - 2 * DAY,
      text: 'The harbour wall had forty-one lamps, and Wren knew every one.\n\nBehind her, the lamps came on gold against the sky. Tamsin yelled from a boat that one was crooked.\n\nAt the end of the wall Bram was waiting. “Good round,” he said. “Might be your last.”',
      note: 'Added Tamsin',
    },
  ]
  s2.draft = [
    'The Lamplighters’ Hall had never held so many people, and never so quietly.',
    'Selwyn Crane stood on the dais where the Guildmaster usually stood — Aldous Fenn was down among the rest of them, hat in his hands — and he did not raise his voice once. He did not need to. Beside him, under a sheet, something the size of a cart ticked and hissed as it cooled.',
    '“By winter,” he said, “Port Ember will be the first city in the world lit by steam.”',
    'He pulled the sheet away. The engine was all brass and copper pipe, beautiful in the way a knife is beautiful, and his daughter Juno, tall beside it — red hair, goggles pushed up into it — was watching the crowd the way Wren watched a lamp she wasn’t sure of.',
    '“And what,” said Wren, before anyone could stop her, “does it do about the dead?”',
  ].join('\n\n')
  s3.draft = [
    'The lamp room at the top of Cinder Light was the warmest place in the world.',
    '“Not too short,” said her mother, guiding Wren’s hands on the scissors. “A short wick starves. A long wick smokes. You want it just long enough to burn all night and not one hair more.”',
    'Outside, the fog was coming in. Wren could see it climbing the glass like milk.',
    '“Mama. Someone’s calling.”',
    'Mara went very still. Then she smiled, and took the scissors, and said, “That’s just the wind, love,” in a voice Wren would spend ten years trying to believe.',
  ].join('\n\n')
  s4.draft = [
    'Old Gannet had been drinking since noon and talking since one, but when the Drowned Bell rang over the door, even he stopped.',
    'The whole room waited. The bell swung once more, and was still.',
    '“Cinder Light,” Gannet said into the silence. “I saw it last night. Burning.”',
    'Tamsin’s hand found Wren’s wrist under the table, hard.',
    '“Nobody’s kept Cinder Light in ten years,” someone said.',
    '“I know,” said Gannet. “That’s why I’m drinking.”',
  ].join('\n\n')
  s7.draft =
    'The logbook was on the desk where her mother had left it, swollen with damp. Wren turned to the last page with fingers that wouldn’t quite work. Her mother’s handwriting, steady to the end: Fog at dusk. A voice I know. He asked me for the dark.'
  s8.draft = [
    'It came up the stair without a sound — not a footstep, not a creak — and stopped in the doorway of the lamp room, just outside the circle of her hand-lamp.',
    '“Wren,” said the Ferryman. “You look like her.”',
    '“How do you know my name?”',
    'It didn’t answer that. It never would. “One night,” it said instead. “One night with no lights on this coast, and I will row your mother home to you myself.”',
  ].join('\n\n')

  const momentsWren: ArcMoment[] = [
    {
      id: id(),
      sceneId: s2.id,
      kind: 'Setback',
      text: 'Learns the Guild will be closed',
      shift: -1,
    },
    {
      id: id(),
      sceneId: s7.id,
      kind: 'Revelation',
      text: 'Reads her mother’s last entry',
      shift: 1,
    },
    {
      id: id(),
      sceneId: s8.id,
      kind: 'Turning point',
      text: 'Is offered her mother back',
      shift: -1,
    },
    {
      id: id(),
      sceneId: s10.id,
      kind: 'Setback',
      text: 'Arrested as the lights go out',
      shift: -1,
    },
    {
      id: id(),
      sceneId: s12.id,
      kind: 'Decision',
      text: 'Lights the lamp and lets Mara go',
      shift: 2,
    },
    {
      id: id(),
      sceneId: s13.id,
      kind: 'Victory',
      text: 'Becomes keeper of Cinder Light',
      shift: 1,
    },
  ]

  k.apply(
    updatePlan(
      k.doc,
      planId,
      {
        premise:
          'What if the only thing keeping the dead out of a city was its lamps — and the man in charge wanted them switched off?',
        synopsis: [
          'Seventeen-year-old Wren Calloway is the last apprentice in the Lamplighters’ Guild of Port Ember, where emberglass lamps keep the drowned dead out of the fog. When Magistrate Selwyn Crane announces that his daughter Juno’s steam engines will replace the lamps, the Guild is finished — and Wren is the only one who sees the fog walk straight past the first engine.',
          'A fisher’s story sends Wren and her best friend Tamsin to Cinder Light, the lighthouse her mother vanished from ten years ago. There Wren finds her mother’s last words — “He asked me for the dark” — and meets the Ferryman, who offers her mother back for a single night of darkness. Her old teacher Bram confesses what really happened on the Night of No Lights, and where he hid the First Lantern.',
          'Crane, who has made the same bargain for his own lost wife, orders every lamp put out. As the Drowned walk into the city, Juno turns against her father and frees Wren, and Wren lights Cinder Light with the First Lantern — even as her mother’s voice begs her not to. At dawn the fog lifts, and Wren becomes the keeper of the Rock.',
        ].join('\n\n'),
        genre: 'Fantasy · Gothic · Young adult',
        themes: ['Grief', 'Tradition and progress', 'Letting go', 'Duty'],
        conflict:
          'Wren wants her mother back; Crane wants his wife back; the Ferryman needs only one night of darkness to bring every one of the drowned ashore.',
        fields: [
          { id: mood, label: 'Mood' },
          { id: weather, label: 'Weather' },
        ],
        wordGoal: 85_000,
        outline: {
          nodes: [
            unit(
              'act',
              'Act One — The Apprentice',
              'The lamps, the Guild, and the man who wants them gone.',
              [
                unit(
                  'chapter',
                  'Chapter 1 — Lamps at Dusk',
                  'The city lit, and the news that ends it.',
                  [s1, s2],
                ),
                unit('chapter', 'Chapter 2 — What the Fog Took', 'Mara, then and now.', [s3, s4]),
              ],
              {
                purpose: 'Set up the world and Wren’s loss.',
                extra: { [mood]: 'Warm turning cold' },
              },
            ),
            unit(
              'act',
              'Act Two — The Engines',
              'Steam, letters, the Rock — and the Ferryman’s offer.',
              [
                unit(
                  'chapter',
                  'Chapter 3 — Steam and Iron',
                  'The engines fail; Juno finds out why.',
                  [s5, s6],
                ),
                unit('chapter', 'Chapter 4 — Cinder Rock', 'Home, a bargain, and a confession.', [
                  s7,
                  s8,
                  s9,
                ]),
              ],
              { purpose: 'Raise the stakes; tempt Wren.', extra: { [mood]: 'Uneasy' } },
            ),
            unit(
              'act',
              'Act Three — The Long Dark',
              'The lights go out, and one comes back on.',
              [
                unit('chapter', 'Chapter 5 — Lights Out', 'The worst night.', [s10, s11]),
                unit('chapter', 'Chapter 6 — The Last Lamplighter', 'The lamp, and the morning.', [
                  s12,
                  s13,
                ]),
              ],
              { purpose: 'Climax and resolution.', extra: { [mood]: 'Fierce, then gentle' } },
            ),
          ],
        },
        unplaced: [
          scene('Tamsin’s father walks into the fog', {
            summary:
              'Somewhere in the Long Dark, Tamsin sees her father go out to meet the Drowned.',
            purpose: 'Give Tamsin her own loss — where does it fit?',
          }),
        ],
        threads: [
          {
            id: tEngines,
            name: 'The fog engines',
            color: 'blue',
            description: 'Steam against the Grey — and what Crane is really doing.',
          },
          {
            id: tMother,
            name: 'Mara’s fate',
            color: 'violet',
            description: 'What happened at Cinder Light ten years ago.',
          },
          {
            id: tJuno,
            name: 'Wren & Juno',
            color: 'rose',
            description: 'Rivals who have to trust each other.',
          },
        ],
        clues: [
          {
            id: id(),
            text: 'A light burning in Cinder Light, which no one keeps',
            plantedIn: s4.id,
            revealedIn: s8.id,
          },
          { id: id(), text: 'The fog walks past the engine', plantedIn: s5.id, revealedIn: s10.id },
          {
            id: id(),
            text: 'Letters addressed to “the Ferryman”',
            plantedIn: s6.id,
            revealedIn: s11.id,
          },
          // Left open on purpose — the continuity checks point it out.
          { id: id(), text: 'The Ferryman knows Wren’s name', plantedIn: s8.id, revealedIn: null },
        ],
        arcs: [
          {
            id: id(),
            entityId: wren.id,
            start: 'Lives for finding her mother',
            end: 'Lets her go, and keeps the light',
            want: 'Her mother back',
            need: 'To grieve, and to choose the living',
            flaw: 'Won’t ask for help',
            conflict: 'Love for her mother against duty to the city',
            shape: 'Positive — they grow',
            moments: momentsWren,
          },
          {
            id: id(),
            entityId: juno.id,
            start: 'Builds whatever her father asks',
            end: 'Builds what’s right',
            want: 'Her father’s pride',
            need: 'To trust her own judgement',
            flaw: 'Trusts machines more than people',
            conflict: 'Family against conscience',
            shape: 'Positive — they grow',
            moments: [
              {
                id: id(),
                sceneId: s5.id,
                kind: 'Conflict',
                text: 'Sees the fog pass her engine',
                shift: -1,
              },
              { id: id(), sceneId: s6.id, kind: 'Revelation', text: 'Finds the letters', shift: 1 },
              { id: id(), sceneId: s11.id, kind: 'Decision', text: 'Frees Wren', shift: 2 },
            ],
          },
          {
            id: id(),
            entityId: crane.id,
            start: 'A grieving man with a plan',
            end: 'A man who traded a city for a ghost',
            want: 'His wife back',
            need: 'To let her rest',
            flaw: 'Certainty',
            shape: 'Negative — they fall',
            moments: [
              {
                id: id(),
                sceneId: s2.id,
                kind: 'Decision',
                text: 'Announces the engines',
                shift: -1,
              },
              {
                id: id(),
                sceneId: s10.id,
                kind: 'Decision',
                text: 'Orders the lights out',
                shift: -2,
              },
            ],
          },
        ],
      },
      ctx,
    ),
  )

  /* The plot board, with what-ifs */
  const board = startStoryMap(k.doc, novelId, ctx)
  k.apply(board.patches)
  const cards = nodesOf(k.doc, board.map.id)
  const cardFor = (n: PlanNode) => cards.find((c) => c.planNodeId === n.id)!
  const idea = (text: string, x: number, y: number) => {
    const r = addNode(k.doc, { mapId: board.map.id, text, x, y, color: 'amber' }, ctx)
    k.apply(r.patches)
    return r.node
  }
  const line = (fromId: ID, toId: ID, label: string) =>
    k.apply(connectNodes(k.doc, fromId, toId, ctx, label).patches)
  const w1 = idea('What if Bram made the first bargain, not the Guildmaster?', 520, -160)
  line(w1.id, cardFor(s9).id, 'what if…')
  const w2 = idea('What if Juno’s engine could burn emberglass?', 1500, -160)
  line(w2.id, cardFor(s13).id, 'sets up')
  line(cardFor(s6).id, cardFor(s11).id, 'causes')
  line(cardFor(s8).id, cardFor(s12).id, 'pays off')
  idea('Maybe: the First Lantern is Mara’s now', 1700, 540)

  /* The drafted scenes become documents in the Writing Studio (D69) */
  const lifted = liftDrafts(
    k.doc.space.id,
    Object.values(k.doc.plans),
    k.doc.projects,
    Object.values(k.doc.documents),
    ctx.newId,
    ctx.now(),
  )
  k.apply([
    ...lifted.plans.map((p) => ({
      table: 'plans' as const,
      id: p.id,
      before: k.doc.plans[p.id]!,
      after: p,
    })),
    ...lifted.documents.map((d) => ({
      table: 'documents' as const,
      id: d.id,
      before: null,
      after: d,
    })),
  ])
  const sceneDoc = (n: PlanNode) => lifted.documents.find((d) => d.planNodeId === n.id)!
  k.apply(
    updateDocument(
      k.doc,
      sceneDoc(s1).id,
      { status: 'done', favorite: true, tags: ['act one'] },
      ctx,
    ),
  )
  k.apply(updateDocument(k.doc, sceneDoc(s2).id, { status: 'done', tags: ['act one'] }, ctx))
  k.apply(
    updateDocument(
      k.doc,
      sceneDoc(s8).id,
      { status: 'revising', goal: 1200, tags: ['midpoint'] },
      ctx,
    ),
  )

  /* Cover, mood board, playlist and target */
  const novelCover = pic(
    landscape({
      seed: 71,
      sky: ['#0f1730', '#3b3f6b'],
      bands: ['#2a3352', '#1d2540', '#11172b'],
      lighthouse: { x: 0.5, beam: '#ffd27a' },
      stars: true,
      fog: '#9aa6c2',
    }),
    1200,
    700,
  )
  const mood1 = pic(
    landscape({
      seed: 72,
      sky: ['#5b6b7c', '#c0c8d0'],
      bands: ['#4a5a6b', '#36465a'],
      fog: '#e8ecf0',
    }),
    1200,
    700,
  )
  const mood2 = pic(
    glow({ seed: 73, bg: ['#2b1a10', '#080503'], glow: '#ffb347', shape: 'lantern' }),
    800,
    600,
  )
  const mood3 = pic(
    landscape({
      seed: 74,
      sky: ['#20263f', '#6d5a7a'],
      bands: ['#30385a', '#222944'],
      town: { band: 0, color: '#ffcf7a' },
      orb: { color: '#f6e3b4', x: 0.8, y: 0.25, r: 30 },
    }),
    1200,
    700,
  )
  const moodboard: MoodItem[] = [
    { id: id(), kind: 'image', imageId: mood1, text: 'The Grey coming in' },
    { id: id(), kind: 'image', imageId: mood2, text: 'Every lamp is someone’s promise' },
    { id: id(), kind: 'color', color: '#1b2340', text: 'Night sea' },
    { id: id(), kind: 'color', color: '#f2b544', text: 'Emberglass' },
    { id: id(), kind: 'color', color: '#c8cfdc', text: 'Fog' },
    { id: id(), kind: 'image', imageId: mood3, text: 'Port Ember at dusk' },
    { id: id(), kind: 'words', text: 'Salt, smoke, and the hush before the lamps go out.' },
    { id: id(), kind: 'words', text: '“Lit?” “Lit.”' },
  ]
  k.apply(
    ops.updateProject(
      k.doc,
      novelId,
      {
        coverImageId: novelCover,
        moodboard,
        songs: k.songs([
          { title: 'Bright Morning Stars', artist: 'Traditional', note: 'Wren on her rounds.' },
          {
            title: 'Blow the Wind Southerly',
            artist: 'Traditional',
            note: 'Waiting for boats to come home.',
          },
          { title: 'The Parting Glass', artist: 'Traditional', note: 'The climax.' },
          { title: 'Shenandoah', artist: 'Traditional', note: 'Mara, across the water.' },
        ]),
      },
      ctx,
    ),
  )
  const target = dayToIso(dayNumber(new Date(ctx.now())) + 150)
  k.apply(setProjectTarget(k.doc, novelId, { wordTarget: 85_000, targetDate: target }, ctx))

  /* ================================================================ */
  /* The short film, with its script                                    */
  /* ================================================================ */

  const film = ops.createProject(
    k.doc,
    {
      title: 'The Ferryman’s Bargain',
      kind: 'film',
      description: `A ten-minute film: the night ${m(mara)} rowed into the fog.`,
    },
    ctx,
  )
  k.apply(film.patches)
  const filmId = film.project.id
  const script = fromFountain(
    [
      'Title: The Ferryman’s Bargain',
      'Credit: Written by',
      'Author: The Lantern Coast example',
      'Draft date: First draft',
      '',
      'EXT. CINDER ROCK - NIGHT',
      '',
      'Fog climbs the lighthouse like milk up glass. High above, the lamp turns: one white flash, then ten seconds of dark.',
      '',
      'INT. CINDER LIGHT - LAMP ROOM - CONTINUOUS',
      '',
      'MARA CALLOWAY (38) trims a wick. Her daughter WREN (7) sleeps curled in a coat on the floor.',
      '',
      'A VOICE drifts up from the sea.',
      '',
      'VOICE (O.S.)',
      'Mara.',
      '',
      'Mara freezes. Looks at Wren. Looks at the window.',
      '',
      'MARA',
      '(whispering)',
      'That’s not possible.',
      '',
      'EXT. CINDER ROCK - LANDING - MOMENTS LATER',
      '',
      'Mara unties the rowing boat. In the fog, a second boat waits, and a TALL SHAPE stands in it.',
      '',
      'THE FERRYMAN',
      'One night of dark, keeper. That’s all I ask.',
      '',
      'MARA',
      'Then you’ll have to ask someone else.',
      '',
      'She rows out into the Grey anyway — toward the voice.',
      '',
      'FADE OUT.',
    ].join('\n'),
  )
  const scriptDoc = createDocument(
    k.doc,
    {
      title: 'The Ferryman’s Bargain — script',
      kind: 'screenplay',
      projectId: filmId,
      settings: { titlePage: script.titlePage, sceneNumbers: true },
    },
    ctx,
  )
  k.apply(scriptDoc.patches)
  k.apply(setContent(k.doc, scriptDoc.document.id, script.content, ctx))
  k.apply(
    updateDocument(k.doc, scriptDoc.document.id, { status: 'draft', tags: ['short film'] }, ctx),
  )
  k.apply(
    ops.updateProject(
      k.doc,
      filmId,
      {
        coverImageId: pic(
          landscape({
            seed: 81,
            sky: ['#6f7a86', '#c3cad1'],
            bands: ['#56616d', '#3e4853'],
            lighthouse: { x: 0.7, beam: '#fff1c4' },
            fog: '#eceff2',
          }),
          1200,
          700,
        ),
      },
      ctx,
    ),
  )
  link(mara, ferryman, 'refuses', { notes: 'In the short film.' })

  /* ================================================================ */
  /* Writing outside the stories                                        */
  /* ================================================================ */

  const world = k.folder('World notes', null)
  const c1 = id()
  const c2 = id()
  const letter = k.write(
    'A letter Wren never sends',
    'journal',
    { parentId: world.id },
    body(
      heading('Mama —', 2),
      para(
        'Bram says I should write to you, since I can’t stop talking to you anyway. So: I lit the harbour wall tonight, all forty-one, and ',
        commented('not one of them was crooked', c1),
        ', whatever Tamsin says.',
      ),
      para(
        'There’s a man on the Council who wants to put the lamps out. ',
        commented('I think he’s afraid of the dark the way we’re afraid of the sea', c2),
        ' — like it owes him something.',
      ),
      para('I keep your hand-lamp by my bed. The chimney’s cracked. I won’t fix it.'),
      para(italic('— W.')),
    ),
    { tags: ['Wren', 'voice'], favorite: true },
  )
  k.comment(
    letter,
    c1,
    'Lovely — this callback to the first scene really works.',
    'not one of them was crooked',
    ['Thanks! Should Tamsin read this letter one day?'],
  )
  k.comment(
    letter,
    c2,
    'Is this too knowing for Wren this early?',
    'I think he’s afraid of the dark the way we’re afraid of the sea',
  )
  k.version(
    letter,
    3,
    body(
      para(
        'Mama — I lit the harbour wall tonight. There’s a man who wants the lamps out. I keep your lamp by my bed.',
      ),
    ),
    'First go',
  )
  k.write(
    'Coastfolk sayings',
    'notes',
    { parentId: world.id },
    body(
      heading('Sayings and curses'),
      quote(para('“May your wick hold.” — a blessing; said at partings.')),
      quote(para('“Grey take it.” — a curse; never said in fog.')),
      para(
        '“Lit?” / “Lit.” — the greeting. To answer “dark” is a terrible joke or a terrible omen.',
      ),
    ),
    { tags: ['worldbuilding'] },
  )
  k.write(
    'Character interview',
    'notes',
    { template: true },
    body(
      heading('Character interview', 1),
      para(bold('Name: ')),
      para(bold('What do they want more than anything? ')),
      para(bold('What would they never do? ')),
      para(bold('What do they carry in their pockets? ')),
      para(bold('Who did they lose? ')),
    ),
  )

  /* Daily writing: two weeks of words and a goal (D72) */
  k.writingLog([420, 0, 650, 510, 300, 0, 0, 880, 540, 610, 0, 720, 495, 380], 500)

  /* ================================================================ */
  /* Maps                                                               */
  /* ================================================================ */

  /* A brainstorm that branches from a centre */
  const brain = createMap(k.doc, { title: 'What is the Grey?', style: 'branches' }, ctx)
  k.apply(brain.patches)
  const centre = brain.centre!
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
  k.apply([
    {
      table: 'mapNodes',
      id: centre.id,
      before: k.doc.mapNodes[centre.id]!,
      after: { ...k.doc.mapNodes[centre.id]!, entityId: grey.id },
    },
  ])
  const b1 = branch(centre.id, 'Where does it come from?', undefined, 'blue')
  branch(b1.id, 'The sea floor, where the drowned sleep')
  branch(b1.id, 'Grief — the more mourners, the thicker it gets?')
  const b2 = branch(centre.id, 'Who walks in it', undefined, 'violet')
  branch(b2.id, '', drowned.id)
  branch(b2.id, '', ferryman.id)
  const b3 = branch(centre.id, 'What stops it', undefined, 'amber')
  branch(b3.id, '', ember.id)
  branch(b3.id, '', lantern.id)
  branch(b3.id, 'Not steam (Juno finds out)')
  const b4 = branch(centre.id, 'Big questions', undefined, 'rose')
  branch(b4.id, 'Could someone choose to walk into it?')
  branch(b4.id, 'Is Mara still in there?')

  /* A drawn map of the coast, which opens into a map of the city (D61) */
  const region = createAtlas(
    k.doc,
    { title: 'The Lantern Coast', look: 'illustrated', placeId: coast.id },
    ctx,
  )
  k.apply(region.patches)
  const town = createAtlas(
    k.doc,
    { title: 'Port Ember', look: 'town', placeId: port.id, storyId: novelId },
    ctx,
  )
  k.apply(town.patches)
  const R = (name: string) => layerOf(k.doc, region.map.id, name)
  const T = (name: string) => layerOf(k.doc, town.map.id, name)
  const place = (mapId: ID, items: Placed[]) => k.apply(atlasItem.add(k.doc, mapId, items, ctx))

  place(region.map.id, [
    {
      kind: 'area',
      asset: 'area:sea',
      layer: R('Geography'),
      points: [
        [600, -80],
        [1500, -80],
        [1500, 1180],
        [520, 1180],
        [560, 800],
        [480, 520],
        [620, 260],
      ],
      color: '#5f8fb3',
      fill: '#bcd3e4',
    },
    {
      kind: 'area',
      asset: 'area:land',
      layer: R('Geography'),
      points: [
        [-80, -80],
        [600, -80],
        [620, 260],
        [480, 520],
        [560, 800],
        [520, 1180],
        [-80, 1180],
      ],
      color: '#8a7553',
      fill: '#eadfbf',
    },
    {
      kind: 'area',
      asset: 'area:marsh',
      layer: R('Geography'),
      points: [
        [80, 60],
        [380, 40],
        [430, 200],
        [200, 260],
        [60, 190],
      ],
      label: 'The Saltmarsh',
      color: '#6e8a5a',
      fill: '#c9d6a8',
    },
    {
      kind: 'area',
      asset: 'area:forest',
      layer: R('Geography'),
      points: [
        [40, 620],
        [260, 600],
        [300, 760],
        [90, 800],
      ],
      label: 'Blackwood',
      color: '#2f7a4a',
      fill: '#a7c49a',
    },
    {
      kind: 'path',
      asset: 'line:river',
      layer: R('Geography'),
      points: [
        [60, 340],
        [220, 420],
        [330, 470],
        [470, 520],
      ],
      label: 'River Wick',
      color: '#4a86c5',
      width: 9,
    },
    {
      kind: 'path',
      asset: 'line:road',
      layer: R('Roads & paths'),
      points: [
        [200, 230],
        [330, 400],
        [380, 520],
        [320, 760],
        [300, 960],
      ],
      label: 'The Coast Road',
      color: '#8f7350',
      width: 8,
      lineStyle: 'double',
    },
    {
      kind: 'path',
      asset: 'line:route',
      layer: R('Roads & paths'),
      points: [
        [500, 520],
        [640, 470],
        [760, 430],
      ],
      label: 'Slack-tide crossing',
      color: '#3f6f9f',
      width: 3,
      lineStyle: 'dotted',
    },
    {
      kind: 'icon',
      asset: 'mountain',
      layer: R('Geography'),
      x: 120,
      y: 470,
      size: 70,
      color: '#7d7163',
      label: 'Grey Fell',
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: R('Buildings'),
      x: 800,
      y: 420,
      size: 60,
      color: '#c0392b',
    },
    {
      kind: 'icon',
      asset: 'lighthouse',
      layer: R('Buildings'),
      x: 640,
      y: 930,
      size: 50,
      color: '#c0392b',
      label: 'Gull Point light',
    },
    {
      kind: 'icon',
      asset: 'harbour',
      layer: R('Buildings'),
      x: 470,
      y: 560,
      size: 56,
      color: '#2f7fc1',
    },
    {
      kind: 'icon',
      asset: 'house',
      layer: R('Buildings'),
      x: 380,
      y: 980,
      size: 44,
      color: '#b8693a',
    },
    {
      kind: 'icon',
      asset: 'danger',
      layer: R('Notes'),
      x: 300,
      y: 130,
      size: 40,
      color: '#c0392b',
      label: 'Fog gathers here',
    },
    {
      kind: 'entry',
      entity: port,
      layer: R('Places'),
      x: 380,
      y: 560,
      size: 80,
      linkMapId: town.map.id,
    },
    { kind: 'entry', entity: cinder, layer: R('Places'), x: 800, y: 340, size: 64 },
    { kind: 'entry', entity: gull, layer: R('Places'), x: 380, y: 1060, size: 64 },
    { kind: 'entry', entity: marsh, layer: R('Places'), x: 240, y: 150, size: 60 },
    { kind: 'entry', entity: wren, layer: R('Characters'), x: 560, y: 470, size: 52 },
    { kind: 'entry', entity: longDark, layer: R('Events'), x: 300, y: 600, size: 50 },
    { kind: 'text', layer: R('Notes'), x: 1050, y: 200, label: 'The Western Sea', size: 40 },
  ])
  k.apply(
    atlasItem.describe(
      k.doc,
      region.map.id,
      'The whole coast, from the Saltmarsh to Gull Point. Double-click Port Ember to open its own map.',
      ctx,
    ),
  )

  place(town.map.id, [
    {
      kind: 'area',
      asset: 'area:sea',
      layer: T('Geography'),
      points: [
        [500, 300],
        [1000, 260],
        [1000, 800],
        [420, 800],
        [380, 520],
      ],
      label: 'The harbour',
      color: '#5f8fb3',
      fill: '#bcd3e4',
    },
    {
      kind: 'path',
      asset: 'line:wall',
      layer: T('Buildings'),
      points: [
        [380, 520],
        [560, 480],
        [700, 420],
      ],
      label: 'Harbour wall (41 lamps)',
      color: '#5e564c',
      width: 5,
    },
    {
      kind: 'path',
      asset: 'line:street',
      layer: T('Roads & paths'),
      points: [
        [80, 120],
        [200, 260],
        [300, 420],
        [380, 520],
      ],
      label: 'Wick Stair',
      color: '#7d7163',
      width: 6,
    },
    {
      kind: 'path',
      asset: 'line:street',
      layer: T('Roads & paths'),
      points: [
        [60, 460],
        [200, 470],
        [380, 520],
      ],
      label: 'Bell Stair',
      color: '#7d7163',
      width: 6,
    },
    {
      kind: 'area',
      asset: 'area:district',
      layer: T('Zones'),
      points: [
        [40, 40],
        [340, 40],
        [360, 300],
        [60, 320],
      ],
      label: 'Old Town',
      color: '#8a5fb0',
      fill: '#8a5fb0',
    },
    {
      kind: 'icon',
      asset: 'lamp',
      layer: T('Notes'),
      x: 470,
      y: 500,
      size: 30,
      color: '#b8902a',
      label: 'The first engine',
    },
    { kind: 'entry', entity: hall, layer: T('Places'), x: 180, y: 220, size: 64 },
    { kind: 'entry', entity: bell, layer: T('Places'), x: 300, y: 500, size: 60 },
    { kind: 'entry', entity: craneHouse, layer: T('Places'), x: 120, y: 620, size: 64 },
    { kind: 'entry', entity: bram, layer: T('Characters'), x: 230, y: 160, size: 44 },
    { kind: 'entry', entity: crane, layer: T('Characters'), x: 70, y: 700, size: 44 },
  ])
  k.apply(
    atlasItem.describe(
      k.doc,
      town.map.id,
      'Port Ember’s streets are stairs. The harbour wall carries forty-one lamps.',
      ctx,
    ),
  )

  /* The space's cover */
  k.apply(ops.updateSpace(k.doc.space, { coverImageId: coverSpace }, ctx))

  const result = k.finish()
  return { ...result, revisions: [...result.revisions, ...lifted.revisions] }
}
