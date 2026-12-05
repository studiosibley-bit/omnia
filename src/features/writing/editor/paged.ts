/**
 * The page layout view (D71): the document shown on real pages — its paper
 * size, margins, header, footer, page numbers and page breaks.
 *
 * After the editor draws, the blocks are measured, and where the next block
 * won't fit on the page a gap is drawn before it: the rest of the page with
 * its footer and number, the space between pages, and the next page's top
 * margin with its header. The gaps are decorations — drawn among the text,
 * never part of it — so switching views changes nothing in the document.
 * Page breaks you insert start a new page. A block taller than a page runs on
 * (paragraphs aren't split).
 */
import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'

export interface PageLayout {
  /** Page height and margins, in CSS pixels. */
  height: number
  top: number
  bottom: number
  left: number
  right: number
  header: string
  footer: string
  pageNumbers: boolean
}

/** Space between two pages, in pixels. */
export const PAGE_GAP = 32

export interface PageBreakAt {
  /** Document position of the block that starts the new page. */
  pos: number
  /** Unused space at the foot of the page before it. */
  rest: number
  /** The bottom margin of the block before (taken back so the page ends at its last line). */
  pull: number
  /**
   * The new page's first block's top margin, taken back by the gap so the text starts right at
   * the page's top margin (audit W1). The block keeps its margin, so it measures the same on
   * whichever page it lands — removing it with CSS made the layout flip back and forth forever.
   */
  push: number
}

export interface Pagination {
  breaks: PageBreakAt[]
  /** Unused space at the foot of the last page, and the last block's bottom margin. */
  tail: number
  tailPull: number
}

interface PagedState extends Pagination {
  decorations: DecorationSet
}

export const pagedKey = new PluginKey<PagedState>('paged')

const EMPTY: Pagination = { breaks: [], tail: 0, tailPull: 0 }

function line(text: string, cls: string) {
  const el = document.createElement('div')
  el.className = cls
  el.textContent = text
  return el
}

export function footerText(layout: PageLayout, n: number) {
  return [layout.footer, layout.pageNumbers ? `${n}` : ''].filter(Boolean).join('  ·  ')
}

function build(doc: PMNode, layout: PageLayout | null, p: Pagination) {
  if (!layout) return DecorationSet.empty
  const decos: Decoration[] = []
  const pages = p.breaks.length + 1
  const opts = (key: string, side: number) => ({ side, key, ignoreSelection: true })
  // The first page's header sits in its top margin.
  if (layout.header)
    decos.push(
      Decoration.widget(
        0,
        () => {
          const el = line(layout.header, 'paged-head paged-head-first')
          el.setAttribute('contenteditable', 'false')
          el.style.top = `${layout.top / 2}px`
          return el
        },
        opts(`head-${layout.header}-${layout.top}`, -1),
      ),
    )
  p.breaks.forEach((b, i) => {
    const n = i + 1
    const key = `gap-${n}-${Math.round(b.rest)}-${b.pull}-${b.push}-${layout.header}-${footerText(layout, n)}-${layout.top}-${layout.bottom}`
    decos.push(
      Decoration.widget(
        b.pos,
        () => {
          const gap = document.createElement('div')
          gap.className = 'paged-gap'
          gap.setAttribute('contenteditable', 'false')
          gap.setAttribute('aria-hidden', 'true')
          gap.style.marginTop = `${-b.pull}px`
          gap.style.marginBottom = `${-b.push}px`
          const foot = document.createElement('div')
          foot.className = 'paged-rest'
          foot.style.height = `${b.rest + layout.bottom}px`
          foot.style.paddingBottom = `${layout.bottom / 2}px`
          foot.appendChild(line(footerText(layout, n), 'paged-foot'))
          const band = document.createElement('div')
          band.className = 'paged-band'
          band.style.height = `${PAGE_GAP}px`
          const top = document.createElement('div')
          top.className = 'paged-top'
          top.style.height = `${layout.top}px`
          top.style.paddingTop = `${layout.top / 2}px`
          if (layout.header) top.appendChild(line(layout.header, 'paged-head'))
          gap.append(foot, band, top)
          return gap
        },
        opts(key, -1),
      ),
    )
  })
  // The last page runs to its foot, with its footer and number.
  decos.push(
    Decoration.widget(
      doc.content.size,
      () => {
        const end = document.createElement('div')
        end.className = 'paged-end'
        end.setAttribute('contenteditable', 'false')
        end.setAttribute('aria-hidden', 'true')
        end.style.marginTop = `${-p.tailPull}px`
        end.style.height = `${p.tail + layout.bottom}px`
        end.style.paddingBottom = `${layout.bottom / 2}px`
        end.appendChild(line(footerText(layout, pages), 'paged-foot'))
        return end
      },
      opts(
        `end-${pages}-${Math.round(p.tail)}-${p.tailPull}-${footerText(layout, pages)}-${layout.bottom}`,
        // After the footnotes listed at the end.
        2,
      ),
    ),
  )
  return DecorationSet.create(doc, decos)
}

/** One top-level block, as measured: its height and margins. */
export interface Measured {
  height: number
  marginTop: number
  marginBottom: number
  /** A page break you inserted: what follows starts a new page. */
  forced?: boolean
}

/**
 * Where pages break, from the blocks' sizes (pure, so it can be tested).
 * Margins between blocks collapse (the larger wins); the first block on a
 * page starts at the top margin.
 */
export function paginateBlocks(
  blocks: Array<Measured & { pos: number }>,
  content: number,
): Pagination {
  const breaks: PageBreakAt[] = []
  let used = 0
  let prev: (Measured & { pos: number }) | null = null
  for (const b of blocks) {
    const gapAbove = prev ? Math.max(prev.marginBottom, b.marginTop) : 0
    if (prev && (prev.forced || (used > 0 && used + gapAbove + b.height > content))) {
      breaks.push({
        pos: b.pos,
        rest: Math.max(0, content - used),
        pull: prev.marginBottom,
        push: b.marginTop,
      })
      used = b.height
    } else used += gapAbove + b.height
    // A block taller than a page runs on: carry what spills over.
    while (used > content && content > 0) used -= content
    prev = b
  }
  return { breaks, tail: Math.max(0, content - used), tailPull: prev?.marginBottom ?? 0 }
}

function measure(view: EditorView, layout: PageLayout): Pagination {
  const positions: number[] = []
  view.state.doc.forEach((_n, offset) => positions.push(offset))
  const blocks: Array<Measured & { pos: number }> = []
  // Exact heights (offsetHeight rounds, and the error adds up over a page); the page may be
  // drawn scaled down, so undo that.
  const scale = view.dom.getBoundingClientRect().width / (view.dom.offsetWidth || 1) || 1
  let i = 0
  for (const el of Array.from(view.dom.children) as HTMLElement[]) {
    const cls = el.className.toString()
    let pos: number | undefined
    // The footnotes listed at the end (D72) take room on the last pages like any block.
    if (cls.includes('doc-footnotes')) pos = view.state.doc.content.size
    else if (cls.includes('ProseMirror-widget') || cls.includes('paged-')) continue
    else pos = positions[i++]
    if (pos === undefined) continue
    const cs = getComputedStyle(el)
    blocks.push({
      pos,
      height: el.getBoundingClientRect().height / scale,
      marginTop: parseFloat(cs.marginTop) || 0,
      marginBottom: parseFloat(cs.marginBottom) || 0,
      forced: el.hasAttribute('data-page-break'),
    })
  }
  return paginateBlocks(blocks, layout.height - layout.top - layout.bottom)
}

const same = (a: Pagination, b: Pagination) =>
  a.breaks.length === b.breaks.length &&
  a.breaks.every(
    (x, k) =>
      x.pos === b.breaks[k]!.pos &&
      Math.abs(x.rest - b.breaks[k]!.rest) < 1 &&
      x.pull === b.breaks[k]!.pull &&
      x.push === b.breaks[k]!.push,
  ) &&
  Math.abs(a.tail - b.tail) < 1 &&
  a.tailPull === b.tailPull

export const Paged = Extension.create<{ layout: () => PageLayout | null }>({
  name: 'paged',
  addOptions: () => ({ layout: () => null }),
  addProseMirrorPlugins() {
    const layoutOf = () => this.options.layout()
    return [
      new Plugin<PagedState>({
        key: pagedKey,
        state: {
          init: (_c, state) => ({ ...EMPTY, decorations: build(state.doc, layoutOf(), EMPTY) }),
          apply(tr, prev, _old, state) {
            const meta = tr.getMeta(pagedKey) as Pagination | 'refresh' | undefined
            if (meta && meta !== 'refresh')
              return { ...meta, decorations: build(state.doc, layoutOf(), meta) }
            if (meta === 'refresh' || tr.docChanged) {
              // Keep the gaps where they were (moved with the text) until the next measurement.
              const p: Pagination = {
                ...prev,
                breaks: prev.breaks
                  .map((b) => ({ ...b, pos: tr.mapping.map(b.pos) }))
                  .filter((b) => b.pos > 0 && b.pos <= state.doc.content.size),
              }
              return { ...p, decorations: build(state.doc, layoutOf(), p) }
            }
            return prev
          },
        },
        props: { decorations: (state) => pagedKey.getState(state)?.decorations },
        view(view) {
          let frame = 0
          // The last two layouts this measured, for the text as it was then.
          let recent: Array<{ doc: PMNode; p: Pagination }> = []
          const schedule = () => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => {
              const layout = layoutOf()
              if (!layout || view.isDestroyed) return
              const next = measure(view, layout)
              const prev = pagedKey.getState(view.state)
              if (prev && same(prev, next)) return
              // A safety net (audit W1): if nothing was typed and the pages would only flip
              // back to the layout before, settle on this one instead of flipping forever.
              const doc = view.state.doc
              if (
                recent.length === 2 &&
                recent.every((r) => r.doc === doc) &&
                same(recent[0]!.p, next)
              )
                return
              recent = [...recent.slice(-1), { doc, p: next }]
              view.dispatch(view.state.tr.setMeta(pagedKey, next).setMeta('addToHistory', false))
            })
          }
          // Pictures and fonts change heights after they load.
          const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
          ro?.observe(view.dom)
          schedule()
          return {
            update: schedule,
            destroy: () => {
              cancelAnimationFrame(frame)
              ro?.disconnect()
            },
          }
        },
      }),
    ]
  },
})
