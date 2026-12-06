/**
 * Automatic updates for the desktop app (D100). New versions are published on
 * GitHub and signed; the app only installs ones carrying Omnia's signature.
 * In a browser there's nothing to do: the page is always the newest.
 */
import { isTauri } from '@tauri-apps/api/core'

export interface FoundUpdate {
  version: string
  /** Download, install, and restart into the new version. */
  install: () => Promise<void>
}

/** A newer version, if there is one. Throws if the check couldn't be made. */
export async function findUpdate(): Promise<FoundUpdate | null> {
  if (!isTauri()) return null
  const { check } = await import('@tauri-apps/plugin-updater')
  const update = await check()
  if (!update) return null
  return {
    version: update.version,
    install: async () => {
      await update.downloadAndInstall()
      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    },
  }
}

/** This copy's version, in the desktop app; null in a browser. */
export async function appVersion(): Promise<string | null> {
  if (!isTauri()) return null
  const { getVersion } = await import('@tauri-apps/api/app')
  return getVersion()
}
