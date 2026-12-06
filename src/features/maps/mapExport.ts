/**
 * Taking a map out of the app (M2, D91): save it as a picture or a PDF, or print it.
 * Loaded when first asked for.
 */
import { fileName } from '../../core/documentExport'
import { printDocument } from '../writing/exchange'
import { pdfMake } from '../writing/exchange/pdf'
import { mapPicture, type MapPicture } from './mapPicture'

export type MapExport = 'png' | 'pdf' | 'print'

/** Letter paper, with half an inch all round (in points). */
const PAGE = { width: 612, height: 792, margin: 36 }

async function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** A one-page PDF definition: the picture, as large as fits, turned to suit its shape. */
export function mapPdfDefinition(
  title: string,
  picture: Pick<MapPicture, 'width' | 'height'>,
  url: string,
) {
  const landscape = picture.width > picture.height
  const [w, h] = landscape ? [PAGE.height, PAGE.width] : [PAGE.width, PAGE.height]
  return {
    info: { title },
    pageSize: 'LETTER',
    pageOrientation: landscape ? 'landscape' : 'portrait',
    pageMargins: [PAGE.margin, PAGE.margin, PAGE.margin, PAGE.margin],
    defaultStyle: { font: 'Helvetica' },
    content: [
      {
        image: url,
        fit: [w - PAGE.margin * 2, h - PAGE.margin * 2],
        alignment: 'center',
      },
    ],
  }
}

/** Save or print the map shown inside `root`. */
export async function exportMap(root: HTMLElement, title: string, how: MapExport): Promise<void> {
  const picture = await mapPicture(root)
  const name = title.trim() || 'Untitled map'
  if (how === 'png') return save(picture.blob, fileName(name, 'png'))
  const url = await asDataUrl(picture.blob)
  if (how === 'pdf') {
    const pdf = await pdfMake()
    const blob = await pdf.createPdf(mapPdfDefinition(name, picture, url)).getBlob()
    return save(blob, fileName(name, 'pdf'))
  }
  const landscape = picture.width > picture.height
  await printDocument(
    `<!doctype html><html><head><meta charset="utf-8"><title>${name.replace(/</g, '&lt;')}</title>` +
      `<style>@page{size:${landscape ? 'landscape' : 'portrait'};margin:0.5in}` +
      `html,body{margin:0;height:100%}` +
      `img{display:block;width:100%;height:100%;object-fit:contain}</style></head>` +
      `<body><img src="${url}" alt=""></body></html>`,
  )
}
