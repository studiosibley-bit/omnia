import { useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { connectionsOf, mentionedIn } from '../../core/graph'
import type { Entity } from '../../core/model/types'
import { useWorkspace } from '../../state/react'
import { MentionProvider } from '../mentions/MentionContext'
import { NotFound } from '../space/SpaceLayout'
import { resolveLayout } from './layoutInfo'
import { ChecklistLayout } from './layouts/ChecklistLayout'
import { LoreLayout } from './layouts/LoreLayout'
import { HubLayout, ReferenceLayout } from './layouts/ReferenceLayouts'
import { OutlineLayout } from './layouts/OutlineLayout'
import { PlaceLayout } from './layouts/PlaceLayout'
import { ProfileLayout } from './layouts/ProfileLayout'
import { StandardLayout } from './layouts/StandardLayout'
import { catStyle, EntryHeader, RevealProvider, type EntryProps } from './parts'
import styles from './layouts/layouts.module.css'

/** One entry's page, shown in its type's layout (docs/ENTRY-TYPES.md). */
export function EntryPage() {
  const { entryId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const entity = doc.entities[entryId]

  if (!entity || entity.deletedAt !== undefined) {
    return (
      <NotFound
        title={entity ? 'This entry is in the trash' : 'This entry couldn’t be found'}
        body={entity ? 'Restore it from the trash to see it again.' : 'It may have been deleted.'}
        to={`/space/${doc.space.id}`}
        back={`Back to ${doc.space.title}`}
      />
    )
  }
  // Keyed so local editing state resets when moving between entries.
  return <EntryView key={entity.id} doc={doc} entity={entity} />
}

const LAYOUTS = {
  standard: StandardLayout,
  profile: ProfileLayout,
  checklist: ChecklistLayout,
  place: PlaceLayout,
  outline: OutlineLayout,
  lore: LoreLayout,
  reference: ReferenceLayout,
  article: HubLayout,
} as const

function EntryView({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const type = doc.entityTypes[entity.typeId]
  const navigate = useNavigate()
  const location = useLocation()
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const summaryRef = useRef<HTMLTextAreaElement>(null)
  const connections = useMemo(() => connectionsOf(doc, entity.id), [doc, entity.id])
  const mentions = useMemo(() => mentionedIn(doc, entity.id), [doc, entity.id])

  // A brand-new entry opens with its title selected, ready to type over.
  useEffect(() => {
    if ((location.state as { isNew?: boolean } | null)?.isNew) {
      titleRef.current?.focus()
      titleRef.current?.select()
      navigate('.', { replace: true, state: null })
    }
  }, [location.state, navigate])

  const layout = resolveLayout(type?.layout) as keyof typeof LAYOUTS
  const Layout = LAYOUTS[layout] ?? StandardLayout
  const props: EntryProps = {
    doc,
    entity,
    type,
    titleRef,
    summaryRef,
    connections,
    mentions,
  }

  return (
    <article className={styles.page} style={catStyle(type?.color)} data-layout={layout}>
      <EntryHeader doc={doc} entity={entity} type={type} />
      <MentionProvider doc={doc}>
        <RevealProvider>
          <Layout {...props} />
        </RevealProvider>
      </MentionProvider>
    </article>
  )
}
