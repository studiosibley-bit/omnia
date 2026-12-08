import { Globe } from 'lucide-react'
import { StoryMapsList } from '../planner/StoryMaps'
import { useState } from 'react'
import { loadStoryHeadFolded, saveStoryHeadFolded } from '../../app/preferences'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import { trashStory } from '../../core/trash'
import { useActions, useWorkspace } from '../../state/react'
import { ConfirmDialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { Panel } from '../../ui/Panel'
import { toast } from '../../ui/toast'
import { EntryLink } from '../entries/parts'
import { MentionProvider } from '../mentions/MentionContext'
import { Planner } from '../planner/Planner'
import { StartPlanning } from '../planner/StartPlanning'
import { StoryHeader } from '../planner/StoryHeader'
import { currentPlan } from '../../core/plans'
import { NotFound } from './SpaceLayout'
import styles from './StoryPage.module.css'

/**
 * One story (book, film, series…) inside a shared world. Characters and places
 * in the shared world can appear in every story; entries made for one story
 * belong to it. The story planner (Stage 3) lives here.
 */
export function StoryPage() {
  const { projectId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const { perform, undo } = useActions()
  const navigate = useNavigate()
  // Slim header on every tab but Overview (audit R1).
  const [params] = useSearchParams()
  const view = params.get('view')
  const [confirm, setConfirm] = useState(false)
  // Folded to one line by choice, on the Overview too (D113).
  const [folded, setFolded] = useState(() => loadStoryHeadFolded(globalThis.localStorage))
  const story = doc.projects[projectId]

  if (!story || story.deletedAt !== undefined) {
    return (
      <NotFound
        title="This story couldn’t be found"
        body="It may have been removed."
        to={`/space/${doc.space.id}`}
        back={`Back to ${doc.space.title}`}
      />
    )
  }

  const live = liveEntities(doc)
  const own = live.filter((e) => e.containerId === story.id)
  const shared = live.filter((e) => e.containerId === doc.space.id).length
  const groups = entityTypesInOrder(doc)
    .map((t) => ({ type: t, entries: own.filter((e) => e.typeId === t.id) }))
    .filter((g) => g.entries.length > 0)

  const plan = currentPlan(doc, story.id)
  const working = !!plan && ((!!view && view !== 'overview') || !!params.get('el'))
  // The story's own entries and the shared world: in a grid of their own when
  // there's no plan yet, or laid into the overview's lower grid (D60).
  const storyPanels = (
    <>
      <Panel title={`In this story · ${own.length}`}>
        {groups.length === 0 ? (
          <p className={styles.muted}>
            Nothing belongs only to this story yet. On any entry, set “Belongs to” to{' '}
            {story.title || 'this story'}.
          </p>
        ) : (
          <div className={styles.groups}>
            {groups.map(({ type, entries }) => (
              <div key={type.id}>
                <h3 className={styles.groupTitle}>
                  <EntityIcon
                    name={type.icon}
                    size={14}
                    style={{ color: `var(--color-cat-${type.color})` }}
                  />
                  {type.pluralName}
                </h3>
                <ul className={styles.list}>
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
        <div className={styles.storyMaps}>
          <StoryMapsList doc={doc} storyId={story.id} label="Maps" />
        </div>
      </Panel>
      <Panel title="Shared world">
        <p className={styles.shared}>
          <Globe size={16} aria-hidden="true" />
          {plural(shared, 'entry', 'entries')} in {doc.space.title} can appear in this story and
          every other one — the same characters, places and lore, kept in one place.
        </p>
      </Panel>
    </>
  )
  const panels = <div className={styles.grid}>{storyPanels}</div>

  return (
    <MentionProvider doc={doc}>
      <div className={styles.page}>
        <StoryHeader
          doc={doc}
          story={story}
          plan={plan}
          onRemove={() => setConfirm(true)}
          compact={working || folded}
          folded={working ? undefined : folded}
          onFold={(f) => {
            setFolded(f)
            saveStoryHeadFolded(globalThis.localStorage, f)
          }}
        />

        {plan ? (
          <Planner doc={doc} story={story} plan={plan} overview={storyPanels} />
        ) : (
          <>
            <StartPlanning projectId={story.id} />
            {panels}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove this story?"
        description={`“${story.title || 'Untitled story'}” moves to the Trash with its writing and maps — restore it from there any time.${own.length ? ` Its ${plural(own.length, 'entry', 'entries')} move to the shared world meanwhile.` : ''}`}
        confirmLabel="Remove story"
        danger
        onConfirm={() => {
          perform('Remove story', (ctx, d) => trashStory(d!, story.id, ctx))
          navigate(`/space/${doc.space.id}`)
          toast(`Moved “${story.title || 'Untitled story'}” to the Trash`, {
            action: { label: 'Undo', run: () => undo() },
          })
        }}
      />
    </MentionProvider>
  )
}
