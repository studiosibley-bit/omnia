/**
 * "Idea" in the top bar (D59): jot something down from any page without
 * leaving it. It's saved as a note (first line = title, the rest = bullets),
 * kept with the story you're in. ⌘/Ctrl+Enter saves.
 */
import { Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { captureIdea, captureType } from '../../core/capture'
import { useActions, useWorkspace } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { toast } from '../../ui/toast'
import { MentionProvider } from '../mentions/MentionContext'
import { MentionTextarea } from '../mentions/MentionTextarea'
import styles from './IdeaCapture.module.css'

export function IdeaCapture() {
  const doc = useWorkspace((s) => s.doc)
  const { perform } = useActions()
  const navigate = useNavigate()
  const onStory = useMatch('/space/:spaceId/story/:projectId')
  const inSpace = useMatch('/space/:spaceId/*')
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [withStory, setWithStory] = useState(true)
  // Only inside a space — elsewhere there'd be no telling where the idea goes.
  if (!doc || !inSpace || inSpace.params.spaceId !== doc.space.id) return null
  const type = captureType(doc)
  if (!type) return null
  const story = onStory ? doc.projects[onStory.params.projectId ?? ''] : undefined

  function save() {
    if (!text.trim()) return
    const r = perform('Jot an idea', (ctx, d) =>
      captureIdea(d!, text, { ...(story && withStory ? { containerId: story.id } : {}) }, ctx),
    )
    if (!r) return
    setOpen(false)
    setText('')
    toast(`Saved to ${type!.pluralName}`, {
      action: {
        label: 'Open',
        run: () => navigate(`/space/${doc!.space.id}/entry/${r.entityId}`),
      },
    })
  }

  return (
    <>
      <button
        type="button"
        className={styles.button}
        onClick={() => setOpen(true)}
        title="Jot down an idea"
      >
        <Lightbulb size={14} aria-hidden="true" /> Idea
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Jot down an idea"
        description={`It’s saved to ${type.pluralName}. The first line becomes its title.`}
        onSubmit={save}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!text.trim()}>
              Save idea
            </Button>
          </>
        }
      >
        <MentionProvider doc={doc}>
          <MentionTextarea
            className={styles.text}
            value={text}
            autoFocus
            aria-label="Your idea"
            placeholder="What if… — @mention anyone or anything"
            onChange={setText}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                save()
              }
            }}
          />
        </MentionProvider>
        {story && (
          <label className={styles.with}>
            <input
              type="checkbox"
              checked={withStory}
              onChange={(e) => setWithStory(e.target.checked)}
            />
            Keep it with {story.title || 'this story'}
          </label>
        )}
        <p className={styles.hint}>⌘/Ctrl + Enter saves.</p>
      </Dialog>
    </>
  )
}
