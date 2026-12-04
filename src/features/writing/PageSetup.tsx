/**
 * Page setup (D71): paper, orientation, margins, font, spacing, header,
 * footer and page numbers. The same fields appear when you start a document
 * and in its Details panel. Each change is applied as you make it.
 */
import type { PaperSize, WritingSettings } from '../../core/model/types'
import { DOC_FONTS, marginsOf, PAPERS, pageSize } from '../../core/pageSetup'
import { Segmented } from '../../ui/Segmented'
import styles from './Writing.module.css'

const SIZES = [9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20]
const LINE_SPACING: Array<[number, string]> = [
  [1, 'Single'],
  [1.15, '1.15'],
  [1.4, '1.4'],
  [1.5, '1.5'],
  [1.6, '1.6'],
  [1.7, '1.7'],
  [2, 'Double'],
]
const PARA_SPACING: Array<[number, string]> = [
  [0, 'None'],
  [0.4, 'Small'],
  [0.8, 'Medium'],
  [1.2, 'Large'],
]

/** A select whose current value is always listed (even an unusual one). */
function withCurrent(list: Array<[number, string]>, value: number | undefined) {
  if (value === undefined || list.some(([n]) => n === value)) return list
  return [...list, [value, String(value)] as [number, string]].sort((a, b) => a[0] - b[0])
}

function Inches({
  label,
  value,
  min = 0,
  max = 48,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  onChange: (n: number) => void
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <span className={styles.unitInput}>
        <input
          className={styles.input}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={0.25}
          value={Math.round(value * 100) / 100}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (e.target.value !== '' && Number.isFinite(n))
              onChange(Math.min(max, Math.max(min, n)))
          }}
        />
        <span aria-hidden="true">in</span>
      </span>
    </label>
  )
}

export function PageSetupFields({
  settings: s,
  onChange,
  script = false,
}: {
  /** The document's settings, with its kind's defaults filled in. */
  settings: WritingSettings
  onChange: (changes: WritingSettings) => void
  /** Screenplays keep the industry format: only paper and page numbers. */
  script?: boolean
}) {
  const page = pageSize(s)
  const m = marginsOf(s)
  const setMargin = (side: keyof typeof m, n: number) => onChange({ margins: { ...m, [side]: n } })
  return (
    <div className={styles.pageSetup}>
      <fieldset className={styles.setupGroup}>
        <legend>Paper</legend>
        <div className={styles.fieldRow}>
          <label className={styles.field}>
            <span>Size</span>
            <select
              className={styles.input}
              value={s.page ?? 'letter'}
              onChange={(e) => {
                const key = e.target.value as PaperSize
                // Custom starts from the size you had.
                onChange(
                  key === 'custom'
                    ? {
                        page: key,
                        pageWidth: s.orientation === 'landscape' ? page.height : page.width,
                        pageHeight: s.orientation === 'landscape' ? page.width : page.height,
                      }
                    : { page: key },
                )
              }}
            >
              {(script ? PAPERS.filter((p) => p.key === 'letter' || p.key === 'a4') : PAPERS).map(
                (p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ),
              )}
              {!script && <option value="custom">Custom size…</option>}
            </select>
          </label>
          {!script && (
            <div className={styles.field}>
              <span>Orientation</span>
              <Segmented
                label="Orientation"
                options={[
                  { value: 'portrait', label: 'Portrait' },
                  { value: 'landscape', label: 'Landscape' },
                ]}
                value={s.orientation ?? 'portrait'}
                onChange={(orientation) => onChange({ orientation })}
              />
            </div>
          )}
        </div>
        {s.page === 'custom' && !script && (
          <div className={styles.fieldRow}>
            <Inches
              label="Width"
              min={2}
              value={s.pageWidth ?? 8.5}
              onChange={(pageWidth) => onChange({ pageWidth })}
            />
            <Inches
              label="Height"
              min={2}
              value={s.pageHeight ?? 11}
              onChange={(pageHeight) => onChange({ pageHeight })}
            />
          </div>
        )}
        {!script && (
          <div className={styles.marginGrid} role="group" aria-label="Margins">
            <Inches
              label="Top margin"
              max={page.height / 2 - 0.5}
              value={m.top}
              onChange={(n) => setMargin('top', n)}
            />
            <Inches
              label="Bottom margin"
              max={page.height / 2 - 0.5}
              value={m.bottom}
              onChange={(n) => setMargin('bottom', n)}
            />
            <Inches
              label="Left margin"
              max={page.width / 2 - 0.5}
              value={m.left}
              onChange={(n) => setMargin('left', n)}
            />
            <Inches
              label="Right margin"
              max={page.width / 2 - 0.5}
              value={m.right}
              onChange={(n) => setMargin('right', n)}
            />
          </div>
        )}
      </fieldset>

      {!script && (
        <fieldset className={styles.setupGroup}>
          <legend>Text</legend>
          <div className={styles.fieldRow}>
            <label className={styles.field}>
              <span>Font</span>
              <select
                className={styles.input}
                value={s.font ?? 'serif'}
                onChange={(e) => onChange({ font: e.target.value })}
              >
                {DOC_FONTS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Size</span>
              <select
                className={styles.input}
                value={s.size ?? 12}
                onChange={(e) => onChange({ size: Number(e.target.value) })}
              >
                {withCurrent(
                  SIZES.map((n): [number, string] => [n, `${n} pt`]),
                  s.size,
                ).map(([n, l]) => (
                  <option key={n} value={n}>
                    {l.endsWith('pt') ? l : `${l} pt`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.fieldRow}>
            <label className={styles.field}>
              <span>Line spacing</span>
              <select
                className={styles.input}
                value={s.lineHeight ?? 1.6}
                onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
              >
                {withCurrent(LINE_SPACING, s.lineHeight).map(([n, l]) => (
                  <option key={n} value={n}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Space between paragraphs</span>
              <select
                className={styles.input}
                value={s.indent ? 0 : (s.paragraphSpacing ?? 0.6)}
                disabled={!!s.indent}
                title={s.indent ? 'Indented paragraphs sit right under each other' : undefined}
                onChange={(e) => onChange({ paragraphSpacing: Number(e.target.value) })}
              >
                {withCurrent(PARA_SPACING, s.indent ? 0 : (s.paragraphSpacing ?? 0.6)).map(
                  ([n, l]) => (
                    <option key={n} value={n}>
                      {l}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={!!s.indent}
              onChange={(e) => onChange({ indent: e.target.checked })}
            />
            Indent paragraphs like a book
          </label>
        </fieldset>
      )}

      <fieldset className={styles.setupGroup}>
        <legend>Header and footer</legend>
        {!script && (
          <div className={styles.fieldRow}>
            <label className={styles.field}>
              <span>Header</span>
              <input
                className={styles.input}
                value={s.header ?? ''}
                maxLength={120}
                placeholder="e.g. Surname / TITLE"
                onChange={(e) => onChange({ header: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span>Footer</span>
              <input
                className={styles.input}
                value={s.footer ?? ''}
                maxLength={120}
                placeholder="e.g. Draft two"
                onChange={(e) => onChange({ footer: e.target.value })}
              />
            </label>
          </div>
        )}
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={!!s.pageNumbers}
            onChange={(e) => onChange({ pageNumbers: e.target.checked })}
          />
          Number the pages
        </label>
      </fieldset>
    </div>
  )
}
