/**
 * "From your entries" (audit L11, D80): the pictures you've already given
 * characters, places and events, offered on the storyboard and mood board.
 * Click one to add it — it's the same picture, shared, not a copy.
 */
import { Plus } from 'lucide-react'
import type { PictureIdea } from '../../core/pictures'
import { StoredImage } from '../../ui/ImageSlot'
import styles from './PictureIdeas.module.css'

export function PictureIdeas({
  ideas,
  onAdd,
  label = 'From your entries',
}: {
  ideas: PictureIdea[]
  onAdd: (idea: PictureIdea) => void
  label?: string
}) {
  if (ideas.length === 0) return null
  return (
    <div className={styles.ideas}>
      {label && <span className={styles.label}>{label}</span>}
      <ul className={styles.list}>
        {ideas.map((idea) => {
          const name = idea.entity.title || 'Untitled'
          return (
            <li key={idea.imageId}>
              <button
                type="button"
                className={styles.idea}
                aria-label={`Add the picture of ${name}`}
                title={`Add — ${name}`}
                onClick={() => onAdd(idea)}
              >
                <StoredImage id={idea.imageId} alt="" fallback={null} />
                <span className={styles.plus} aria-hidden="true">
                  <Plus size={12} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
