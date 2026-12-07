/**
 * Settings for reading and writing comfort (audit P1, D81): the app's text
 * size, defaults for new documents, and the list of keyboard shortcuts.
 * Kept on this computer; nothing in your spaces changes.
 */
import { Keyboard } from 'lucide-react'
import { useState } from 'react'
import {
  applyTextSize,
  browserStorage,
  loadDocumentDefaults,
  loadSmartPunctuation,
  loadTextSize,
  saveDocumentDefaults,
  saveSmartPunctuation,
  saveTextSize,
  TEXT_SIZES,
  type DocumentDefaults,
  type TextSize,
} from '../../app/preferences'
import { DOC_FONTS, PAPERS } from '../../core/pageSetup'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/Panel'
import { Segmented } from '../../ui/Segmented'
import { useShortcutsHelp } from '../../ui/ShortcutsDialog'
import styles from './SettingsPage.module.css'

const SIZES = [11, 12, 13, 14, 16, 18, 20]

export function TextSizeSetting() {
  const [size, setSize] = useState<TextSize>(() => loadTextSize(browserStorage()))
  const choose = (next: TextSize) => {
    setSize(next)
    applyTextSize(document.documentElement, next)
    saveTextSize(browserStorage(), next)
  }
  return (
    <div className={styles.row}>
      <div>
        <h3 className={styles.label}>Text size</h3>
        <p className={styles.hint}>Makes all of Omnia’s words and buttons bigger.</p>
      </div>
      <Segmented
        label="Text size"
        options={TEXT_SIZES.map(({ value, label }) => ({ value, label }))}
        value={size}
        onChange={choose}
      />
    </div>
  )
}

export function WritingPreferences() {
  const [on, setOn] = useState(() => loadSmartPunctuation(browserStorage()))
  const choose = (next: 'on' | 'off') => {
    setOn(next === 'on')
    saveSmartPunctuation(browserStorage(), next === 'on')
  }
  return (
    <Panel title="Writing">
      <div className={styles.row}>
        <div>
          <h3 className={styles.label}>Smart punctuation</h3>
          <p className={styles.hint}>
            As you type, straight quotes become curly (“ ” ‘ ’), two hyphens become a dash (—) and
            three dots become “…”. Press Backspace straight after to keep what you typed. Scripts
            always keep plain punctuation.
          </p>
        </div>
        <Segmented
          label="Smart punctuation"
          options={[
            { value: 'on', label: 'On' },
            { value: 'off', label: 'Off' },
          ]}
          value={on ? 'on' : 'off'}
          onChange={choose}
        />
      </div>
    </Panel>
  )
}

export function DocumentDefaultsSettings() {
  const [d, setD] = useState<DocumentDefaults>(() => loadDocumentDefaults(browserStorage()))
  const set = (changes: Partial<DocumentDefaults>) => {
    const next = { ...d, ...changes }
    for (const k of Object.keys(next) as Array<keyof DocumentDefaults>)
      if (next[k] === undefined) delete next[k]
    setD(next)
    saveDocumentDefaults(browserStorage(), next)
  }
  const KIND = 'As each kind suggests'
  return (
    <Panel title="New documents">
      <div className={styles.section}>
        <p className={styles.hint}>
          How new documents start out. Each kind of writing comes set up for itself — choose here to
          start every new one your way instead. Scripts keep their standard font and size, and
          writing in a story follows the story’s page setup. You can still change any document.
        </p>
        <div className={styles.defaults}>
          <label className={styles.field}>
            <span className={styles.label}>Font</span>
            <select
              className={styles.select}
              value={d.font ?? ''}
              onChange={(e) => set({ font: e.target.value || undefined })}
            >
              <option value="">{KIND}</option>
              {DOC_FONTS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Text size</span>
            <select
              className={styles.select}
              value={d.size ?? ''}
              onChange={(e) => set({ size: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">{KIND}</option>
              {SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} pt
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Paper</span>
            <select
              className={styles.select}
              value={d.page ?? ''}
              onChange={(e) =>
                set({ page: (e.target.value || undefined) as DocumentDefaults['page'] })
              }
            >
              <option value="">{KIND}</option>
              {PAPERS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Opens as</span>
            <select
              className={styles.select}
              value={d.view ?? ''}
              onChange={(e) =>
                set({ view: (e.target.value || undefined) as DocumentDefaults['view'] })
              }
            >
              <option value="">{KIND}</option>
              <option value="continuous">Continuous</option>
              <option value="page">Page layout</option>
            </select>
          </label>
        </div>
      </div>
    </Panel>
  )
}

export function ShortcutsSetting() {
  const open = useShortcutsHelp((s) => s.setOpen)
  return (
    <Panel title="Keyboard shortcuts">
      <div className={styles.row}>
        <p className={styles.hint}>
          Quicker ways to do things — press ? anywhere (when you’re not typing) to see them too.
        </p>
        <Button variant="secondary" onClick={() => open(true)}>
          <Keyboard size={15} aria-hidden="true" /> See all shortcuts
        </Button>
      </div>
    </Panel>
  )
}
