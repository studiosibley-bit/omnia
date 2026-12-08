/**
 * What a page shows while its code is still loading (the map canvas, the
 * relationship map, the editor), instead of a blank screen (D117). It waits a
 * moment before appearing, so a quick load doesn't flash it.
 */
import { useEffect, useState } from 'react'
import styles from './PageLoading.module.css'

export function PageLoading({ label }: { label: string }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 150)
    return () => clearTimeout(t)
  }, [])
  return (
    <div
      className={styles.loading}
      role="status"
      aria-live="polite"
      data-shown={shown || undefined}
    >
      <div className={styles.canvas} aria-hidden="true" />
      <p className={styles.label}>{label}</p>
    </div>
  )
}
