/**
 * The one frame every entry page uses (docs/DESIGN-SYSTEM.md §4, D42):
 *
 *   Banner (what it is, its name, summary, tags — and its picture)
 *   Sheet (the type's own tool, then Details) | Side column of panels
 *
 * Layouts only decide what goes in each place.
 */
import type { ReactNode } from 'react'
import { updateEntity } from '../../core/ops'
import { useActions } from '../../state/react'
import { ImageSlot, TintedCover } from '../../ui/ImageSlot'
import { initials } from './display'
import {
  AboutCard,
  ConnectionsPanel,
  Eyebrow,
  MentionsPanel,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  type EntryProps,
} from './parts'
import styles from './frame.module.css'

export function EntryBanner({
  props,
  picture = null,
  above,
  actions,
  titleStart,
  subtitle,
  summary = true,
  summaryPlaceholder,
  tagsLabel,
  onTitleEnter,
  children,
}: {
  props: EntryProps
  /** portrait: a picture beside the name; cover: faded behind the whole banner. */
  picture?: 'portrait' | 'cover' | null
  /** e.g. where a place sits: The Tidelands › Saltmere › */
  above?: ReactNode
  /** Small controls beside the eyebrow (a kind picker, "Turn into a project"). */
  actions?: ReactNode
  /** Before the name, e.g. a task's tick. */
  titleStart?: ReactNode
  /** Under the name, e.g. a character's role. */
  subtitle?: ReactNode
  summary?: boolean
  summaryPlaceholder?: string
  tagsLabel?: string
  onTitleEnter?: () => void
  /** Replaces the name, summary and tags (e.g. while zoomed into a bullet). */
  children?: ReactNode
}) {
  const { doc, entity, type } = props
  const { perform } = useActions()
  const setPicture = (id: string | null) =>
    perform(id ? 'Change picture' : 'Remove picture', (ctx, d) =>
      // Only the portrait (the first picture) changes; the gallery keeps the rest.
      updateEntity(
        d!,
        entity.id,
        { imageIds: id ? [id, ...entity.imageIds.slice(1)] : entity.imageIds.slice(1) },
        ctx,
      ),
    )

  const text = (
    <div className={styles.bannerText}>
      {above}
      <div className={styles.bannerTop}>
        <Eyebrow type={type} />
        {actions && <div className={styles.bannerActions}>{actions}</div>}
      </div>
      {children ?? (
        <>
          <div className={styles.titleRow}>
            {titleStart}
            <TitleEditor {...props} onEnter={onTitleEnter} />
          </div>
          {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
          {summary && <SummaryEditor {...props} placeholder={summaryPlaceholder} />}
          <TagsEditor entity={entity} label={tagsLabel} />
        </>
      )}
    </div>
  )

  if (picture === 'cover') {
    return (
      <ImageSlot
        className={`${styles.banner} ${styles.cover}`}
        spaceId={doc.space.id}
        imageId={entity.imageIds[0]}
        label={`picture of ${entity.title || 'this entry'}`}
        maxSize={1800}
        onChange={setPicture}
        placeholder={null}
      >
        <header>{text}</header>
      </ImageSlot>
    )
  }

  return (
    <header className={styles.banner}>
      {picture === 'portrait' && (
        <ImageSlot
          className={styles.portrait}
          spaceId={doc.space.id}
          imageId={entity.imageIds[0]}
          label={`picture of ${entity.title || 'this entry'}`}
          maxSize={900}
          compact
          onChange={setPicture}
          placeholder={
            <TintedCover color={type?.color ?? 'violet'}>
              <span className={styles.portraitInitials}>{initials(entity.title)}</span>
            </TintedCover>
          }
        />
      )}
      {text}
    </header>
  )
}

/** The sheet and the side column under the banner. */
export function EntryFrame({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className={styles.frame}>
      <div className={styles.sheet}>{children}</div>
      <aside className={styles.side} aria-label="About this entry">
        {side}
      </aside>
    </div>
  )
}

/**
 * The side column in its fixed order: Connections → the type's extras →
 * Mentioned in → About.
 */
export function EntrySide({
  props,
  connections = props.connections,
  connectionsTitle,
  connectionsEmpty,
  extras,
}: {
  props: EntryProps
  connections?: EntryProps['connections']
  connectionsTitle?: string
  connectionsEmpty?: string
  extras?: ReactNode
}) {
  const { doc, entity, type, mentions } = props
  return (
    <>
      <ConnectionsPanel
        doc={doc}
        entity={entity}
        connections={connections}
        title={connectionsTitle}
        empty={connectionsEmpty}
      />
      {extras}
      <MentionsPanel doc={doc} mentions={mentions} />
      <AboutCard doc={doc} entity={entity} type={type} />
    </>
  )
}
