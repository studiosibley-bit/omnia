import { EntryBanner, EntryFrame, EntrySide } from '../frame'
import { FieldList, type EntryProps } from '../parts'

/** The plain form: every field in one list. The fallback for any type. */
export function StandardLayout(props: EntryProps) {
  const { doc, entity } = props
  return (
    <>
      <EntryBanner props={props} />
      <EntryFrame side={<EntrySide props={props} />}>
        <FieldList doc={doc} entity={entity} fields={entity.fields} title="Details" showAdd />
      </EntryFrame>
    </>
  )
}
