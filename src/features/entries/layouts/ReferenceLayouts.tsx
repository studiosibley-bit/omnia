import { ExternalLink, FileText } from 'lucide-react'
import { Link } from 'react-router'
import { useMemo } from 'react'
import { entityTypesInOrder } from '../../../core/doc'
import { topicHub } from '../../../core/topics'
import { ancestors, childrenOfEntry, fieldByKey } from '../../../core/fields'
import { AddSubentry, RemoveSubentry, useRemoveSubentry } from '../Subtopics'
import { plural } from '../../../ui/format'
import { EntityIcon } from '../../../ui/icons'
import { displayValue } from '../display'
import { safeUrl } from '../FieldEditor'
import { ItemList } from '../ItemList'
import { Block, Card, EntryLink, FieldList, isSection, type EntryProps } from '../parts'
import { EntryBanner, EntryFrame, EntrySide } from '../frame'
import styles from './layouts.module.css'

/**
 * A Source: who wrote it and where to find it, the quotes worth keeping
 * (with page numbers), and where you've used it.
 */
export function ReferenceLayout(props: EntryProps) {
  const { doc, entity } = props
  const author = fieldByKey(entity, 'author')
  const date = fieldByKey(entity, 'date')
  const link = fieldByKey(entity, 'link')
  const url = link && typeof link.value === 'string' ? safeUrl(link.value) : null
  const plain = entity.fields.filter((f) => f.key !== 'quotes')
  const facts = plain.filter((f) => !isSection(f))
  const sections = plain.filter(isSection)
  const citation = [author && displayValue(author), date && displayValue(date)]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <EntryBanner
        props={props}
        summaryPlaceholder="What is it about, in a line?"
        subtitle={
          citation || url ? (
            <span className={styles.citation}>
              {citation}
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer" className={styles.citeLink}>
                  <ExternalLink size={13} aria-hidden="true" /> Open
                </a>
              )}
            </span>
          ) : undefined
        }
      />
      <EntryFrame
        side={
          <EntrySide
            props={props}
            connectionsTitle="Used in"
            connectionsEmpty="Not used anywhere yet. Mention it with @ in a note, or use “Add”."
          />
        }
      >
        <Block title="Quotes & highlights">
          <ItemList
            entity={entity}
            fieldKey="quotes"
            label="Quotes"
            variant="quote"
            placeholder="Paste or type a quote, then press Enter"
            empty="Keep the lines worth remembering here, with the page they came from."
          />
        </Block>
        <FieldList
          doc={doc}
          entity={entity}
          fields={[...facts, ...sections]}
          title="Details"
          showAdd
        />
      </EntryFrame>
    </>
  )
}

/**
 * A Topic is a hub: everything about a subject in one place — whatever links
 * to it, mentions it, or is tagged with its name — plus its sub-topics.
 */
export function HubLayout(props: EntryProps) {
  const { doc, entity } = props
  const chain = ancestors(doc, entity.id)
  const subtopics = childrenOfEntry(doc, entity.id).filter((e) => e.typeId === entity.typeId)
  const removeSub = useRemoveSubentry(doc, entity)
  const partOf = fieldByKey(entity, 'partOf')
  const facts = entity.fields.filter((f) => !isSection(f) && f.id !== partOf?.id)
  const sections = entity.fields.filter(isSection)

  // Everything gathered here, and in its sub-topics, grouped by type (D97).
  const hub = useMemo(() => topicHub(doc, entity.id), [doc, entity.id])
  const groups = entityTypesInOrder(doc)
    .map((t) => ({
      type: t,
      entries: hub.entries
        .filter((h) => h.item.typeId === t.id)
        .sort((a, b) => Number(!!a.via) - Number(!!b.via) || b.item.updatedAt - a.item.updatedAt),
    }))
    .filter((g) => g.entries.length > 0)
  const total = hub.entries.length + hub.writing.length
  // Its parent and sub-topics have their own places; Connections lists the rest.
  const family = new Set([...chain, ...subtopics].map((e) => e.id))
  const connections = props.connections.filter((c) => !family.has(c.other.id))

  return (
    <>
      <EntryBanner
        props={props}
        summaryPlaceholder="What is this topic, in a line?"
        above={
          chain.length > 0 ? (
            <nav aria-label="Part of" className={styles.placeChain}>
              {chain.map((t) => (
                <EntryLink key={t.id} doc={doc} entity={t} className={styles.chainLink} />
              ))}
              <span aria-hidden="true">›</span>
            </nav>
          ) : undefined
        }
      />
      <EntryFrame
        side={
          <EntrySide
            props={props}
            connections={connections}
            extras={
              <Card title="Sub-topics" action={<AddSubentry doc={doc} entity={entity} />}>
                {subtopics.length === 0 ? (
                  <p className={styles.muted}>
                    None yet. Use “Add” to choose topics that sit inside this one.
                  </p>
                ) : (
                  <ul className={styles.subList}>
                    {subtopics.map((t) => (
                      <li key={t.id}>
                        <EntryLink doc={doc} entity={t} />
                        <RemoveSubentry title={t.title} onClick={() => removeSub(t)} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            }
          />
        }
      >
        <Block title="Everything on this topic" count={total}>
          {total === 0 ? (
            <p className={styles.muted}>
              Nothing gathered yet. Mention @{entity.title || 'this topic'} in a note, link a source
              to it, or tag an entry “{entity.title || 'topic name'}” — it will appear here.
            </p>
          ) : (
            <div className={styles.hubGroups}>
              {groups.map(({ type: t, entries }) => (
                <div key={t.id} className={styles.hubGroup}>
                  <h3 className={styles.hubGroupTitle}>
                    <EntityIcon
                      name={t.icon}
                      size={14}
                      style={{ color: `var(--color-cat-${t.color})` }}
                    />
                    {plural(entries.length, t.name.toLowerCase(), t.pluralName.toLowerCase())}
                  </h3>
                  <ul className={styles.withinList}>
                    {entries.map(({ item: e, via }) => (
                      <li key={e.id}>
                        <EntryLink doc={doc} entity={e} />
                        {via && <span className={styles.via}>in {via.title || 'a sub-topic'}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {hub.writing.length > 0 && (
                <div className={styles.hubGroup}>
                  <h3 className={styles.hubGroupTitle}>
                    <FileText size={14} aria-hidden="true" />
                    {plural(hub.writing.length, 'piece of writing', 'pieces of writing')}
                  </h3>
                  <ul className={styles.withinList}>
                    {hub.writing.map(({ item: d, via }) => (
                      <li key={d.id}>
                        <Link
                          to={`/space/${doc.space.id}/write/${d.id}`}
                          className={styles.writingLink}
                        >
                          {d.title || 'Untitled'}
                        </Link>
                        {via && <span className={styles.via}>in {via.title || 'a sub-topic'}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Block>
        <FieldList
          doc={doc}
          entity={entity}
          fields={[...(partOf ? [partOf] : []), ...facts, ...sections]}
          title="Details"
          showAdd
        />
      </EntryFrame>
    </>
  )
}
