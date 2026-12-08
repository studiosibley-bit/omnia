import { Plus } from 'lucide-react'
import { Fragment, useState } from 'react'
import { ancestors, fieldByKey, referrersByKey } from '../../../core/fields'
import { createLinkedEntity } from '../../../core/ops'
import { useActions } from '../../../state/react'
import { EntryBanner, EntryFrame, EntrySide } from '../frame'
import {
  Card,
  EntryLink,
  FieldList,
  isSection,
  ManuscriptCard,
  ScenesCard,
  type EntryProps,
} from '../parts'
import { PinMap } from '../PinMap'
import styles from './layouts.module.css'

/**
 * A place: where it sits ("The Tidelands › Saltmere"), what's inside it, and
 * who or what is connected to it — all worked out from links.
 */
export function PlaceLayout(props: EntryProps) {
  const { doc, entity, connections } = props
  const { perform } = useActions()
  const [draft, setDraft] = useState('')
  const chain = ancestors(doc, entity.id)
  const within = referrersByKey(doc, entity.id, 'partOf')
  const partOf = fieldByKey(entity, 'partOf')

  // "Part of" links are shown as the hierarchy, so leave them out of Connections.
  const withinIds = new Set(within.map((e) => e.id))
  const others = connections.filter(
    (c) => c.link.fieldId !== partOf?.id && !withinIds.has(c.other.id),
  )
  const facts = entity.fields.filter((f) => !isSection(f))
  const sections = entity.fields.filter(isSection)

  function addWithin() {
    const title = draft.trim()
    if (!title || !partOf) return
    perform(`Add place within ${entity.title}`, (ctx, d) =>
      createLinkedEntity(d!, { typeId: entity.typeId, title, key: 'partOf', toId: entity.id }, ctx),
    )
    setDraft('')
  }

  return (
    <>
      <EntryBanner
        props={props}
        picture="cover"
        summaryPlaceholder="What is this place like, in a line?"
        above={
          chain.length > 0 ? (
            <nav aria-label="Located in" className={styles.placeChain}>
              {chain.map((place, i) => (
                <Fragment key={place.id}>
                  {i > 0 && <span aria-hidden="true">›</span>}
                  <EntryLink doc={doc} entity={place} className={styles.chainLink} />
                </Fragment>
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
            connections={others}
            connectionsTitle="Who & what is here"
            extras={
              <>
                <Card title={`Within ${entity.title || 'this place'}`}>
                  {within.length > 0 ? (
                    <ul className={styles.withinList}>
                      {within.map((p) => (
                        <li key={p.id}>
                          <EntryLink doc={doc} entity={p} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.muted}>Nothing inside yet.</p>
                  )}
                  {partOf && (
                    <div className={styles.addWithin}>
                      <Plus size={14} aria-hidden="true" />
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault()
                            addWithin()
                          }
                        }}
                        placeholder="Add a place inside…"
                        aria-label={`New place within ${entity.title}`}
                      />
                    </div>
                  )}
                </Card>
                <ScenesCard doc={doc} entity={entity} />
                <ManuscriptCard doc={doc} entity={entity} />
              </>
            }
          />
        }
      >
        <PinMap doc={doc} entity={entity} />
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
