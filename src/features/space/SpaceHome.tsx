import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { useSearchQuery } from '../../app/AppShell'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import { SPACE_KIND_INFO } from '../../core/presets'
import { useActions, useWorkspace } from '../../state/react'
import { plural, timeAgo } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import styles from './SpaceHome.module.css'

/** Overview of an open space: its entry types and how many entries each has. */
export function SpaceHome() {
  const { spaceId } = useParams()
  const doc = useWorkspace((s) => s.doc)
  const { openSpace } = useActions()
  const [missing, setMissing] = useState(false)
  const query = useSearchQuery((s) => s.query.trim().toLowerCase())

  useEffect(() => {
    if (!spaceId || doc?.space.id === spaceId) return
    setMissing(false)
    void openSpace(spaceId).then((found) => setMissing(!found))
  }, [spaceId, doc?.space.id, openSpace])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    if (doc) for (const e of liveEntities(doc)) map.set(e.typeId, (map.get(e.typeId) ?? 0) + 1)
    return map
  }, [doc])

  if (missing) {
    return (
      <div className={styles.missing}>
        <h1>This space couldn’t be found</h1>
        <p>It may have been deleted permanently.</p>
        <Link to="/" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to all spaces
        </Link>
      </div>
    )
  }
  if (!doc || doc.space.id !== spaceId) return <div className={styles.loading} aria-busy="true" />

  const types = entityTypesInOrder(doc).filter(
    (t) => !query || t.pluralName.toLowerCase().includes(query),
  )
  const info = SPACE_KIND_INFO[doc.space.kind]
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

      <section aria-labelledby="types-title">
        <h2 id="types-title" className={styles.sectionLabel}>
          Entry types
        </h2>
        <ul className={styles.types}>
          {types.map((type) => (
            <li
              key={type.id}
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
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          Creating and editing entries arrives in the next step of Stage 1. Every type and field
          here is a starting point — you’ll be able to rename, add and remove them.
        </p>
      </section>
    </div>
  )
}
