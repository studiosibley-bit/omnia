import {
  AboutCard,
  ConnectionsCard,
  Eyebrow,
  FieldList,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

/** The plain form: every field in one list. The fallback for any type. */
export function StandardLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
  return (
    <div className={styles.twoCol}>
      <div className={`${styles.main} ${styles.sheet}`}>
        <Eyebrow type={type} />
        <TitleEditor {...props} />
        <SummaryEditor {...props} />
        <TagsEditor entity={entity} />
        <FieldList doc={doc} entity={entity} fields={entity.fields} showAdd />
      </div>
      <aside className={styles.aside}>
        <ConnectionsCard doc={doc} connections={connections} mentions={props.mentions} />
        <AboutCard doc={doc} entity={entity} type={type} />
      </aside>
    </div>
  )
}
