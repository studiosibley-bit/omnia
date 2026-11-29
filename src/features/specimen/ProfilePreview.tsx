import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clapperboard,
  History,
  ImagePlus,
  Images,
  Pencil,
  Share2,
  StickyNote,
  TrendingUp,
  User,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import styles from './ProfilePreview.module.css'

/*
 * Static mock of an entity profile (a Character). Sample content only —
 * in Stage 1 this is driven by real entities, fields and links.
 */

const sections: Array<{ label: string; icon: LucideIcon }> = [
  { label: 'Overview', icon: User },
  { label: 'History', icon: History },
  { label: 'Relationships', icon: Share2 },
  { label: 'Development', icon: TrendingUp },
  { label: 'Scenes', icon: Clapperboard },
  { label: 'Notes', icon: StickyNote },
  { label: 'Media', icon: Images },
]

const traits = ['Stubborn', 'Loyal', 'Watchful', 'Grieving', 'Wry']

const facts: Array<[string, string]> = [
  ['Age', '41'],
  ['Occupation', 'Lighthouse keeper'],
  ['Location', 'The Gullet Light'],
  ['Role', 'Protagonist'],
  ['Status', 'Alive'],
]

type Cat = 'violet' | 'blue' | 'teal' | 'amber' | 'rose' | 'green' | 'orange'

const relations: Array<{ name: string; kind: string; cat: Cat; x: number; y: number }> = [
  { name: 'Ilse Ashvale', kind: 'Sister', cat: 'teal', x: 20, y: 20 },
  { name: 'Oren Vell', kind: 'Rival', cat: 'orange', x: 80, y: 20 },
  { name: 'Wren', kind: 'Ward', cat: 'rose', x: 20, y: 78 },
  { name: 'Brother Cassian', kind: 'Mentor', cat: 'amber', x: 80, y: 78 },
]

const arc = ['Steadfast', 'Shaken', 'Searching', 'Released']
const arcCurrent = 2

const scenes: Array<[string, string]> = [
  ['1.2', 'The bell goes quiet'],
  ['3.1', 'A boat with no one rowing'],
  ['7.4', 'What the tide gives back'],
]

function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
}

export function ProfilePreview() {
  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <button type="button" className={styles.back} aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <span>Characters</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Maren Ashvale</span>
      </nav>

      <div className={styles.layout}>
        {/* ---------- Left: portrait + section nav ---------- */}
        <aside className={styles.left}>
          <div className={styles.portrait}>
            <ImagePlus size={22} strokeWidth={1.5} aria-hidden="true" />
            <span>Add portrait</span>
          </div>
          <button type="button" className={styles.editButton}>
            <Pencil size={14} aria-hidden="true" /> Edit profile
          </button>
          <ul className={styles.sectionNav}>
            {sections.map(({ label, icon: Icon }, i) => (
              <li key={label}>
                <button type="button" aria-current={i === 0 ? 'true' : undefined}>
                  <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* ---------- Middle: identity + about ---------- */}
        <section className={styles.middle} aria-labelledby="entity-name">
          <h1 id="entity-name" className={styles.name}>
            Maren Ashvale
          </h1>
          <p className={styles.role}>Protagonist</p>
          <p className={styles.quote}>“Someone has to keep the light.”</p>

          <ul className={styles.traits} aria-label="Traits">
            {traits.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>

          <h2 className={styles.heading}>About</h2>
          <p className={styles.about}>
            The last keeper of the Gullet Light, Maren has spent nineteen years refusing to leave a
            rock the sea is slowly taking back. She reads the tides like scripture and trusts almost
            no one — least of all the people who keep telling her the drowned village below the cove
            is empty.
          </p>

          <dl className={styles.facts}>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}:</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          <h2 className={styles.heading}>Appears in</h2>
          <ol className={styles.scenes}>
            {scenes.map(([n, title]) => (
              <li key={n}>
                <BookOpen size={15} aria-hidden="true" />
                <span className={styles.sceneNum}>{n}</span>
                {title}
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Right: relationships + arc ---------- */}
        <div className={styles.right}>
          <section className={styles.card} aria-labelledby="rel-title">
            <header className={styles.cardHeader}>
              <h2 id="rel-title">Relationships</h2>
              <button type="button" className={styles.viewAll}>
                View all <ArrowRight size={14} aria-hidden="true" />
              </button>
            </header>
            <div className={styles.graph}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {relations.map((r) => (
                  <line key={r.name} x1="50" y1="49" x2={r.x} y2={r.y} />
                ))}
              </svg>
              <div
                className={`${styles.node} ${styles.nodeCenter}`}
                style={{ left: '50%', top: '49%' }}
              >
                <span className={styles.avatar}>MA</span>
              </div>
              {relations.map((r) => (
                <div
                  key={r.name}
                  className={styles.node}
                  style={
                    {
                      left: `${r.x}%`,
                      top: `${r.y}%`,
                      '--cat': `var(--color-cat-${r.cat})`,
                    } as CSSProperties
                  }
                >
                  <span className={styles.avatar}>{initials(r.name)}</span>
                  <span className={styles.nodeName}>{r.name}</span>
                  <span className={styles.nodeKind}>({r.kind})</span>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.card} aria-labelledby="arc-title">
            <header className={styles.cardHeader}>
              <h2 id="arc-title">Character Arc</h2>
            </header>
            <ol
              className={styles.arc}
              style={{ '--progress': arcCurrent / (arc.length - 1) } as CSSProperties}
            >
              {arc.map((stage, i) => (
                <li
                  key={stage}
                  data-state={i < arcCurrent ? 'past' : i === arcCurrent ? 'current' : 'future'}
                  aria-current={i === arcCurrent ? 'step' : undefined}
                >
                  <span className={styles.arcDot} aria-hidden="true" />
                  {stage}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
