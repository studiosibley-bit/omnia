import { useNavigate } from 'react-router'
import { fieldByKey } from '../../../core/fields'
import type { Connection } from '../../../core/graph'
import type { SpaceDoc } from '../../../core/doc'
import { initials } from '../display'
import {
  AboutCard,
  Card,
  catStyle,
  entryPath,
  EntryLink,
  Eyebrow,
  FieldList,
  isSection,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

/**
 * A magazine-style profile (characters, people, organizations, objects):
 * portrait and section nav on the left, identity and fact sheet in the middle,
 * a relationship map on the right.
 */
export function ProfileLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
  const facts = entity.fields.filter((f) => !isSection(f))
  const sections = entity.fields.filter(isSection)
  const role = fieldByKey(entity, 'role')?.value
  const sectionPrefix = `sec-${entity.id}`
  const isCharacter = type?.presetKey === 'character'

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className={styles.profile}>
      <aside className={styles.profileLeft}>
        <div className={styles.portrait} aria-hidden="true">
          <span>{initials(entity.title)}</span>
        </div>
        {sections.length > 0 && (
          <nav aria-label="Sections" className={styles.sectionNav}>
            <button type="button" onClick={() => scrollTo(`${sectionPrefix}-top`)}>
              Overview
            </button>
            {sections.map((f) => (
              <button key={f.id} type="button" onClick={() => scrollTo(`${sectionPrefix}-${f.id}`)}>
                {f.label}
              </button>
            ))}
          </nav>
        )}
      </aside>

      <div className={styles.profileMain} id={`${sectionPrefix}-top`}>
        <Eyebrow type={type} />
        <TitleEditor {...props} />
        {typeof role === 'string' && role.trim() && <p className={styles.role}>{role}</p>}
        <SummaryEditor
          {...props}
          className={styles.quote}
          placeholder={isCharacter ? 'A line they’d say, or what defines them…' : undefined}
        />
        <TagsEditor entity={entity} label={isCharacter ? 'Traits' : 'Tags'} />
        <FieldList doc={doc} entity={entity} fields={facts} variant="facts" />
        <FieldList
          doc={doc}
          entity={entity}
          fields={sections}
          variant="sections"
          sectionIdPrefix={sectionPrefix}
          showAdd
        />
      </div>

      <aside className={styles.profileRight}>
        <RelationshipMap doc={doc} connections={connections} center={entity.title} />
        <AboutCard doc={doc} entity={entity} type={type} />
      </aside>
    </div>
  )
}

const MAP_MAX = 6

/** Up to six connections drawn around the entry; the rest listed below. */
function RelationshipMap({
  doc,
  connections,
  center,
}: {
  doc: SpaceDoc
  connections: Connection[]
  center: string
}) {
  const navigate = useNavigate()
  const shown = connections.slice(0, MAP_MAX)
  const rest = connections.slice(MAP_MAX)

  if (connections.length === 0) {
    return (
      <Card title="Relationships">
        <p className={styles.muted}>
          No relationships yet. Link this entry from a field like “Leader” or “Owner”, and links
          from other entries appear here too.
        </p>
      </Card>
    )
  }

  const points = shown.map((_, i) => {
    const angle = (-90 + (360 / shown.length) * i) * (Math.PI / 180)
    return { x: 50 + 36 * Math.cos(angle), y: 50 + 36 * Math.sin(angle) }
  })

  return (
    <Card title="Relationships">
      <div className={styles.map}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {points.map((p, i) => (
            <line key={i} x1="50" y1="50" x2={p.x} y2={p.y} />
          ))}
        </svg>
        <div className={`${styles.node} ${styles.nodeCenter}`} style={{ left: '50%', top: '50%' }}>
          <span className={styles.avatar}>{initials(center)}</span>
        </div>
        {shown.map(({ link, other }, i) => {
          const t = doc.entityTypes[other.typeId]
          return (
            <button
              key={link.id}
              type="button"
              className={styles.node}
              style={{ left: `${points[i]!.x}%`, top: `${points[i]!.y}%`, ...catStyle(t?.color) }}
              onClick={() => navigate(entryPath(doc, other.id))}
            >
              <span className={styles.avatar}>{initials(other.title)}</span>
              <span className={styles.nodeName}>{other.title || 'Untitled'}</span>
              <span className={styles.nodeKind}>{link.kind}</span>
            </button>
          )
        })}
      </div>
      {rest.length > 0 && (
        <ul className={styles.moreList}>
          {rest.map(({ link, other }) => (
            <li key={link.id}>
              <span className={styles.muted}>{link.kind}</span>
              <EntryLink doc={doc} entity={other} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
