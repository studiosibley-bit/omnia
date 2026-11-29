import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { fieldByKey, isDone, projectProgress } from '../../../core/fields'
import type { SpaceDoc } from '../../../core/doc'
import type { Entity, FieldKey } from '../../../core/model/types'
import { createLinkedEntity, setFieldByKey } from '../../../core/ops'
import { useActions } from '../../../state/react'
import {
  AboutCard,
  ConnectionsCard,
  EntryLink,
  Eyebrow,
  FieldList,
  isSection,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

const META_KEYS: FieldKey[] = ['status', 'due', 'priority', 'project']
const DONE_DEF = { key: 'done', label: 'Done', kind: 'checkbox' } as const

/**
 * Tasks and projects. A task leads with a big tick; a project leads with its
 * status and a live task list with progress.
 */
export function ChecklistLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
  const hasDone = !!fieldByKey(entity, 'done') || type?.fieldDefs.some((d) => d.key === 'done')
  const done = isDone(entity)
  const taskType = Object.values(doc.entityTypes).find(
    (t) => t.presetKey === 'task' && t.deletedAt === undefined,
  )
  const showTasks = !hasDone && !!taskType

  // Tasks are listed in the Tasks panel, so leave them out of Connections.
  const taskIds = new Set(showTasks ? projectProgress(doc, entity.id).tasks.map((t) => t.id) : [])
  const others = connections.filter((c) => !taskIds.has(c.other.id))

  const meta = META_KEYS.map((k) => fieldByKey(entity, k)).filter((f) => f !== undefined)
  const metaIds = new Set(meta.map((f) => f.id))
  const rest = entity.fields.filter((f) => !metaIds.has(f.id) && f.key !== 'done')

  return (
    <div className={styles.twoCol}>
      <div className={`${styles.main} ${styles.sheet}`}>
        <Eyebrow type={type} />
        <div className={styles.taskTitle} data-done={done || undefined}>
          {hasDone && <DoneToggle entity={entity} big />}
          <TitleEditor {...props} />
        </div>
        <SummaryEditor {...props} />
        {meta.length > 0 && <FieldList doc={doc} entity={entity} fields={meta} variant="facts" />}
        {showTasks && taskType && <TaskPanel doc={doc} project={entity} taskTypeId={taskType.id} />}
        <TagsEditor entity={entity} />
        <FieldList doc={doc} entity={entity} fields={rest.filter((f) => !isSection(f))} />
        <FieldList
          doc={doc}
          entity={entity}
          fields={rest.filter(isSection)}
          variant="sections"
          showAdd
        />
      </div>
      <aside className={styles.aside}>
        <ConnectionsCard doc={doc} connections={others} mentions={props.mentions} />
        <AboutCard doc={doc} entity={entity} type={type} />
      </aside>
    </div>
  )
}

/** The round tick used on task pages and in checklists. */
export function DoneToggle({ entity, big = false }: { entity: Entity; big?: boolean }) {
  const { perform } = useActions()
  const done = isDone(entity)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`${done ? 'Mark not done' : 'Mark done'}: ${entity.title || 'Untitled'}`}
      className={`${styles.tick} ${big ? styles.tickBig : ''}`}
      onClick={() =>
        perform(done ? 'Mark not done' : 'Mark done', (ctx, d) =>
          setFieldByKey(d!, entity.id, DONE_DEF, !done, ctx),
        )
      }
    >
      {done && <Check size={big ? 18 : 13} strokeWidth={3} aria-hidden="true" />}
    </button>
  )
}

function TaskPanel({
  doc,
  project,
  taskTypeId,
}: {
  doc: SpaceDoc
  project: Entity
  taskTypeId: string
}) {
  const { perform } = useActions()
  const [draft, setDraft] = useState('')
  const { tasks, done, total, ratio } = projectProgress(doc, project.id)
  const ordered = [...tasks].sort((a, b) => Number(isDone(a)) - Number(isDone(b)))

  function addTask() {
    const title = draft.trim()
    if (!title) return
    perform('Add task', (ctx, d) =>
      createLinkedEntity(d!, { typeId: taskTypeId, title, key: 'project', toId: project.id }, ctx),
    )
    setDraft('')
  }

  return (
    <section className={styles.tasks} aria-labelledby={`tasks-${project.id}`}>
      <header className={styles.tasksHeader}>
        <h2 id={`tasks-${project.id}`}>Tasks</h2>
        {total > 0 && (
          <span className={styles.muted}>
            {done} of {total} done
          </span>
        )}
      </header>
      {total > 0 && (
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ratio * 100)}
        >
          <span style={{ width: `${ratio * 100}%` }} />
        </div>
      )}
      <ul className={styles.taskList}>
        {ordered.map((t) => (
          <li key={t.id} data-done={isDone(t) || undefined}>
            <DoneToggle entity={t} />
            <EntryLink doc={doc} entity={t} className={styles.taskLink} />
          </li>
        ))}
        <li className={styles.addTask}>
          <Plus size={15} aria-hidden="true" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                addTask()
              }
            }}
            placeholder="Add a task and press Enter"
            aria-label="New task"
          />
        </li>
      </ul>
    </section>
  )
}
