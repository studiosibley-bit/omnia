/**
 * From planning to writing (D69): opens a scene's writing in the Writing
 * Studio — its document is made the first time — and says how much is written.
 */
import { PenLine } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { SpaceDoc } from '../../core/doc'
import { ensureSceneDocument, sceneDocuments } from '../../core/manuscript'
import type { ID, StoryPlan } from '../../core/model/types'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'

export function WriteSceneButton({
  doc,
  plan,
  sceneId,
  className,
}: {
  doc: SpaceDoc
  plan: StoryPlan
  sceneId: ID
  className?: string
}) {
  const { perform } = useActions()
  const navigate = useNavigate()
  const words = sceneDocuments(doc).get(sceneId)?.words ?? 0
  return (
    <Button
      variant="primary"
      size="sm"
      className={className}
      title="Write this scene in the Writing Studio"
      onClick={() => {
        const r = perform('Write scene', (ctx, d) =>
          ensureSceneDocument(d!, plan.projectId, sceneId, ctx),
        )
        if (r) navigate(`/space/${doc.space.id}/write/${r.document.id}`)
      }}
    >
      <PenLine size={13} aria-hidden="true" />
      {words ? `Write · ${words.toLocaleString()} words` : 'Write this scene'}
    </Button>
  )
}
