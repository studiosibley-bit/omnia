/**
 * The script breakdown (D121): every scene's place, time, length and people,
 * then the same by character and by place, with a spreadsheet to download.
 */
import { useState } from 'react'
import {
  breakdownCsv,
  formatEighths,
  type Breakdown,
  type BreakdownTable,
  type Person,
} from '../../core/breakdown'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { saveFile } from '../../ui/download'
import { Segmented } from '../../ui/Segmented'
import { toast } from '../../ui/toast'
import styles from './Breakdown.module.css'

const TABLES: Array<{ value: BreakdownTable; label: string }> = [
  { value: 'scenes', label: 'By scene' },
  { value: 'cast', label: 'By character' },
  { value: 'places', label: 'By place' },
]
const FILE_PART: Record<BreakdownTable, string> = {
  scenes: 'scenes',
  cast: 'characters',
  places: 'places',
}

const names = (people: Person[]) => people.map((p) => p.name).join(', ')
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function BreakdownDialog({
  title,
  breakdown: b,
  onClose,
}: {
  title: string
  breakdown: Breakdown
  onClose: () => void
}) {
  const [table, setTable] = useState<BreakdownTable>('scenes')

  async function download() {
    const csv = new TextEncoder().encode(breakdownCsv(b, table))
    const name = `${title || 'Script'} — breakdown, ${FILE_PART[table]}.csv`
    try {
      if (await saveFile(csv, name, 'text/csv')) toast('Saved the breakdown.')
    } catch {
      toast('That download didn’t work. Please try again.', { tone: 'error' })
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Breakdown"
      description={`“${title || 'Untitled'}”: ${plural(b.scenes.length, 'scene')}, ${formatEighths(b.eighths)} pages, ${plural(b.cast.length, 'character')}, ${plural(b.places.length, 'place')}.`}
      width="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={() => void download()} disabled={!b.scenes.length}>
            Download spreadsheet
          </Button>
        </>
      }
    >
      {b.scenes.length === 0 ? (
        <p className={styles.hint}>
          Nothing to break down yet. Scenes show here once the script has scene headings (INT. or
          EXT.).
        </p>
      ) : (
        <div className={styles.breakdown}>
          <Segmented label="Show" options={TABLES} value={table} onChange={setTable} />
          <div className={styles.scroll}>
            {table === 'scenes' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Scene</th>
                    <th scope="col" className={styles.num}>
                      Pages
                    </th>
                    <th scope="col">Speaking</th>
                    <th scope="col">Also there</th>
                  </tr>
                </thead>
                <tbody>
                  {b.scenes.map((s) => (
                    <tr key={s.number}>
                      <td className={styles.num}>{s.number}</td>
                      <td>
                        <span className={styles.heading}>{s.heading}</span>
                      </td>
                      <td className={styles.num}>{formatEighths(s.eighths)}</td>
                      <td>{names(s.speaking) || <span className={styles.none}>No one</span>}</td>
                      <td>{names(s.silent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {table === 'cast' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Character</th>
                    <th scope="col">Scenes</th>
                    <th scope="col" className={styles.num}>
                      Speeches
                    </th>
                    <th scope="col" className={styles.num}>
                      Pages
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {b.cast.map((c) => (
                    <tr key={c.entityId ?? c.name}>
                      <th scope="row">{c.name}</th>
                      <td>
                        {c.scenes.join(', ')}{' '}
                        <span className={styles.none}>({plural(c.scenes.length, 'scene')})</span>
                      </td>
                      <td className={styles.num}>{c.speeches}</td>
                      <td className={styles.num}>{formatEighths(c.eighths)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {table === 'places' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Place</th>
                    <th scope="col">Int/Ext</th>
                    <th scope="col">Times</th>
                    <th scope="col">Scenes</th>
                    <th scope="col" className={styles.num}>
                      Pages
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {b.places.map((p) => (
                    <tr key={p.entityId ?? p.name}>
                      <th scope="row">{p.name}</th>
                      <td>{p.inOut.join(' ')}</td>
                      <td>{p.times.join(', ')}</td>
                      <td>{p.scenes.join(', ')}</td>
                      <td className={styles.num}>{formatEighths(p.eighths)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className={styles.hint}>
            Names in the script are matched to your characters and places, so “MARA” and Mara
            Calloway count as one. Pages are measured in eighths, as film crews do.
          </p>
        </div>
      )}
    </Dialog>
  )
}
