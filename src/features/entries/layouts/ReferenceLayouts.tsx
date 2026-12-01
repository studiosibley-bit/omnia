import { ExternalLink } from 'lucide-react'
import { useMemo } from 'react'
import { entityTypesInOrder, isLive } from '../../../core/doc'
import { ancestors, childrenOfEntry, fieldByKey } from '../../../core/fields'
import { AddSubentry, RemoveSubentry, useRemoveSubentry } from '../Subtopics'
import { connectionsOf, mentionedIn } from '../../../core/graph'
import type { Entity } from '../../../core/model/types'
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

  // Everything gathered here, grouped by type.
  const groups = useMemo(() => {
    const found = new Map<string, Entity>()
    const sub = new Set(subtopics.map((e) => e.id))
    for (const c of connectionsOf(doc, entity.id))
      if (!sub.has(c.other.id)) found.set(c.other.id, c.other)
    for (const e of mentionedIn(doc, entity.id)) found.set(e.id, e)
    const tag = entity.title.trim().toLowerCase()
    if (tag) {
      for (const e of Object.values(doc.entities)) {
        if (isLive(e) && e.id !== entity.id && e.tags.some((t) => t.toLowerCase() === tag)) {
          found.set(e.id, e)
        }
      }
    }
    return entityTypesInOrder(doc)
      .map((t) => ({
        type: t,
        entries: [...found.values()]
          .filter((e) => e.typeId === t.id)
          .sort((a, b) => b.updatedAt - a.updatedAt),
      }))
      .filter((g) => g.entries.length > 0)
  }, [doc, entity.id, entity.title, subtopics])
  const total = groups.reduce((n, g) => n + g.entries.length, 0)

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
                    {entries.map((e) => (
                      <li key={e.id}>
                        <EntryLink doc={doc} entity={e} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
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
