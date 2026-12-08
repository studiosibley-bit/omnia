import { fieldByKey } from '../../../core/fields'
import { EntryBanner, EntryFrame, EntrySide } from '../frame'
import { CharacterArcs } from '../CharacterArcs'
import { Gallery } from '../Gallery'
import { ItemList } from '../ItemList'
import { Block, FieldList, isSection, ManuscriptCard, ScenesCard, type EntryProps } from '../parts'
import { InEvents, Roster } from './groupTools'

/**
 * People, characters and groups (docs/DESIGN-SYSTEM.md §4): a portrait in the
 * banner; the sheet leads with the type's own tool (a person's conversations,
 * a group's members), then Details; connections in the side column.
 */
export function ProfileLayout(props: EntryProps) {
  const { doc, entity, type } = props
  // Lists with their own tool (log, follow-ups) aren't shown as plain fields.
  const SPECIAL = new Set(['log', 'followUps', 'quotes'])
  const plain = entity.fields.filter((f) => !f.key || !SPECIAL.has(f.key))
  const facts = plain.filter((f) => !isSection(f))
  const sections = plain.filter(isSection)
  const isPerson = type?.presetKey === 'person'
  const isGroup = type?.presetKey === 'organization'
  const isCharacter = type?.presetKey === 'character'
  const role = fieldByKey(entity, 'role')?.value

  return (
    <>
      <EntryBanner
        props={props}
        picture="portrait"
        subtitle={typeof role === 'string' && role.trim() ? role : undefined}
        summaryPlaceholder={isCharacter ? 'A line they’d say, or what defines them…' : undefined}
        tagsLabel={isCharacter ? 'Traits' : 'Tags'}
      />
      <EntryFrame
        side={
          <EntrySide
            props={props}
            extras={
              <>
                {isCharacter && <InEvents doc={doc} entity={entity} />}
                <ScenesCard doc={doc} entity={entity} />
                <ManuscriptCard doc={doc} entity={entity} />
              </>
            }
          />
        }
      >
        {isPerson && (
          <>
            <Block title="Conversations">
              <ItemList
                entity={entity}
                fieldKey="log"
                label="Conversations"
                variant="log"
                placeholder="What did you talk about? Press Enter to save"
                empty="Jot down what you talked about — it’s kept with the date, newest first."
              />
            </Block>
            <Block title="Ask next time">
              <ItemList
                entity={entity}
                fieldKey="followUps"
                label="Ask next time"
                variant="check"
                placeholder="Something to ask or mention next time"
              />
            </Block>
          </>
        )}
        {isGroup && <Roster doc={doc} group={entity} />}
        {isCharacter && <CharacterArcs doc={doc} entity={entity} />}
        <Gallery
          entity={entity}
          spaceId={doc.space.id}
          story={(doc.space.kind ?? 'story') === 'story'}
        />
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
