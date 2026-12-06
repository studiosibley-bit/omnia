import { isTauri } from '@tauri-apps/api/core'

/** File kinds the desktop Save window offers, by extension. */
const KINDS: Record<string, string> = {
  zip: 'Backup',
  storyworld: 'Omnia space',
  pdf: 'PDF',
  docx: 'Word document',
  png: 'Picture',
  md: 'Markdown',
  txt: 'Text',
  html: 'Web page',
  fountain: 'Fountain script',
  fdx: 'Final Draft script',
  epub: 'E-book',
  rtf: 'Rich text',
  odt: 'OpenDocument text',
}

/**
 * Hand the person a file to save. In a browser it's a download; in the desktop
 * app a Save window opens so they choose where it goes (D98). Resolves true
 * once saved, false if they cancelled.
 */
export async function saveFile(
  bytes: Uint8Array,
  filename: string,
  mime = 'application/zip',
): Promise<boolean> {
  if (isTauri()) {
    const [{ save }, { writeFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ])
    const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : ''
    const path = await save({
      defaultPath: filename,
      filters: ext ? [{ name: KINDS[ext] ?? ext.toUpperCase(), extensions: [ext] }] : [],
    })
    if (!path) return false
    await writeFile(path, bytes)
    return true
  }
  const blob = new Blob([bytes as BlobPart], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}

/** Ask the person to choose a file; resolves with its bytes (or null if cancelled). */
export function pickFile(accept: string): Promise<{ name: string; bytes: Uint8Array } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = async () => {
      const file = input.files?.[0]
      resolve(file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null)
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Ask the person to choose one or more files (an empty list if cancelled). */
export function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = accept
    input.onchange = () => resolve(Array.from(input.files ?? []))
    input.oncancel = () => resolve([])
    input.click()
  })
}

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}
