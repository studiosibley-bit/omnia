import { useId, type ReactNode } from 'react'
import styles from './Panel.module.css'

/**
 * The basic container of every screen: a softly raised surface with a header
 * row (title + optional action) and consistent padding. Use this instead of
 * ad-hoc boxes so spacing is identical everywhere.
 */
export function Panel({
  title,
  action,
  children,
  className,
  flush = false,
}: {
  title?: ReactNode
  /** e.g. a "View all →" link or a small button, right-aligned in the header */
  action?: ReactNode
  children: ReactNode
  className?: string
  /** No inner padding (for media and edge-to-edge lists). */
  flush?: boolean
}) {
  const id = useId()
  return (
    <section
      className={`${styles.panel} ${className ?? ''}`}
      aria-labelledby={title ? id : undefined}
    >
      {(title || action) && (
        <header className={styles.header}>
          {title && (
            <h2 id={id} className={styles.title}>
              {title}
            </h2>
          )}
          {action && <div className={styles.action}>{action}</div>}
        </header>
      )}
      <div className={flush ? styles.flush : styles.body}>{children}</div>
    </section>
  )
}
