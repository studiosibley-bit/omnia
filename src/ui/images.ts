/**
 * Preparing uploaded pictures. Photos straight off a phone are often 4–12 MB;
 * we shrink them to what the screen needs (covers ≤ 1600 px, portraits ≤ 900 px)
 * so the app stays fast and doesn't fill the disk.
 */

/** Only real raster images (no SVG, which can carry scripts). */
export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const

export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024

/** Scale (w, h) down to fit within `max` on its longest side; never scales up. */
export function fitWithin(width: number, height: number, max: number) {
  const longest = Math.max(width, height)
  if (longest <= max || longest === 0) return { width, height }
  const scale = max / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export class ImageError extends Error {
  override name = 'ImageError'
}

export function checkImageFile(file: File): void {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ImageError('That file isn’t a picture we can use. Try a JPEG, PNG or WebP.')
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ImageError('That picture is over 30 MB. Try a smaller one.')
  }
}

/** Decode, shrink and re-encode a picture. Runs in the browser (needs a canvas). */
export async function prepareImage(
  file: File,
  max: number,
): Promise<{ data: ArrayBuffer; mime: string; width: number; height: number }> {
  checkImageFile(file)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageError('That picture couldn’t be opened. It may be damaged.')
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ImageError('Your computer couldn’t process that picture.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob =
    (await toBlob(canvas, 'image/webp', 0.86)) ?? (await toBlob(canvas, 'image/jpeg', 0.88))
  if (!blob) throw new ImageError('Your computer couldn’t process that picture.')
  return { data: await blob.arrayBuffer(), mime: blob.type, width, height }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b && b.type === type ? b : null), type, quality),
  )
}

/** Turn a drawing (SVG text) into a stored picture, the same way an upload is. */
export async function drawPicture(
  svg: string,
  width: number,
  height: number,
): Promise<{ data: ArrayBuffer; mime: string; width: number; height: number }> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image(width, height)
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageError('Your computer couldn’t draw that picture.')
    ctx.drawImage(img, 0, 0, width, height)
    const blob =
      (await toBlob(canvas, 'image/webp', 0.9)) ?? (await toBlob(canvas, 'image/jpeg', 0.9))
    if (!blob) throw new ImageError('Your computer couldn’t draw that picture.')
    return { data: await blob.arrayBuffer(), mime: blob.type, width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}
