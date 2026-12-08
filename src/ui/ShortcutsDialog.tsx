import { create } from 'zustand'
import { Button } from './Button'
import { Dialog } from './Dialog'
import styles from './ShortcutsDialog.module.css'

export const useShortcutsHelp = create<{ open: boolean; setOpen: (o: boolean) => void }>()(
  (set) => ({ open: false, setOpen: (open) => set({ open }) }),
)

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'

const GROUPS: Array<[string, Array<[string, string]>]> = [
  [
    'Everywhere',
    [
      [`${MOD} K`, 'Search, jump to anything, or create'],
      [`${MOD} Z`, 'Undo'],
      [isMac ? '⌘ ⇧ Z' : 'Ctrl Y', 'Redo'],
      [`${MOD} \\`, 'Hide or show the sidebar'],
      ['?', 'Show these shortcuts'],
    ],
  ],
  [
    'Writing',
    [
      ['@', 'Mention an entry (or create one)'],
      [`${MOD} click`, 'Open the entry a mention points to'],
      ['Enter', 'From a title, jump into the page'],
    ],
  ],
  [
    'Notes & bullets',
    [
      ['Enter', 'New bullet'],
      ['Shift Enter', 'Line break inside a bullet'],
      ['Tab / Shift Tab', 'Indent / outdent'],
      ['Backspace', 'Join with the bullet above, or delete an empty one'],
      [`${MOD} ↑ / ↓`, 'Collapse / expand'],
      [isMac ? '⌥ ⇧ ↑ / ↓' : 'Alt Shift ↑ / ↓', 'Move a bullet up / down'],
      [`${MOD} Enter`, 'Mark done'],
      [`${MOD} ] / ${MOD} [`, 'Zoom in / out (or click a bullet’s dot)'],
    ],
  ],
  [
    'Maps',
    [
      ['Tab', 'Grow a branch (whiteboard: a connected card)'],
      ['Enter', 'Add the next idea'],
      ['Type', 'Replace a card’s words (F2 or Space to edit)'],
      ['@', 'Make the card an entry'],
      ['Arrows', 'Move between cards'],
      [`${MOD} ↑ / ↓`, 'Fold / unfold a branch'],
      ['Delete', 'Remove a card or line'],
      ['Double-click', 'Add a card anywhere'],
    ],
  ],
  [
    'Lists',
    [
      ['Type + Enter', 'Add an entry without leaving the list'],
      ['“Call Mum tomorrow”', 'Tasks pick up their due date from what you type'],
    ],
  ],
]

export function ShortcutsDialog() {
  const { open, setOpen } = useShortcutsHelp()
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Keyboard shortcuts"
      width="lg"
      footer={
        <Button variant="primary" onClick={() => setOpen(false)}>
          Done
        </Button>
      }
    >
      <div className={styles.groups}>
        {GROUPS.map(([title, rows]) => (
          <section key={title} aria-label={title}>
            <h3 className={styles.title}>{title}</h3>
            <dl className={styles.rows}>
              {rows.map(([keys, what]) => (
                <div key={keys + what}>
                  <dt>
                    <kbd>{keys}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
