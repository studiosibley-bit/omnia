import { useNavigate } from 'react-router'
import { removeLink, updateEntity } from '../../../core/ops'
import {
  GROUP_LABELS,
  relationGroup,
  roleOfOther,
  type RelationGroup,
} from '../../../core/relations'
import { toast } from '../../../ui/toast'
import { X } from 'lucide-react'
import { useActions } from '../../../state/react'
import { ImageSlot, StoredImage, TintedCover } from '../../../ui/ImageSlot'
import { fieldByKey } from '../../../core/fields'
import type { Connection } from '../../../core/graph'
import type { SpaceDoc } from '../../../core/doc'
import type { Entity } from '../../../core/model/types'
import { AddRelationship } from '../AddRelationship'
import { ItemList } from '../ItemList'
import { InEvents, Roster } from './groupTools'
import { initials } from '../display'
import {
  AboutCard,
  Card,
  MentionList,
  catStyle,
  entryPath,
  EntryLink,
  Eyebrow,
  FieldList,
  isEmptyField,
  isSection,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  ScenesCard,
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
  const { perform } = useActions()
  // Lists with their own tool (log, follow-ups) aren't shown as plain fields.
  const SPECIAL = new Set(['log', 'followUps', 'quotes'])
  const plain = entity.fields.filter((f) => !f.key || !SPECIAL.has(f.key))
  const facts = plain.filter((f) => !isSection(f))
  const sections = plain.filter(isSection)
  const isPerson = type?.presetKey === 'person'
  const isGroup = type?.presetKey === 'organization'
  const role = fieldByKey(entity, 'role')?.value
  const sectionPrefix = `sec-${entity.id}`
  const isCharacter = type?.presetKey === 'character'

  const filledSections = sections.filter((f) => !isEmptyField(doc, entity, f))
  const scrollTo = (id: string) =>
    (
      document.getElementById(id) ?? document.querySelector(`[data-section-id="${id}"]`)
    )?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className={styles.profile}>
      <aside className={styles.profileLeft}>
        <ImageSlot
          className={styles.portrait}
          spaceId={doc.space.id}
          imageId={entity.imageIds[0]}
          label={`picture of ${entity.title || 'this entry'}`}
          maxSize={900}
          compact
          onChange={(id) =>
            perform(id ? 'Change picture' : 'Remove picture', (ctx, d) =>
              updateEntity(d!, entity.id, { imageIds: id ? [id] : [] }, ctx),
            )
          }
          placeholder={
            <TintedCover color={type?.color ?? 'violet'}>
              <span className={styles.portraitInitials}>{initials(entity.title)}</span>
            </TintedCover>
          }
        />
        {filledSections.length > 0 && (
          <nav aria-label="Sections" className={styles.sectionNav}>
            <button type="button" onClick={() => scrollTo(`${sectionPrefix}-top`)}>
              Overview
            </button>
            {filledSections.map((f) => (
              <button key={f.id} type="button" onClick={() => scrollTo(`${sectionPrefix}-${f.id}`)}>
                {f.label}
              </button>
            ))}
          </nav>
        )}
      </aside>

      <div className={`${styles.profileMain} ${styles.sheet}`} id={`${sectionPrefix}-top`}>
        <Eyebrow type={type} />
        <TitleEditor {...props} />
        {typeof role === 'string' && role.trim() && <p className={styles.role}>{role}</p>}
        <SummaryEditor
          {...props}
          className={styles.quote}
          placeholder={isCharacter ? 'A line they’d say, or what defines them…' : undefined}
        />
        <TagsEditor entity={entity} label={isCharacter ? 'Traits' : 'Tags'} />
        {isPerson && (
          <>
            <section className={styles.toolSection} aria-label="Conversations">
              <h2 className={styles.toolHeading}>Conversations</h2>
              <ItemList
                entity={entity}
                fieldKey="log"
                label="Conversations"
                variant="log"
                placeholder="What did you talk about? Press Enter to save"
                empty="Jot down what you talked about — it’s kept with the date, newest first."
              />
            </section>
            <section className={styles.toolSection} aria-label="Ask next time">
              <h2 className={styles.toolHeading}>Ask next time</h2>
              <ItemList
                entity={entity}
                fieldKey="followUps"
                label="Ask next time"
                variant="check"
                placeholder="Something to ask or mention next time"
              />
            </section>
          </>
        )}
        {isGroup && <Roster doc={doc} group={entity} />}
        <FieldList
          doc={doc}
          entity={entity}
          fields={[...facts, ...sections]}
          title="Details"
          sectionIdPrefix={sectionPrefix}
          showAdd
        />
      </div>

      <aside className={styles.profileRight}>
        {isPerson ? (
          <PeopleCard doc={doc} entity={entity} connections={connections} />
        ) : (
          <RelationshipMap
            doc={doc}
            entity={entity}
            connections={connections}
            center={entity.title}
            centerImage={entity.imageIds[0]}
          />
        )}
        {isCharacter && <InEvents doc={doc} entity={entity} />}
        <ScenesCard doc={doc} entity={entity} />
        {props.mentions.length > 0 && (
          <Card title="Mentioned in">
            <MentionList doc={doc} entries={props.mentions} heading={false} />
          </Card>
        )}
        <AboutCard doc={doc} entity={entity} type={type} />
      </aside>
    </div>
  )
}

const GROUP_ORDER: RelationGroup[] = ['family', 'friends', 'work', 'other']

/**
 * A person's people (D37): family, friends and work, each saying what they are
 * to this person — Ben is Ana's "parent", Ana is Ben's "child".
 */
function PeopleCard({
  doc,
  entity,
  connections,
}: {
  doc: SpaceDoc
  entity: Entity
  connections: Connection[]
}) {
  const { perform, undo } = useActions()
  const add = <AddRelationship doc={doc} entity={entity} />
  if (connections.length === 0) {
    return (
      <Card title="People in their life" action={add}>
        <p className={styles.muted}>
          Connect family, friends and people from work — use “Add”. They’ll show here, and this
          person shows on theirs.
        </p>
      </Card>
    )
  }
  const groups = GROUP_ORDER.map((g) => ({
    group: g,
    items: connections.filter((c) => relationGroup(c.link.kind) === g),
  })).filter((g) => g.items.length > 0)
  return (
    <Card title="People in their life" action={add}>
      {groups.map(({ group, items }) => (
        <div key={group} className={styles.peopleGroup}>
          {groups.length > 1 || group !== 'other' ? (
            <h3 className={styles.peopleHeading}>{GROUP_LABELS[group]}</h3>
          ) : null}
          <ul className={styles.peopleList}>
            {items.map(({ link, other, direction }) => (
              <li key={link.id} className={styles.personRow}>
                <span className={styles.personAvatar} aria-hidden="true">
                  <StoredImage
                    id={other.imageIds[0]}
                    alt=""
                    fallback={<>{initials(other.title)}</>}
                  />
                </span>
                <EntryLink doc={doc} entity={other} className={styles.personName} />
                <span className={styles.personRole}>
                  {roleOfOther(link.kind, direction, entity.title)}
                </span>
                {!link.fieldId && (
                  <button
                    type="button"
                    className={styles.personRemove}
                    aria-label={`Remove ${other.title} (${link.kind})`}
                    onClick={() => {
                      perform('Remove relationship', (_ctx, d) => removeLink(d!, link.id))
                      toast(`Removed ${other.title || 'them'}`, {
                        action: { label: 'Undo', run: () => undo() },
                      })
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Card>
  )
}

const MAP_MAX = 6

/** Up to six connections drawn around the entry; the rest listed below. */
function RelationshipMap({
  doc,
  entity,
  connections,
  center,
  centerImage,
}: {
  doc: SpaceDoc
  entity: Entity
  connections: Connection[]
  center: string
  centerImage?: string
}) {
  const add = <AddRelationship doc={doc} entity={entity} />
  const navigate = useNavigate()
  const shown = connections.slice(0, MAP_MAX)
  const rest = connections.slice(MAP_MAX)

  if (connections.length === 0) {
    return (
      <Card title="Relationships" action={add}>
        <p className={styles.muted}>
          No relationships yet. Use “Add” to connect someone — a sister, a rival, the guild they
          belong to.
        </p>
      </Card>
    )
  }

  const points = shown.map((_, i) => {
    const angle = (-90 + (360 / shown.length) * i) * (Math.PI / 180)
    return { x: 50 + 36 * Math.cos(angle), y: 50 + 36 * Math.sin(angle) }
  })

  return (
    <Card title="Relationships" action={add}>
      <div className={styles.map}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {points.map((p, i) => (
            <line key={i} x1="50" y1="50" x2={p.x} y2={p.y} />
          ))}
        </svg>
        <div className={`${styles.node} ${styles.nodeCenter}`} style={{ left: '50%', top: '50%' }}>
          <span className={styles.avatar}>
            <StoredImage
              id={centerImage}
              alt=""
              className={styles.avatarImage}
              fallback={<>{initials(center)}</>}
            />
          </span>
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
              <span className={styles.avatar}>
                <StoredImage
                  id={other.imageIds[0]}
                  alt=""
                  className={styles.avatarImage}
                  fallback={<>{initials(other.title)}</>}
                />
              </span>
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
