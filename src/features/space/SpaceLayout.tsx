import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet, useParams } from 'react-router'
import { useActions, useWorkspace } from '../../state/react'
import { MentionProvider } from '../mentions/MentionContext'
import styles from './SpaceHome.module.css'

/** Opens the space named in the URL, then renders the page inside it. */
export function SpaceLayout() {
  const { spaceId } = useParams()
  const loadedId = useWorkspace((s) => s.doc?.space.id)
  const doc = useWorkspace((s) => s.doc)
  const { openSpace } = useActions()
  const [missingId, setMissingId] = useState<string | null>(null)

  useEffect(() => {
    if (!spaceId || loadedId === spaceId) return
    let cancelled = false
    void openSpace(spaceId).then((found) => {
      if (!cancelled && !found) setMissingId(spaceId)
    })
    return () => {
      cancelled = true
    }
  }, [spaceId, loadedId, openSpace])

  if (missingId === spaceId) {
    return (
      <NotFound
        title="This space couldn’t be found"
        body="It may have been deleted permanently."
        to="/"
        back="Back to all spaces"
      />
    )
  }
  if (loadedId !== spaceId || !doc) return <div className={styles.loading} aria-busy="true" />
  // "@" works in every text box in the space — mention, or create, anything.
  return (
    <MentionProvider doc={doc}>
      <Outlet />
    </MentionProvider>
  )
}

export function NotFound({
  title,
  body,
  to,
  back,
}: {
  title: string
  body: string
  to: string
  back: string
}) {
  return (
    <div className={styles.missing}>
      <h1>{title}</h1>
      <p>{body}</p>
      <Link to={to} className={styles.back}>
        <ArrowLeft size={15} aria-hidden="true" /> {back}
      </Link>
    </div>
  )
}
