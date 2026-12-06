/**
 * Pictures for the example spaces (D101), drawn as SVG: soft painted-looking
 * landscapes, portraits, a sea chart, crests and glowing objects. Seeded, so
 * an example looks the same every time it's made.
 */

function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const svg = (w: number, h: number, inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A soft grain over everything, so flat colour reads as paint. */
const grain = (w: number, h: number, id: string, opacity = 0.08) =>
  `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${opacity} 0"/></filter><rect width="${w}" height="${h}" filter="url(#${id})"/>`

/** A ridge line across the picture: hills, dunes or waves. */
function ridge(
  w: number,
  h: number,
  base: number,
  amp: number,
  rand: () => number,
  bumps = 6,
): string {
  const step = w / bumps
  let d = `M0 ${h} L0 ${base + (rand() - 0.5) * amp}`
  for (let i = 1; i <= bumps; i++) {
    const x = i * step
    const y = base + (rand() - 0.5) * amp
    const cx = x - step / 2
    const cy = base + (rand() - 0.5) * amp * 1.6
    d += ` Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return `${d} L${w} ${h} Z`
}

export interface LandscapeOptions {
  seed: number
  /** Sky, top to bottom. */
  sky: [string, string]
  /** Bands of land or sea, far to near. */
  bands: string[]
  /** A sun or moon: colour, and where (0–1 across and down). */
  orb?: { color: string; x: number; y: number; r?: number }
  stars?: boolean
  /** A lighthouse on the nearest band, with its beam. */
  lighthouse?: { x: number; beam?: string }
  /** Low fog across the middle. */
  fog?: string
  /** Lit windows of a town on a band (index), as small warm dots. */
  town?: { band: number; color: string }
  width?: number
  height?: number
}

export function landscape(o: LandscapeOptions): string {
  const w = o.width ?? 1200
  const h = o.height ?? 700
  const rand = seeded(o.seed)
  const id = `l${o.seed}`
  let inner = `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.sky[0]}"/><stop offset="1" stop-color="${o.sky[1]}"/></linearGradient>`
  if (o.orb)
    inner += `<radialGradient id="${id}g"><stop offset="0" stop-color="${o.orb.color}" stop-opacity="0.55"/><stop offset="1" stop-color="${o.orb.color}" stop-opacity="0"/></radialGradient>`
  if (o.lighthouse?.beam)
    inner += `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${o.lighthouse.beam}" stop-opacity="0.75"/><stop offset="1" stop-color="${o.lighthouse.beam}" stop-opacity="0"/></linearGradient>`
  inner += `</defs><rect width="${w}" height="${h}" fill="url(#${id}s)"/>`
  if (o.stars)
    for (let i = 0; i < 90; i++)
      inner += `<circle cx="${(rand() * w).toFixed(0)}" cy="${(rand() * h * 0.55).toFixed(0)}" r="${(rand() * 1.6 + 0.4).toFixed(1)}" fill="#fff" opacity="${(rand() * 0.6 + 0.2).toFixed(2)}"/>`
  if (o.orb) {
    const r = o.orb.r ?? 60
    const cx = o.orb.x * w
    const cy = o.orb.y * h
    inner += `<circle cx="${cx}" cy="${cy}" r="${r * 4}" fill="url(#${id}g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.orb.color}"/>`
  }
  const n = o.bands.length
  o.bands.forEach((color, i) => {
    const base = h * (0.45 + (0.45 * i) / Math.max(1, n - 1)) - h * 0.04
    inner += `<path d="${ridge(w, h, base, h * (0.16 - i * 0.025), rand, 5 + i * 2)}" fill="${color}"/>`
    if (o.town?.band === i)
      for (let k = 0; k < 26; k++)
        inner += `<rect x="${(w * 0.15 + rand() * w * 0.5).toFixed(0)}" y="${(base + 10 + rand() * h * 0.06).toFixed(0)}" width="4" height="5" fill="${o.town.color}" opacity="${(0.5 + rand() * 0.5).toFixed(2)}"/>`
    if (o.fog && i === Math.floor(n / 2))
      inner += `<rect x="0" y="${base - h * 0.05}" width="${w}" height="${h * 0.12}" fill="${o.fog}" opacity="0.35"/><rect x="0" y="${base}" width="${w}" height="${h * 0.06}" fill="${o.fog}" opacity="0.3"/>`
  })
  if (o.lighthouse) {
    const x = o.lighthouse.x * w
    const top = h * 0.36
    const foot = h * 0.86
    if (o.lighthouse.beam)
      inner += `<path d="M${x} ${top + 8} L${w * 1.05} ${top - h * 0.16} L${w * 1.05} ${top + h * 0.12} Z" fill="url(#${id}b)"/><path d="M${x} ${top + 8} L${-w * 0.05} ${top - h * 0.1} L${-w * 0.05} ${top + h * 0.06} Z" fill="url(#${id}b)" opacity="0.4"/>`
    inner += `<path d="M${x - 22} ${foot} L${x - 13} ${top + 22} L${x + 13} ${top + 22} L${x + 22} ${foot} Z" fill="#f1ece2"/><path d="M${x - 19} ${foot - 70} L${x + 19} ${foot - 70} L${x + 18} ${foot - 110} L${x - 18} ${foot - 110} Z" fill="#b5413b"/><path d="M${x - 15} ${top + 70} L${x + 15} ${top + 70} L${x + 14} ${top + 40} L${x - 14} ${top + 40} Z" fill="#b5413b"/><rect x="${x - 14}" y="${top}" width="28" height="22" fill="${o.lighthouse.beam ?? '#ffe7a3'}"/><path d="M${x - 18} ${top} L${x} ${top - 20} L${x + 18} ${top} Z" fill="#2b2a33"/><rect x="${x - 20}" y="${top + 20}" width="40" height="5" fill="#2b2a33"/><path d="M${x - 70} ${foot + 4} Q${x} ${foot - 26} ${x + 70} ${foot + 4} Z" fill="#2b2a33"/>`
  }
  inner += grain(w, h, `${id}n`)
  return svg(w, h, inner)
}

export interface PortraitOptions {
  seed: number
  /** Background, centre to edge. */
  bg: [string, string]
  skin: string
  hair: string
  coat: string
  /** Collar or scarf colour. */
  accent: string
  hairStyle: 'short' | 'long' | 'bun' | 'curly' | 'bald' | 'hood' | 'braid'
  /** A light from one side, in this colour. */
  rim?: string
  /** A small glow held up (a lantern), in this colour. */
  lantern?: string
}

/** A head-and-shoulders portrait, painted in soft shapes (no face drawn). */
export function portrait(o: PortraitOptions): string {
  const w = 600
  const h = 750
  const id = `p${o.seed}`
  const cx = 300
  const hy = 300
  const hair = o.hair
  const styles: Record<PortraitOptions['hairStyle'], { back: string; front: string }> = {
    short: {
      back: '',
      front: `<path d="M${cx - 98} ${hy - 10} Q${cx - 104} ${hy - 128} ${cx} ${hy - 132} Q${cx + 104} ${hy - 128} ${cx + 98} ${hy - 10} Q${cx + 70} ${hy - 86} ${cx} ${hy - 84} Q${cx - 66} ${hy - 86} ${cx - 98} ${hy - 10} Z" fill="${hair}"/>`,
    },
    long: {
      back: `<path d="M${cx - 110} ${hy - 30} Q${cx - 140} ${hy + 160} ${cx - 120} ${hy + 250} L${cx + 120} ${hy + 250} Q${cx + 140} ${hy + 160} ${cx + 110} ${hy - 30} Z" fill="${hair}"/>`,
      front: `<path d="M${cx - 104} ${hy + 40} Q${cx - 118} ${hy - 136} ${cx} ${hy - 136} Q${cx + 118} ${hy - 136} ${cx + 104} ${hy + 40} Q${cx + 92} ${hy - 70} ${cx + 10} ${hy - 92} Q${cx - 60} ${hy - 60} ${cx - 104} ${hy + 40} Z" fill="${hair}"/>`,
    },
    bun: {
      back: `<circle cx="${cx}" cy="${hy - 150}" r="52" fill="${hair}"/>`,
      front: `<path d="M${cx - 100} ${hy - 6} Q${cx - 106} ${hy - 132} ${cx} ${hy - 134} Q${cx + 106} ${hy - 132} ${cx + 100} ${hy - 6} Q${cx + 80} ${hy - 96} ${cx} ${hy - 98} Q${cx - 80} ${hy - 96} ${cx - 100} ${hy - 6} Z" fill="${hair}"/>`,
    },
    curly: {
      back: [-90, -60, -20, 20, 60, 90]
        .map(
          (dx, i) =>
            `<circle cx="${cx + dx * 1.15}" cy="${hy - 60 + (i % 2) * 30}" r="${56 - Math.abs(dx) / 6}" fill="${hair}"/>`,
        )
        .join(''),
      front: [-70, -30, 10, 50, 80]
        .map((dx) => `<circle cx="${cx + dx}" cy="${hy - 110}" r="40" fill="${hair}"/>`)
        .join(''),
    },
    bald: {
      back: '',
      front: `<path d="M${cx - 100} ${hy + 10} Q${cx - 104} ${hy - 40} ${cx - 92} ${hy - 50} L${cx - 84} ${hy + 10} Z M${cx + 100} ${hy + 10} Q${cx + 104} ${hy - 40} ${cx + 92} ${hy - 50} L${cx + 84} ${hy + 10} Z" fill="${hair}"/>`,
    },
    hood: {
      back: `<path d="M${cx - 150} ${h} L${cx - 150} ${hy} Q${cx - 150} ${hy - 200} ${cx} ${hy - 200} Q${cx + 150} ${hy - 200} ${cx + 150} ${hy} L${cx + 150} ${h} Z" fill="${o.coat}"/>`,
      front: `<path d="M${cx - 128} ${hy + 60} Q${cx - 130} ${hy - 170} ${cx} ${hy - 172} Q${cx + 130} ${hy - 170} ${cx + 128} ${hy + 60} Q${cx + 110} ${hy - 120} ${cx} ${hy - 124} Q${cx - 110} ${hy - 120} ${cx - 128} ${hy + 60} Z" fill="${o.coat}" opacity="0.92"/>`,
    },
    braid: {
      back: `<path d="M${cx + 70} ${hy + 20} Q${cx + 150} ${hy + 140} ${cx + 110} ${hy + 290}" stroke="${hair}" stroke-width="44" fill="none" stroke-linecap="round"/>`,
      front: `<path d="M${cx - 100} ${hy} Q${cx - 106} ${hy - 132} ${cx} ${hy - 134} Q${cx + 106} ${hy - 132} ${cx + 100} ${hy} Q${cx + 84} ${hy - 90} ${cx} ${hy - 96} Q${cx - 84} ${hy - 90} ${cx - 100} ${hy} Z" fill="${hair}"/>`,
    },
  }
  const style = styles[o.hairStyle]
  const lantern = o.lantern
    ? `<radialGradient id="${id}lg"><stop offset="0" stop-color="${o.lantern}" stop-opacity="0.9"/><stop offset="1" stop-color="${o.lantern}" stop-opacity="0"/></radialGradient><circle cx="${cx + 170}" cy="${h - 130}" r="120" fill="url(#${id}lg)"/><rect x="${cx + 150}" y="${h - 170}" width="40" height="56" rx="8" fill="${o.lantern}" stroke="#3a2f24" stroke-width="5"/><path d="M${cx + 160} ${h - 170} Q${cx + 170} ${h - 196} ${cx + 180} ${h - 170}" stroke="#3a2f24" stroke-width="5" fill="none"/>`
    : ''
  const rim = o.rim
    ? `<path d="M${cx + 92} ${hy - 40} Q${cx + 108} ${hy + 30} ${cx + 78} ${hy + 92}" stroke="${o.rim}" stroke-width="10" fill="none" opacity="0.55" stroke-linecap="round"/><path d="M${cx + 120} ${hy + 190} Q${cx + 200} ${hy + 220} ${cx + 230} ${h}" stroke="${o.rim}" stroke-width="12" fill="none" opacity="0.4" stroke-linecap="round"/>`
    : ''
  const inner =
    `<defs><radialGradient id="${id}bg" cx="0.5" cy="0.38" r="0.75"><stop offset="0" stop-color="${o.bg[0]}"/><stop offset="1" stop-color="${o.bg[1]}"/></radialGradient>` +
    `<clipPath id="${id}hc"><ellipse cx="${cx}" cy="${hy}" rx="94" ry="118"/></clipPath></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#${id}bg)"/>` +
    style.back +
    // Shoulders and coat.
    `<path d="M${cx - 230} ${h} Q${cx - 220} ${hy + 170} ${cx - 70} ${hy + 140} L${cx + 70} ${hy + 140} Q${cx + 220} ${hy + 170} ${cx + 230} ${h} Z" fill="${o.coat}"/>` +
    `<path d="M${cx - 70} ${hy + 140} L${cx} ${hy + 250} L${cx + 70} ${hy + 140} Z" fill="${o.accent}"/>` +
    // Neck and head.
    `<rect x="${cx - 36}" y="${hy + 60}" width="72" height="96" rx="26" fill="${o.skin}"/>` +
    `<rect x="${cx - 36}" y="${hy + 60}" width="72" height="40" fill="#000" opacity="0.22"/>` +
    `<ellipse cx="${cx}" cy="${hy}" rx="94" ry="118" fill="${o.skin}"/>` +
    // Shade on the side away from the light, so the head reads as round.
    `<g clip-path="url(#${id}hc)"><ellipse cx="${cx - 120}" cy="${hy + 20}" rx="110" ry="160" fill="#000" opacity="0.16"/><ellipse cx="${cx + 60}" cy="${hy - 60}" rx="60" ry="50" fill="#fff" opacity="0.05"/></g>` +
    style.front +
    rim +
    lantern +
    grain(w, h, `${id}n`, 0.07)
  return svg(w, h, inner)
}

export interface ChartOptions {
  seed: number
  title: string
  /** Labels to write on the land, at 0–1 positions. */
  labels: Array<{ text: string; x: number; y: number; size?: number }>
  /** Small lighthouse marks at 0–1 positions. */
  lights?: Array<{ x: number; y: number }>
}

/** An old sea chart: parchment, a coastline, a river, hatched sea and a compass. */
export function seaChart(o: ChartOptions): string {
  const w = 1400
  const h = 1000
  const rand = seeded(o.seed)
  const id = `c${o.seed}`
  // The coast runs down the left two-thirds, ragged.
  let coast = `M0 0 L${w * 0.58} 0`
  for (let y = 0; y <= h; y += 50) {
    const x = w * (0.55 + 0.1 * Math.sin(y / 140) + (rand() - 0.5) * 0.05)
    coast += ` L${x.toFixed(0)} ${y}`
  }
  coast += ` L0 ${h} Z`
  let hatch = ''
  for (let y = 30; y < h; y += 26)
    hatch += `<path d="M${w * 0.62 + (y % 52)} ${y} q30 -6 60 0 t60 0" stroke="#7f9bb0" stroke-width="2" fill="none" opacity="0.45"/>`
  const lights = (o.lights ?? [])
    .map(
      (p) =>
        `<g transform="translate(${p.x * w} ${p.y * h})"><circle r="26" fill="#f4c768" opacity="0.35"/><path d="M-7 14 L-4 -12 L4 -12 L7 14 Z" fill="#7a3b2e"/><circle cy="-15" r="5" fill="#f4c768"/></g>`,
    )
    .join('')
  const labels = o.labels
    .map(
      (l) =>
        `<text x="${l.x * w}" y="${l.y * h}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="${l.size ?? 30}" fill="#4a3a28" text-anchor="middle">${esc(l.text)}</text>`,
    )
    .join('')
  const inner =
    `<defs><radialGradient id="${id}p" cx="0.5" cy="0.5" r="0.75"><stop offset="0" stop-color="#f3e6c6"/><stop offset="1" stop-color="#d9c39a"/></radialGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#${id}p)"/>` +
    `<rect width="${w}" height="${h}" fill="#a9c3cf" opacity="0.28"/>` +
    hatch +
    `<path d="${coast}" fill="#ecdcb5" stroke="#6b5233" stroke-width="4"/>` +
    `<path d="${coast}" fill="none" stroke="#6b5233" stroke-width="1.5" opacity="0.4" transform="translate(10 0)"/>` +
    `<path d="M${w * 0.08} ${h * 0.1} Q${w * 0.3} ${h * 0.35} ${w * 0.2} ${h * 0.55} T${w * 0.5} ${h * 0.72}" stroke="#5f8fb3" stroke-width="7" fill="none"/>` +
    [0.25, 0.4, 0.62]
      .map(
        (fy, i) =>
          `<g transform="translate(${w * (0.12 + i * 0.1)} ${h * fy})" fill="#8a7553">${[0, 26, 52].map((dx) => `<path d="M${dx} 0 l14 -24 l14 24 Z"/>`).join('')}</g>`,
      )
      .join('') +
    lights +
    labels +
    // Compass rose.
    `<g transform="translate(${w * 0.86} ${h * 0.82})" stroke="#4a3a28" fill="#4a3a28"><circle r="70" fill="none" stroke-width="2"/><path d="M0 -90 L12 0 L0 90 L-12 0 Z" opacity="0.85"/><path d="M-90 0 L0 -12 L90 0 L0 12 Z" opacity="0.5"/><text y="-100" font-family="Georgia, serif" font-size="26" text-anchor="middle" stroke="none">N</text></g>` +
    `<text x="${w * 0.06}" y="${h * 0.94}" font-family="Georgia, serif" font-size="40" fill="#4a3a28">${esc(o.title)}</text>` +
    `<rect x="16" y="16" width="${w - 32}" height="${h - 32}" fill="none" stroke="#6b5233" stroke-width="5"/>` +
    grain(w, h, `${id}n`, 0.1)
  return svg(w, h, inner)
}

export interface CrestOptions {
  seed: number
  field: string
  rim: string
  /** What's on it. */
  charge: 'flame' | 'wave' | 'tower' | 'key' | 'leaf' | 'star'
  chargeColor: string
  bg: string
}

const CHARGES: Record<CrestOptions['charge'], string> = {
  flame:
    'M300 210 C340 270 380 300 370 370 C362 430 330 460 300 460 C270 460 238 430 230 370 C224 320 260 300 270 250 C285 290 300 290 300 210 Z',
  wave: 'M200 330 Q250 280 300 330 T400 330 L400 360 Q350 310 300 360 T200 360 Z M200 400 Q250 350 300 400 T400 400 L400 430 Q350 380 300 430 T200 430 Z',
  tower: 'M260 460 L268 280 L250 280 L250 240 L350 240 L350 280 L332 280 L340 460 Z',
  key: 'M300 230 a45 45 0 1 1 -0.1 0 Z M290 310 L310 310 L310 450 L340 450 L340 470 L310 470 L310 480 L290 480 Z',
  leaf: 'M300 220 C390 270 400 380 300 470 C200 380 210 270 300 220 Z',
  star: 'M300 220 L326 300 L410 300 L342 350 L368 430 L300 380 L232 430 L258 350 L190 300 L274 300 Z',
}

/** A shield with one emblem on it, for a group. */
export function crest(o: CrestOptions): string {
  const w = 600
  const h = 700
  const shield = 'M150 150 L450 150 L450 360 Q450 520 300 590 Q150 520 150 360 Z'
  const inner =
    `<rect width="${w}" height="${h}" fill="${o.bg}"/>` +
    `<path d="${shield}" fill="${o.field}" stroke="${o.rim}" stroke-width="18"/>` +
    `<path d="${shield}" fill="none" stroke="${o.rim}" stroke-width="3" opacity="0.6" transform="translate(30 30) scale(0.9)"/>` +
    `<path d="${CHARGES[o.charge]}" fill="${o.chargeColor}"/>` +
    grain(w, h, `k${o.seed}n`, 0.09)
  return svg(w, h, inner)
}

export interface GlowOptions {
  seed: number
  bg: [string, string]
  glow: string
  /** What glows. */
  shape: 'orb' | 'lantern' | 'shard' | 'bell'
}

const GLOW_SHAPES: Record<GlowOptions['shape'], string> = {
  orb: '<circle cx="400" cy="300" r="90"/>',
  lantern:
    '<rect x="345" y="230" width="110" height="150" rx="16"/><rect x="330" y="215" width="140" height="22" rx="6" fill="#3a2f24"/><rect x="330" y="375" width="140" height="22" rx="6" fill="#3a2f24"/><path d="M370 215 Q400 160 430 215" stroke="#3a2f24" stroke-width="10" fill="none"/>',
  shard: '<path d="M400 170 L460 290 L420 430 L360 400 L340 270 Z"/>',
  bell: '<path d="M330 380 Q330 220 400 210 Q470 220 470 380 L490 400 L310 400 Z"/><circle cx="400" cy="420" r="18" fill="#3a2f24"/>',
}

/** One thing glowing in the dark: a lamp, a shard of glass, a bell. */
export function glow(o: GlowOptions): string {
  const w = 800
  const h = 600
  const id = `g${o.seed}`
  const rand = seeded(o.seed)
  let motes = ''
  for (let i = 0; i < 40; i++)
    motes += `<circle cx="${(250 + rand() * 300).toFixed(0)}" cy="${(120 + rand() * 360).toFixed(0)}" r="${(rand() * 2.5 + 0.5).toFixed(1)}" fill="${o.glow}" opacity="${(rand() * 0.6 + 0.2).toFixed(2)}"/>`
  const inner =
    `<defs><radialGradient id="${id}b" cx="0.5" cy="0.5" r="0.7"><stop offset="0" stop-color="${o.bg[0]}"/><stop offset="1" stop-color="${o.bg[1]}"/></radialGradient><radialGradient id="${id}h"><stop offset="0" stop-color="${o.glow}" stop-opacity="0.75"/><stop offset="1" stop-color="${o.glow}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#${id}b)"/>` +
    `<circle cx="400" cy="305" r="250" fill="url(#${id}h)"/>` +
    `<g fill="${o.glow}">${GLOW_SHAPES[o.shape]}</g>` +
    motes +
    `<ellipse cx="400" cy="500" rx="200" ry="22" fill="#000" opacity="0.3"/>` +
    grain(w, h, `${id}n`)
  return svg(w, h, inner)
}
