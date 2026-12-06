/**
 * A map as a picture (M2, D91): what's on the map, framed to fit everything,
 * in the light theme whatever the app is showing — for the front of a book,
 * to share with a writing group, or to print.
 *
 * How: copy the map into a hidden frame lit with the light theme, write each
 * element's look onto it, and draw that as an image. Drawn maps are SVG
 * already; Branches maps and whiteboards are HTML cards, drawn through an
 * SVG <foreignObject>. Nothing leaves the computer.
 */
import interFont from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'

/** Room around everything on the map, in map units. */
const MARGIN = 40
/** The largest picture made, so big maps don't run out of memory. */
const MAX_SIDE = 8000
const MAX_AREA = 40_000_000
/** Pictures are drawn at twice the map's size, if they fit. */
const DETAIL = 2

const XHTML = 'http://www.w3.org/1999/xhtml'
const SVG = 'http://www.w3.org/2000/svg'

export interface MapPicture {
  /** A PNG of the map. */
  blob: Blob
  width: number
  height: number
}

export class MapPictureError extends Error {}

/** Make a PNG of the map shown inside `root` (a map page). */
export async function mapPicture(root: HTMLElement): Promise<MapPicture> {
  const atlas = root.querySelector<SVGSVGElement>('svg[data-export="atlas"]')
  const flow = root.querySelector<HTMLElement>('.react-flow__viewport')
  const made = atlas ? await atlasSvg(atlas) : flow ? await flowSvg(flow) : null
  if (!made) throw new MapPictureError('There’s nothing on this map to save yet.')
  return rasterize(made)
}

interface Framed {
  svg: string
  width: number
  height: number
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** How big to draw a map of this size (map units), and the picture's size. */
export function frameFor(box: Box): { scale: number; width: number; height: number } {
  const w = box.w + MARGIN * 2
  const h = box.h + MARGIN * 2
  const scale = Math.min(DETAIL, MAX_SIDE / w, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h)))
  return {
    scale,
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  }
}

/* ---------- Drawn maps ---------- */

async function atlasSvg(live: SVGSVGElement): Promise<Framed | null> {
  const camera = live.querySelector<SVGGElement>('g[data-camera]')
  if (!camera) return null
  // Only what's on the map: no selection, handles, drawing preview or "opens a map" badges.
  const parts = [...camera.querySelectorAll<SVGGElement>(':scope > g[data-export-part]')]
  const boxes = parts
    .flatMap((g) => [...g.children])
    .filter((el) => !el.hasAttribute('data-open-map'))
    .map((el) => (el as SVGGraphicsElement).getBBox?.())
    .filter((b): b is DOMRect => !!b && (b.width > 0 || b.height > 0))
  if (!boxes.length) return null
  const box = union(boxes)
  const { scale, width, height } = frameFor(box)
  const tx = (MARGIN - box.x) * scale
  const ty = (MARGIN - box.y) * scale

  return withHost(live.parentElement!, async (host) => {
    const svg = live.cloneNode(true) as SVGSVGElement
    host.append(svg)
    svg.setAttribute('width', String(width))
    svg.setAttribute('height', String(height))
    svg.removeAttribute('class')
    svg.removeAttribute('role')
    svg.removeAttribute('aria-label')
    const cam = svg.querySelector<SVGGElement>('g[data-camera]')!
    cam.setAttribute('transform', `translate(${tx} ${ty}) scale(${scale})`)
    // Names at their own size: they only grow on screen to stay readable zoomed out (D92).
    cam.style.setProperty('--name-min', '0px')
    for (const el of [...cam.children])
      if (el.tagName !== 'defs' && !el.hasAttribute('data-export-part')) el.remove()
    cam.querySelectorAll('[data-open-map]').forEach((el) => el.remove())
    // Ground patterns follow the new framing.
    svg
      .querySelectorAll('pattern[data-camera-pattern]')
      .forEach((p) => p.setAttribute('patternTransform', `translate(${tx} ${ty}) scale(${scale})`))
    inlineStyles(svg)
    await embedImages(svg)
    svg.setAttribute('xmlns', SVG)
    svg.insertBefore(await fontStyle(), svg.firstChild)
    return { svg: new XMLSerializer().serializeToString(svg), width, height }
  })
}

/* ---------- Branches maps and whiteboards ---------- */

async function flowSvg(viewport: HTMLElement): Promise<Framed | null> {
  // Map units: the viewport's own coordinates, before its pan and zoom.
  const k = new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a || 1
  const origin = viewport.getBoundingClientRect()
  const rects = [
    ...viewport.querySelectorAll<HTMLElement>('.react-flow__node'),
    ...viewport.querySelectorAll<HTMLElement>('.react-flow__edgelabel-renderer > *'),
  ].map((el) => el.getBoundingClientRect())
  const paths = [...viewport.querySelectorAll<SVGGraphicsElement>('.react-flow__edge-path')].map(
    (p) => p.getBoundingClientRect(),
  )
  const boxes = [...rects, ...paths]
    .filter((r) => r.width > 0 || r.height > 0)
    .map((r) => ({
      x: (r.left - origin.left) / k,
      y: (r.top - origin.top) / k,
      w: r.width / k,
      h: r.height / k,
    }))
  if (!boxes.length) return null
  const box = union(boxes)
  const { scale, width, height } = frameFor(box)

  return withHost(viewport.parentElement!, async (host) => {
    const copy = viewport.cloneNode(true) as HTMLElement
    host.append(copy)
    copy.style.transform = `translate(${(MARGIN - box.x) * scale}px, ${(MARGIN - box.y) * scale}px) scale(${scale})`
    copy.style.transformOrigin = '0 0'
    // Editing controls aren't part of the map.
    copy
      .querySelectorAll('.react-flow__handle, .react-flow__resize-control, [data-export-skip]')
      .forEach((el) => el.remove())
    copy.querySelectorAll('.selected').forEach((el) => el.classList.remove('selected'))
    copy.querySelectorAll('[data-selected]').forEach((el) => el.removeAttribute('data-selected'))
    inlineStyles(copy)
    await embedImages(copy)
    const frame = document.createElementNS(XHTML, 'div')
    frame.setAttribute(
      'style',
      `position:relative;overflow:hidden;width:${width}px;height:${height}px;background:${getComputedStyle(host).backgroundColor}`,
    )
    frame.append(copy)
    const body = new XMLSerializer().serializeToString(frame)
    const font = new XMLSerializer().serializeToString(await fontStyle())
    const svg =
      `<svg xmlns="${SVG}" width="${width}" height="${height}">${font}` +
      `<foreignObject x="0" y="0" width="${width}" height="${height}">${body}</foreignObject></svg>`
    return { svg, width, height }
  })
}

/* ---------- The hidden frame ---------- */

/**
 * Run `make` with a hidden copy of `place`'s surroundings, lit with the light theme, so the
 * map's own styles still apply to what's copied into it.
 */
async function withHost<T>(place: Element, make: (host: HTMLElement) => Promise<T>): Promise<T> {
  const outer = document.createElement('div')
  outer.setAttribute('aria-hidden', 'true')
  outer.setAttribute('data-map-picture', '')
  outer.style.cssText = `${lightTokens()};position:fixed;left:-200000px;top:0;width:${MAX_SIDE}px;height:${MAX_SIDE}px;overflow:hidden;pointer-events:none;color:var(--color-text);font-family:var(--font-sans);background:var(--color-surface)`
  // Rebuild the map's surroundings (just their classes and data), so styles written for
  // "inside the map canvas" still match the copy.
  let host: HTMLElement = outer
  for (const el of ancestors(place)) {
    const shell = document.createElement(el.tagName === 'svg' ? 'div' : el.tagName.toLowerCase())
    for (const a of el.attributes)
      if (a.name === 'class' || a.name.startsWith('data-')) shell.setAttribute(a.name, a.value)
    shell.style.cssText = 'position:absolute;inset:0;transform:none;width:100%;height:100%'
    host.append(shell)
    host = shell
  }
  document.body.append(outer)
  try {
    return await make(host)
  } finally {
    outer.remove()
  }
}

/** From the map page down to `el`, outermost first. */
function ancestors(el: Element): Element[] {
  const chain: Element[] = []
  for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) {
    chain.unshift(at)
    if (at.hasAttribute('data-map-page')) break
  }
  return chain
}

/** The light theme's colours, read from the app's own stylesheet. */
function lightTokens(): string {
  let out = ''
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSStyleRule)) continue
      const light = rule.selectorText
        .split(',')
        .some((part) => /^:root\[data-theme=['"]?light['"]?\]$/.test(part.trim()))
      if (!light) continue
      for (const name of rule.style)
        if (name.startsWith('--')) out += `${name}:${rule.style.getPropertyValue(name)};`
    }
  }
  return out + 'color-scheme:light'
}

/* ---------- Writing each element's look onto it ---------- */

/** Properties that never matter in a still picture. */
const SKIP =
  /^(--|transition|animation|cursor|pointer-events|user-select|-webkit-user|will-change|caret|scroll|touch-action|outline)/

const baselines = new Map<string, Map<string, string>>()

/** How an element of this kind looks with no styles at all. */
function baseline(el: Element): Map<string, string> {
  const key = `${el.namespaceURI}|${el.localName}`
  let base = baselines.get(key)
  if (base) return base
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;left:-10000px;width:10px;height:10px;border:0'
  document.body.append(frame)
  const fdoc = frame.contentDocument!
  const probe = fdoc.createElementNS(el.namespaceURI ?? XHTML, el.localName)
  const parent =
    el.namespaceURI === SVG && el.localName !== 'svg'
      ? fdoc.body.appendChild(fdoc.createElementNS(SVG, 'svg'))
      : fdoc.body
  parent.append(probe)
  const cs = frame.contentWindow!.getComputedStyle(probe)
  base = new Map()
  for (const name of cs) base.set(name, cs.getPropertyValue(name))
  frame.remove()
  baselines.set(key, base)
  return base
}

/**
 * Copy every computed style that differs from a plain element (or from its parent, so
 * inheritance can't change it) into the element's own style attribute.
 */
function inlineStyles(root: Element) {
  // Read everything first: writing styles changes what later reads would see.
  const els = [root, ...root.querySelectorAll('*')]
  const looks = els.map((el) => {
    const cs = getComputedStyle(el)
    const parent = el.parentElement ? getComputedStyle(el.parentElement) : undefined
    const base = baseline(el)
    let text = ''
    for (const name of cs) {
      if (SKIP.test(name)) continue
      const v = cs.getPropertyValue(name)
      if (v === base.get(name) && (!parent || v === parent.getPropertyValue(name))) continue
      text += `${name}:${v};`
    }
    // Text in a picture can come out a hair wider than on screen: words that fit on one
    // line here stay on one line there, instead of wrapping out of sight.
    if (el instanceof HTMLElement && oneLine(el)) text += 'white-space:nowrap;'
    return text
  })
  els.forEach((el, i) => {
    el.removeAttribute('class')
    if (looks[i]) el.setAttribute('style', looks[i]!)
    else el.removeAttribute('style')
  })
}

/** An element holding words that all sit on one line. */
function oneLine(el: HTMLElement): boolean {
  const words = [...el.childNodes].some(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
  )
  if (!words) return false
  const range = document.createRange()
  range.selectNodeContents(el)
  const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)))
  return tops.size === 1
}

/* ---------- Pictures and the font, carried inside ---------- */

async function dataUrl(src: string): Promise<string | null> {
  if (src.startsWith('data:')) return src
  try {
    const blob = await (await fetch(src)).blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function embedImages(root: Element) {
  await Promise.all([
    ...[...root.querySelectorAll('img')].map(async (img) => {
      const url = img.getAttribute('src') && (await dataUrl(img.currentSrc || img.src))
      if (url) img.setAttribute('src', url)
      else img.remove()
      img.removeAttribute('srcset')
    }),
    ...[...root.querySelectorAll('image')].map(async (img) => {
      const href = img.getAttribute('href') ?? img.getAttribute('xlink:href')
      const url = href && (await dataUrl(href))
      if (url) img.setAttribute('href', url)
      else img.remove()
    }),
  ])
}

let font: Promise<string | null> | undefined

/** The app's own font (Inter), so names look as they do in the app. */
async function fontStyle(): Promise<SVGStyleElement> {
  font ??= dataUrl(interFont)
  const url = await font
  const style = document.createElementNS(SVG, 'style') as SVGStyleElement
  if (url)
    style.textContent = `@font-face{font-family:'Inter Variable';font-style:normal;font-weight:100 900;src:url(${url}) format('woff2')}`
  return style
}

/* ---------- Drawing ---------- */

async function rasterize(made: Framed): Promise<MapPicture> {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(made.svg)}`
  try {
    await img.decode()
  } catch {
    throw new MapPictureError('The map couldn’t be drawn as a picture.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = made.width
  canvas.height = made.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new MapPictureError('The map is too big to make into a picture.')
  ctx.drawImage(img, 0, 0, made.width, made.height)
  let blob: Blob | null = null
  try {
    blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  } catch {
    // Some browsers won't let a page read back a drawing of its own cards.
    throw new MapPictureError('This browser won’t make a picture of this map. Try Print instead.')
  }
  if (!blob) throw new MapPictureError('The map is too big to make into a picture.')
  return { blob, width: made.width, height: made.height }
}

function union(
  boxes: Array<{ x: number; y: number; w?: number; h?: number; width?: number; height?: number }>,
): Box {
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (const b of boxes) {
    const w = b.w ?? b.width ?? 0
    const h = b.h ?? b.height ?? 0
    x1 = Math.min(x1, b.x)
    y1 = Math.min(y1, b.y)
    x2 = Math.max(x2, b.x + w)
    y2 = Math.max(y2, b.y + h)
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}
