import { Plus } from 'lucide-react'
import { Fragment, useState } from 'react'
import { ancestors, fieldByKey, referrersByKey } from '../../../core/fields'
import { createLinkedEntity, updateEntity } from '../../../core/ops'
import { ImageSlot } from '../../../ui/ImageSlot'
import { useActions } from '../../../state/react'
import {
  AboutCard,
  Card,
  ConnectionsCard,
  EntryLink,
  Eyebrow,
  FieldList,
  isSection,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  ScenesCard,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

/**
 * A place: where it sits ("The Tidelands › Saltmere"), what's inside it, and
 * who or what is connected to it — all worked out from links.
 */
export function PlaceLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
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
      {/* The title banner; a picture, if added, sits faded behind it. */}
      <ImageSlot
        className={styles.placeHero}
        spaceId={doc.space.id}
        imageId={entity.imageIds[0]}
        label={`picture of ${entity.title || 'this place'}`}
        maxSize={1800}
        onChange={(id) =>
          perform(id ? 'Change picture' : 'Remove picture', (ctx, d) =>
            updateEntity(d!, entity.id, { imageIds: id ? [id] : [] }, ctx),
          )
        }
        placeholder={null}
      >
        <header>
          {chain.length > 0 && (
            <nav aria-label="Located in" className={styles.placeChain}>
              {chain.map((place, i) => (
                <Fragment key={place.id}>
                  {i > 0 && <span aria-hidden="true">›</span>}
                  <EntryLink doc={doc} entity={place} className={styles.chainLink} />
                </Fragment>
              ))}
              <span aria-hidden="true">›</span>
            </nav>
          )}
          <Eyebrow type={type} />
          <TitleEditor {...props} />
          <SummaryEditor {...props} placeholder="What is this place like, in a line?" />
        </header>
      </ImageSlot>

      <div className={styles.twoCol}>
        <div className={`${styles.main} ${styles.sheet}`}>
          <TagsEditor entity={entity} />
          <FieldList
            doc={doc}
            entity={entity}
            fields={[...facts, ...sections]}
            title="Details"
            showAdd
          />
        </div>
        <aside className={styles.aside}>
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
          <ConnectionsCard
            doc={doc}
            connections={others}
            mentions={props.mentions}
            title="Who & what is here"
          />
          <AboutCard doc={doc} entity={entity} type={type} />
        </aside>
      </div>
    </>
  )
}
