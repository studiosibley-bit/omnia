import { useMemo, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useSearchQuery } from '../../app/AppShell'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import { SPACE_KIND_INFO } from '../../core/presets'
import { useWorkspace } from '../../state/react'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import styles from './SpaceHome.module.css'

/** Overview of an open space: its entry types and recently edited entries. */
export function SpaceHome() {
  const doc = useWorkspace((s) => s.doc)!
  const query = useSearchQuery((s) => s.query.trim().toLowerCase())

  const { counts, recent } = useMemo(() => {
    const counts = new Map<string, number>()
    const live = liveEntities(doc)
    for (const e of live) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1)
    const recent = [...live].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6)
    return { counts, recent }
  }, [doc])

  const types = entityTypesInOrder(doc).filter(
    (t) => !query || t.pluralName.toLowerCase().includes(query),
  )
  const info = SPACE_KIND_INFO[doc.space.kind]
  const base = `/space/${doc.space.id}`
  const total = [...counts.values()].reduce((a, b) => a + b, 0)

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p
          className={styles.eyebrow}
          style={{ '--cat': `var(--color-cat-${info.color})` } as CSSProperties}
        >
          {info.label}
        </p>
        <h1 className={styles.title}>{doc.space.title}</h1>
        <p className={styles.meta}>
          {plural(total, 'entry', 'entries')} · created {timeAgo(doc.space.createdAt)}
        </p>
      </header>

      {recent.length > 0 && (
        <section aria-labelledby="recent-title" className={styles.section}>
          <h2 id="recent-title" className={styles.sectionLabel}>
            Recently edited
          </h2>
          <ul className={styles.recent}>
            {recent.map((e) => {
              const type = doc.entityTypes[e.typeId]
              return (
                <li key={e.id}>
                  <Link
                    to={`${base}/entry/${e.id}`}
                    className={styles.recentItem}
                    style={
                      { '--cat': `var(--color-cat-${type?.color ?? 'violet'})` } as CSSProperties
                    }
                  >
                    <EntityIcon name={type?.icon ?? 'StickyNote'} size={16} />
                    <span className={styles.recentTitle}>{e.title || 'Untitled'}</span>
                    <span className={styles.recentMeta}>{timeAgo(e.updatedAt)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="types-title" className={styles.section}>
        <h2 id="types-title" className={styles.sectionLabel}>
          Entry types
        </h2>
        <ul className={styles.types}>
          {types.map((type) => (
            <li key={type.id}>
              <Link
                to={`${base}/type/${type.id}`}
                className={styles.type}
                style={{ '--cat': `var(--color-cat-${type.color})` } as CSSProperties}
              >
                <span className={styles.typeIcon}>
                  <EntityIcon name={type.icon} size={18} />
                </span>
                <span className={styles.typeName}>{type.pluralName}</span>
                <span className={styles.typeCount}>{counts.get(type.id) ?? 0}</span>
                <span className={styles.typeFields}>
                  {type.fieldDefs
                    .slice(0, 4)
                    .map((f) => f.label)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
