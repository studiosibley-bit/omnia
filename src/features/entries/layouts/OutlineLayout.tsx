import { FolderKanban } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { fieldByKey } from '../../../core/fields'
import type { ID } from '../../../core/model/types'
import { ancestorsOf, findNode, isOutline, setText } from '../../../core/outline'
import { ideaToProject, setFieldValue } from '../../../core/ops'
import { useActions } from '../../../state/react'
import { AutoTextarea } from '../../../ui/AutoTextarea'
import { Button } from '../../../ui/Button'
import { toast } from '../../../ui/toast'
import type { OutlineEditorHandle } from '../../outline/OutlineEditor'
import { OutlineField } from '../../outline/OutlineField'
import {
  ConnectionsCard,
  entryPath,
  Eyebrow,
  FieldList,
  isSection,
  TagsEditor,
  TitleEditor,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

const MOD = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl+'

/**
 * Notes, Ideas and Rules: the page *is* the outline. A title, then bullets you
 * type straight into — Workflowy-style, with zooming into any bullet.
 */
export function OutlineLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
  const { perform } = useActions()
  const navigate = useNavigate()
  const editor = useRef<OutlineEditorHandle>(null)
  const [zoomId, setZoomId] = useState<ID | null>(null)

  const body = fieldByKey(entity, 'body')
  const outline = body && isOutline(body.value) ? body.value : { nodes: [] }
  const zoomed = zoomId ? findNode(outline, zoomId) : undefined
  const zoom = zoomed ? zoomId : null // a deleted bullet un-zooms itself
  const trail = zoomed ? ancestorsOf(outline, zoomed.id) : []

  const others = entity.fields.filter((f) => f.id !== body?.id)
  const facts = others.filter((f) => !isSection(f))
  const sections = others.filter(isSection)

  const isIdea = type?.presetKey === 'idea'
  const projectType = Object.values(doc.entityTypes).find(
    (t) => t.presetKey === 'project' && t.deletedAt === undefined,
  )

  function turnIntoProject() {
    if (!projectType) return
    const r = perform('Turn into a project', (ctx, d) =>
      ideaToProject(d!, entity.id, projectType.id, ctx),
    )
    if (r) {
      navigate(entryPath(doc, r.entity.id))
      toast(`“${entity.title || 'Idea'}” is now a project — the idea stays linked to it.`)
    }
  }

  return (
    <div className={styles.outlinePage}>
      <div className={styles.outlineTop}>
        <Eyebrow type={type} />
        {isIdea && projectType && (
          <Button size="sm" variant="secondary" onClick={turnIntoProject}>
            <FolderKanban size={14} aria-hidden="true" /> Turn into a project
          </Button>
        )}
      </div>

      {zoomed ? (
        <>
          <nav className={styles.zoomTrail} aria-label="Zoomed into">
            <button type="button" onClick={() => setZoomId(null)}>
              {entity.title || 'Untitled'}
            </button>
            {trail.map((n) => (
              <Fragment key={n.id}>
                <span aria-hidden="true">›</span>
                <button type="button" onClick={() => setZoomId(n.id)}>
                  {n.text.trim() || 'Untitled bullet'}
                </button>
              </Fragment>
            ))}
          </nav>
          <AutoTextarea
            singleLine
            className={styles.zoomTitle}
            value={zoomed.text}
            aria-label="Bullet"
            placeholder="Untitled bullet"
            onEnter={() => editor.current?.focusStart()}
            onChange={(text) =>
              body &&
              perform(
                'Type',
                (ctx, d) =>
                  setFieldValue(d!, entity.id, body.id, setText(outline, zoomed.id, text), ctx),
                { coalesceKey: `outline-text:${zoomed.id}` },
              )
            }
          />
        </>
      ) : (
        <>
          <TitleEditor {...props} onEnter={() => editor.current?.focusStart()} />
          <TagsEditor entity={entity} />
        </>
      )}

      {!zoomed && facts.length > 0 && (
        <FieldList doc={doc} entity={entity} fields={facts} variant="facts" />
      )}

      <div className={styles.outlineBody}>
        <OutlineField
          ref={editor}
          entity={entity}
          field={body}
          label={zoomed ? `Bullets inside ${zoomed.text}` : `${entity.title || 'Untitled'} bullets`}
          zoomId={zoom}
          onZoom={setZoomId}
          numbered={type?.presetKey === 'rule'}
          placeholder={isIdea ? 'What’s the idea? Just start typing…' : 'Start typing…'}
          onExitTop={() => props.titleRef.current?.focus()}
        />
      </div>

      <p className={styles.outlineTips}>
        <kbd>Enter</kbd> new bullet · <kbd>Tab</kbd> indent · <kbd>⇧ Tab</kbd> outdent ·{' '}
        <kbd>{MOD}↑</kbd> collapse · <kbd>{MOD}Enter</kbd> done · click a dot to zoom in
      </p>

      {!zoomed && sections.length > 0 && (
        <FieldList doc={doc} entity={entity} fields={sections} variant="sections" />
      )}
      {!zoomed && (connections.length > 0 || props.mentions.length > 0) && (
        <div className={styles.outlineFooter}>
          <ConnectionsCard doc={doc} connections={connections} mentions={props.mentions} />
        </div>
      )}
    </div>
  )
}
