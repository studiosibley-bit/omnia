import { Lightbulb, MapPin, Plus, Sparkles, Swords, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Segmented } from '../../ui/Segmented'
import { ThemeSwitcher } from '../../ui/ThemeSwitcher'
import styles from './DesignSystem.module.css'

/* Design-system reference: type, colour, controls and a sample canvas node. */

const displayFonts = [
  { value: 'Cormorant Garamond Variable', label: 'Cormorant' },
  { value: 'EB Garamond Variable', label: 'EB Garamond' },
  { value: 'Newsreader Variable', label: 'Newsreader' },
] as const
type DisplayFont = (typeof displayFonts)[number]['value']

const surfaces = [
  'bg',
  'surface',
  'surface-raised',
  'surface-sunken',
  'surface-hover',
  'border',
  'border-strong',
]
const inks = ['text', 'text-muted', 'text-faint', 'accent', 'accent-fill', 'accent-soft', 'focus']
const states = ['success', 'warning', 'danger', 'info']
const cats = ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'rose']

const scale = [
  ['display', 'The Drowned Archive', 'display'],
  ['3xl', 'Maren Ashvale', 'display'],
  ['2xl', 'The Salt Road', 'display'],
  ['xl', 'House Ashvale', 'display'],
  ['lg', 'Relationships', 'sans'],
  ['md', 'A lighthouse keeper who reads the tides like scripture.', 'sans'],
  ['base', 'A lighthouse keeper who reads the tides like scripture.', 'sans'],
  ['sm', 'Last edited 4 minutes ago · Appears in 12 scenes', 'sans'],
  ['xs', 'CHARACTER · THE TIDELANDS', 'sans'],
] as const

const nodes: Array<{ title: string; icon: LucideIcon; cat: string; items: string[] }> = [
  { title: 'Themes', icon: Sparkles, cat: 'amber', items: ['Duty', 'Grief', 'Letting go'] },
  {
    title: 'Settings',
    icon: MapPin,
    cat: 'green',
    items: ['The Gullet Light', 'Saltmere', 'The drowned village'],
  },
  { title: 'Conflicts', icon: Swords, cat: 'orange', items: ['Keeper vs. Sea', 'Keeper vs. Self'] },
  {
    title: 'Plot ideas',
    icon: Lightbulb,
    cat: 'violet',
    items: ['The bell goes quiet', 'A door washes ashore'],
  },
]

export function DesignSystem() {
  const [display, setDisplay] = useState<DisplayFont>('Cormorant Garamond Variable')

  useEffect(() => {
    document.documentElement.style.setProperty('--font-display', `'${display}', Georgia, serif`)
  }, [display])

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Stage 0</p>
          <h1 className={styles.title}>Design system</h1>
        </div>
        <div className={styles.pickers}>
          <Segmented
            label="Display typeface"
            options={displayFonts}
            value={display}
            onChange={setDisplay}
          />
          <ThemeSwitcher />
        </div>
      </header>

      <Section title="Type scale">
        <div className={styles.scale}>
          {scale.map(([size, sample, family]) => (
            <div key={size} className={styles.scaleRow}>
              <code>{size}</code>
              <span
                style={{
                  fontSize: `var(--text-${size})`,
                  fontFamily: `var(--font-${family})`,
                  fontWeight: family === 'display' ? 500 : size === 'lg' ? 600 : 400,
                  letterSpacing: size === 'xs' ? 'var(--tracking-caps)' : undefined,
                }}
              >
                {sample}
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Colour">
        <SwatchRow label="Surfaces" names={surfaces} />
        <SwatchRow label="Ink & accent" names={inks} />
        <SwatchRow label="States" names={states} />
        <SwatchRow label="Categories" names={cats.map((c) => `cat-${c}`)} />
      </Section>

      <Section title="Canvas nodes (Stage 2 preview)">
        <div className={styles.nodes}>
          {nodes.map(({ title, icon: Icon, cat, items }) => (
            <article
              key={title}
              className={styles.node}
              style={{ '--cat': `var(--color-cat-${cat})` } as CSSProperties}
            >
              <h3>
                <Icon size={18} aria-hidden="true" />
                {title}
              </h3>
              <ul>
                {items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </article>
          ))}
          <article className={`${styles.node} ${styles.nodeHero}`}>
            <span>The Drowned Archive</span>
          </article>
        </div>
      </Section>

      <Section title="Controls">
        <div className={styles.controlRow}>
          <button type="button" className={styles.btnPrimary}>
            <Plus size={15} aria-hidden="true" /> New entry
          </button>
          <button type="button" className={styles.btnSecondary}>
            Add link
          </button>
          <button type="button" className={styles.btnGhost}>
            Cancel
          </button>
        </div>
        <ul className={styles.tags} aria-label="Tag examples">
          <li>Drama</li>
          <li>Coming of age</li>
          <li>Gothic</li>
        </ul>
        <div className={styles.status}>
          <span>
            <i style={{ background: 'var(--color-success)' }} /> Saved
          </span>
          <span>
            <i style={{ background: 'var(--color-warning)' }} /> Last backup 9 days ago
          </span>
          <span>
            <i style={{ background: 'var(--color-danger)' }} /> Couldn’t save — retrying
          </span>
          <span>
            <i style={{ background: 'var(--color-info)' }} /> In progress
          </span>
        </div>
      </Section>

      <Section title="Reading text (manuscript)">
        <article className={styles.prose}>
          <h3>What the Tide Gives Back</h3>
          <p>
            The water came in grey and went out silver, and between those two colours Maren had
            learned to read almost anything. A storm three days off. A ship that had lost its nerve.
            The particular stillness that meant something had come loose from the bottom of the cove
            and was rising, slowly, toward the light.
          </p>
          <p>
            She did not go down to the shingle to look. <em>You never go to meet it,</em> her
            brother used to say, <em>you let it decide whether it wants to be found.</em> So she
            trimmed the wick and wound the clockwork and waited, and by morning there was a wooden
            door lying on the rocks, still on its hinges, painted the blue the village had used for
            luck.
          </p>
        </article>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionLabel}>{title}</h2>
      {children}
    </section>
  )
}

function SwatchRow({ label, names }: { label: string; names: string[] }) {
  return (
    <div className={styles.swatchGroup}>
      <h3 className={styles.swatchLabel}>{label}</h3>
      <ul className={styles.swatches}>
        {names.map((name) => (
          <li key={name}>
            <span
              className={styles.chip}
              style={{ background: `var(--color-${name})` }}
              aria-hidden="true"
            />
            <code>{name}</code>
          </li>
        ))}
      </ul>
    </div>
  )
}
