/**
 * Settings (D57). Appearance: light / dark / system, and a colour theme — a
 * preset or your own accent colour and background tint. Purely visual: kept on
 * this computer, applied at once, and nothing in your spaces changes. Also
 * here: the app's text size, defaults for new documents, keyboard shortcuts
 * (P1, D81) and backing everything up.
 */
import { Check, RotateCcw, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import {
  applyAppearance,
  DEFAULT_APPEARANCE,
  hexToHsl,
  loadAppearance,
  paletteOf,
  paletteTokens,
  PRESETS,
  saveAppearance,
  type Appearance,
  type Palette,
} from '../../app/palette'
import {
  applyThemePreference,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  type ThemePreference,
} from '../../app/theme'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { saveFile, today } from '../../ui/download'
import { timeAgo } from '../../ui/format'
import { Panel } from '../../ui/Panel'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import { appVersion, findUpdate, type FoundUpdate } from '../../ui/updates'
import { AutoBackupSetting } from './AutoBackupSetting'
import {
  DocumentDefaultsSettings,
  ShortcutsSetting,
  TextSizeSetting,
  WritingPreferences,
} from './PreferenceSettings'
import styles from './SettingsPage.module.css'

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

/** Lets the top bar's sun/moon follow a change made here. */
export const THEME_EVENT = 'studio-theme-change'

const MODES: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'Match my computer' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** The app's own colours, for previews of "Studio". */
const BASE = {
  light: {
    bg: '#f4f4f7',
    surface: '#ffffff',
    border: '#e2e2e8',
    accent: '#5a48d6',
    soft: '#ebe8fc',
  },
  dark: {
    bg: '#0b0c0e',
    surface: '#141519',
    border: '#24262c',
    accent: '#a497fa',
    soft: '#241f42',
  },
}

function preview(p: Palette | null, mode: 'light' | 'dark') {
  const base = BASE[mode]
  if (!p) return base
  const t = paletteTokens(p, mode)
  return {
    bg: t['--color-bg'] ?? base.bg,
    surface: t['--color-surface'] ?? base.surface,
    border: t['--color-border'] ?? base.border,
    accent: t['--color-accent']!,
    soft: t['--color-accent-soft']!,
  }
}

function Swatch({ p, mode }: { p: Palette | null; mode: 'light' | 'dark' }) {
  const c = preview(p, mode)
  return (
    <span
      className={styles.swatch}
      aria-hidden="true"
      style={
        {
          '--s-bg': c.bg,
          '--s-surface': c.surface,
          '--s-border': c.border,
          '--s-accent': c.accent,
          '--s-soft': c.soft,
        } as CSSProperties
      }
    >
      <span className={styles.swatchSide} />
      <span className={styles.swatchMain}>
        <span className={styles.swatchLine} />
        <span className={styles.swatchLine} data-short />
        <span className={styles.swatchChip} />
        <span className={styles.swatchButton} />
      </span>
    </span>
  )
}

/** The desktop app's version, and checking for a newer one (D100). */
function UpdatesSetting() {
  const [version, setVersion] = useState<string | null>(null)
  const [state, setState] = useState<
    | { at: 'idle' | 'checking' | 'current' | 'failed' | 'installing' }
    | { at: 'found'; update: FoundUpdate }
  >({ at: 'idle' })
  useEffect(() => {
    let live = true
    void appVersion().then((v) => live && setVersion(v))
    return () => {
      live = false
    }
  }, [])
  if (!version) return null // In a browser the page is always the newest.

  async function checkNow() {
    setState({ at: 'checking' })
    try {
      const update = await findUpdate()
      setState(update ? { at: 'found', update } : { at: 'current' })
    } catch {
      setState({ at: 'failed' })
    }
  }

  async function install(update: FoundUpdate) {
    setState({ at: 'installing' })
    try {
      await update.install()
    } catch {
      setState({ at: 'failed' })
    }
  }

  const status =
    state.at === 'checking'
      ? 'Checking…'
      : state.at === 'current'
        ? 'You have the newest version.'
        : state.at === 'failed'
          ? 'Couldn’t reach the update server. Check your internet connection and try again.'
          : state.at === 'installing'
            ? 'Downloading the new version — Omnia will restart by itself.'
            : state.at === 'found'
              ? `Version ${state.update.version} is ready.`
              : 'Omnia looks for new versions each time it opens.'

  return (
    <Panel title="Updates">
      <div className={styles.row}>
        <p className={styles.hint} role="status">
          <strong>Omnia {version}.</strong> {status}
        </p>
        {state.at === 'found' ? (
          <Button onClick={() => void install(state.update)}>Update and restart</Button>
        ) : (
          <Button
            variant="secondary"
            disabled={state.at === 'checking' || state.at === 'installing'}
            onClick={() => void checkNow()}
          >
            <RotateCcw size={15} aria-hidden="true" /> Check for updates
          </Button>
        )}
      </div>
    </Panel>
  )
}

export function SettingsPage() {
  const { backupAll, getSetting } = useActions()
  // When you last backed up (A2, D97): undefined while loading, null for never.
  const [lastBackup, setLastBackup] = useState<number | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    void getSetting<number>('lastBackupAt').then((at) => {
      if (live) setLastBackup(at ?? null)
    })
    return () => {
      live = false
    }
  }, [getSetting])
  const [mode, setMode] = useState<ThemePreference>(() => loadThemePreference(storage()))
  const [look, setLook] = useState<Appearance>(() => loadAppearance(storage()))
  const shown = resolveTheme(
    mode,
    window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true,
  )

  function chooseMode(next: ThemePreference) {
    setMode(next)
    applyThemePreference(document.documentElement, next)
    saveThemePreference(storage(), next)
    window.dispatchEvent(new Event(THEME_EVENT))
  }

  function update(next: Appearance) {
    setLook(next)
    applyAppearance(document, next)
    saveAppearance(storage(), next)
  }

  function chooseTheme(key: string) {
    if (key === 'custom' && look.theme !== 'custom') {
      // Start your own from whatever you were using.
      const from = paletteOf(look)
      update({ theme: 'custom', custom: from ?? look.custom })
    } else update({ ...look, theme: key })
  }

  const setCustom = (changes: Partial<Palette>) =>
    update({ theme: 'custom', custom: { ...look.custom, ...changes } })

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Settings</h1>
      </header>

      <Panel title="Appearance">
        <div className={styles.section}>
          <div className={styles.row}>
            <div>
              <h3 className={styles.label}>Light or dark</h3>
              <p className={styles.hint}>“Match my computer” follows your computer’s setting.</p>
            </div>
            <Segmented label="Light or dark" options={MODES} value={mode} onChange={chooseMode} />
          </div>

          <TextSizeSetting />

          <div>
            <h3 className={styles.label}>Colour theme</h3>
            <p className={styles.hint}>
              Changes only how Omnia looks on this computer — your stories, entries and pictures
              aren’t touched. Colours for kinds of entries and subplots stay as they are.
            </p>
          </div>

          <div className={styles.themes} role="radiogroup" aria-label="Colour theme">
            {PRESETS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={look.theme === t.key}
                className={styles.theme}
                onClick={() => chooseTheme(t.key)}
              >
                <Swatch p={t.palette} mode={shown} />
                <span className={styles.themeName}>
                  {t.name}
                  {look.theme === t.key && <Check size={14} aria-hidden="true" />}
                </span>
                <span className={styles.themeDesc}>{t.description}</span>
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={look.theme === 'custom'}
              className={styles.theme}
              onClick={() => chooseTheme('custom')}
            >
              <Swatch p={look.custom} mode={shown} />
              <span className={styles.themeName}>
                Your own
                {look.theme === 'custom' && <Check size={14} aria-hidden="true" />}
              </span>
              <span className={styles.themeDesc}>Pick your colours</span>
            </button>
          </div>

          {look.theme === 'custom' && (
            <div className={styles.custom} aria-label="Your own colours">
              <label className={styles.field}>
                <span className={styles.label}>Accent colour</span>
                <span className={styles.colorRow}>
                  <input
                    type="color"
                    value={look.custom.accent}
                    aria-label="Accent colour"
                    onChange={(e) => setCustom({ accent: e.target.value })}
                  />
                  <code>{look.custom.accent}</code>
                </span>
                <span className={styles.hint}>
                  Buttons, links and the selected tab. It’s adjusted a little if needed so text
                  stays easy to read.
                </span>
              </label>

              <div className={styles.field}>
                <span className={styles.label}>Backgrounds</span>
                <Segmented
                  label="Backgrounds"
                  options={[
                    { value: 'plain', label: 'Plain grey' },
                    { value: 'tinted', label: 'Tinted' },
                  ]}
                  value={look.custom.tintHue === null ? 'plain' : 'tinted'}
                  onChange={(v) =>
                    setCustom(
                      v === 'plain'
                        ? { tintHue: null }
                        : {
                            tintHue: Math.round(
                              look.custom.tintHue ?? hexToHsl(look.custom.accent).h,
                            ),
                            tintStrength: look.custom.tintStrength || 0.5,
                          },
                    )
                  }
                />
                {look.custom.tintHue !== null && (
                  <>
                    <label className={styles.slider}>
                      <span>Tint colour</span>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        value={look.custom.tintHue}
                        className={styles.hue}
                        aria-label="Tint colour"
                        onChange={(e) => setCustom({ tintHue: Number(e.target.value) })}
                      />
                    </label>
                    <label className={styles.slider}>
                      <span>How strong</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={Math.round(look.custom.tintStrength * 100)}
                        aria-label="How strong the tint is"
                        onChange={(e) => setCustom({ tintStrength: Number(e.target.value) / 100 })}
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          )}

          {look.theme !== 'studio' && (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => update({ ...DEFAULT_APPEARANCE, custom: look.custom })}
              >
                <RotateCcw size={14} aria-hidden="true" /> Back to the original colours
              </Button>
            </div>
          )}
        </div>
      </Panel>

      <WritingPreferences />

      <DocumentDefaultsSettings />

      <ShortcutsSetting />

      <UpdatesSetting />

      <Panel title="Your data">
        <AutoBackupSetting />
        <div className={styles.row}>
          <p className={styles.hint}>
            Everything stays on this computer. A backup is one file with every space, picture and
            version in it — keep it on a USB stick or a cloud drive. To bring one back, use{' '}
            <Link to="/">Import on the Spaces page</Link>.
            {lastBackup !== undefined && (
              <>
                {' '}
                <strong>
                  {lastBackup === null
                    ? 'Not backed up on this computer yet.'
                    : `Last backed up ${timeAgo(lastBackup)}.`}
                </strong>
              </>
            )}
          </p>
          <Button
            variant="secondary"
            onClick={async () => {
              if (!(await saveFile(await backupAll(), `Omnia backup ${today()}.zip`))) return
              setLastBackup(Date.now())
              toast('Backed up. Keep that file somewhere safe.')
            }}
          >
            <ShieldCheck size={15} aria-hidden="true" /> Back up everything
          </Button>
        </div>
      </Panel>
    </div>
  )
}
