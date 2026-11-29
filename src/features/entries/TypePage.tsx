import { Plus } from 'lucide-react'
import { useMemo, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { useSearchQuery } from '../../app/AppShell'
import { entitiesOfType } from '../../core/doc'
import { useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { NotFound } from '../space/SpaceLayout'
import { displayValue, initials } from './display'
import { useCreateEntry } from './useCreateEntry'
import styles from './TypePage.module.css'

/** All entries of one type, e.g. every Character in the space. */
export function TypePage() {
  const { typeId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const type = doc.entityTypes[typeId]
  const query = useSearchQuery((s) => s.query.trim().toLowerCase())
  const createEntry = useCreateEntry()

  const entries = useMemo(() => (type ? entitiesOfType(doc, type.id) : []), [doc, type])
  const visible = query
    ? entries.filter(
        (e) =>
          e.title.toLowerCase().includes(query) ||
          e.summary.toLowerCase().includes(query) ||
          e.tags.some((t) => t.toLowerCase().includes(query)),
      )
    : entries

  if (!type || type.deletedAt !== undefined) {
    return (
      <NotFound
        title="This list couldn’t be found"
        body="The entry type may have been removed."
        to={`/space/${doc.space.id}`}
        back={`Back to ${doc.space.title}`}
      />
    )
  }

  const create = () => createEntry(doc.space.id, type.id, type.name)

  return (
    <div
      className={styles.page}
      style={{ '--cat': `var(--color-cat-${type.color})` } as CSSProperties}
    >
      <header className={styles.header}>
        <span className={styles.badge}>
          <EntityIcon name={type.icon} size={22} />
        </span>
        <div className={styles.heading}>
          <h1 className={styles.title}>{type.pluralName}</h1>
          <p className={styles.meta}>
            {plural(entries.length, type.name.toLowerCase(), type.pluralName.toLowerCase())}
          </p>
        </div>
        <Button variant="primary" onClick={create}>
          <Plus size={16} aria-hidden="true" /> New {type.name.toLowerCase()}
        </Button>
      </header>

      {entries.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>
            <EntityIcon name={type.icon} size={28} strokeWidth={1.5} />
          </span>
          <h2>No {type.pluralName.toLowerCase()} yet</h2>
          <p>
            Each {type.name.toLowerCase()} gets its own page with{' '}
            {type.fieldDefs
              .slice(0, 3)
              .map((f) => f.label.toLowerCase())
              .join(', ')}{' '}
            and anything else you want to add.
          </p>
          <Button variant="primary" onClick={create}>
            <Plus size={16} aria-hidden="true" /> Create the first one
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className={styles.noMatch}>Nothing matches “{query}”.</p>
      ) : (
        <ul className={styles.grid}>
          {visible.map((e) => {
            const details = e.fields
              .map((f) => [f.label, displayValue(f)] as const)
              .filter(([, v]) => v && v.length <= 40)
              .slice(0, 2)
            return (
              <li key={e.id}>
                <Link to={`/space/${doc.space.id}/entry/${e.id}`} className={styles.card}>
                  <span className={styles.monogram} aria-hidden="true">
                    {initials(e.title)}
                  </span>
                  <span className={styles.cardBody}>
                    <span className={styles.cardTitle}>{e.title || 'Untitled'}</span>
                    {e.summary && <span className={styles.summary}>{e.summary}</span>}
                    {details.length > 0 && (
                      <span className={styles.details}>
                        {details.map(([label, value]) => (
                          <span key={label}>
                            <span className={styles.detailLabel}>{label}</span> {value}
                          </span>
                        ))}
                      </span>
                    )}
                    <span className={styles.edited}>Edited {timeAgo(e.updatedAt)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
