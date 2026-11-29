import { Ellipsis, Globe, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import type { ProjectKind } from '../../core/model/types'
import { trashProject, updateProject } from '../../core/ops'
import { useActions, useWorkspace } from '../../state/react'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { Button } from '../../ui/Button'
import { ConfirmDialog } from '../../ui/Dialog'
import { plural } from '../../ui/format'
import { EntityIcon } from '../../ui/icons'
import { Menu } from '../../ui/Menu'
import { Panel } from '../../ui/Panel'
import { toast } from '../../ui/toast'
import { EntryLink } from '../entries/parts'
import { MentionProvider } from '../mentions/MentionContext'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { Planner } from '../planner/Planner'
import { StartPlanning } from '../planner/StartPlanning'
import { currentPlan } from '../../core/plans'
import { NotFound } from './SpaceLayout'
import styles from './StoryPage.module.css'

export const STORY_KINDS: Array<[ProjectKind, string]> = [
  ['novel', 'Novel'],
  ['short-story', 'Short story'],
  ['series', 'Series'],
  ['screenplay', 'Screenplay'],
  ['film', 'Film'],
  ['comic', 'Comic'],
  ['game', 'Game'],
  ['other', 'Other'],
]

/**
 * One story (book, film, series…) inside a shared world. Characters and places
 * in the shared world can appear in every story; entries made for one story
 * belong to it. The story planner (Stage 3) lives here.
 */
export function StoryPage() {
  const { projectId = '' } = useParams()
  const doc = useWorkspace((s) => s.doc)!
  const { perform } = useActions()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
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
  const panels = (
    <div className={styles.grid}>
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
      </Panel>
      <Panel title="Shared world">
        <p className={styles.shared}>
          <Globe size={16} aria-hidden="true" />
          {plural(shared, 'entry', 'entries')} in {doc.space.title} can appear in this story and
          every other one — the same characters, places and lore, kept in one place.
        </p>
      </Panel>
    </div>
  )

  const edit = (changes: Parameters<typeof updateProject>[2], key: string) =>
    perform('Edit story', (ctx, d) => updateProject(d!, story.id, changes, ctx), {
      coalesceKey: `${key}:${story.id}`,
    })

  return (
    <MentionProvider doc={doc}>
      <div className={styles.page}>
        <div className={styles.sheet}>
          <div className={styles.top}>
            <p className={styles.eyebrow}>Story</p>
            <select
              className={styles.kind}
              value={story.kind}
              aria-label="Kind of story"
              onChange={(e) =>
                perform('Edit story', (ctx, d) =>
                  updateProject(d!, story.id, { kind: e.target.value as ProjectKind }, ctx),
                )
              }
            >
              {STORY_KINDS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <Menu
              trigger={
                <Button variant="ghost" size="sm" iconOnly aria-label="Story options">
                  <Ellipsis size={16} />
                </Button>
              }
              items={[
                {
                  label: 'Remove story…',
                  icon: Trash2,
                  danger: true,
                  opensDialog: true,
                  onSelect: () => setConfirm(true),
                },
              ]}
            />
          </div>
          <AutoTextarea
            singleLine
            className={styles.title}
            value={story.title}
            aria-label="Story title"
            placeholder="Untitled story"
            onChange={(title) => edit({ title }, 'title')}
          />
          <MentionTextarea
            className={styles.description}
            value={story.description}
            aria-label="What it’s about"
            placeholder="What’s it about? A sentence or two — @mention who it follows."
            onChange={(description) => edit({ description }, 'description')}
          />
        </div>

        {plan ? (
          <Planner doc={doc} story={story} plan={plan} overview={panels} />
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
        description={`“${story.title || 'Untitled story'}” will be removed. Its ${plural(own.length, 'entry', 'entries')} move to the shared world — nothing is deleted.`}
        confirmLabel="Remove story"
        danger
        onConfirm={() => {
          perform('Remove story', (ctx, d) => trashProject(d!, story.id, ctx))
          navigate(`/space/${doc.space.id}`)
          toast(`Removed “${story.title || 'Untitled story'}”`)
        }}
      />
    </MentionProvider>
  )
}
