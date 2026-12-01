/**
 * One card on a map: plain words, or an entry from the space. Double-click
 * (or just start typing) to edit; "@" mentions (or creates) an entry, and an
 * @name on a card opens that entry with a single click.
 */
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { ArrowUpRight, Minus } from 'lucide-react'
import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { plainText, toShown } from '../../core/mentions'
import type { CatColor, ID, MapStyle } from '../../core/model/types'
import { AutoTextarea } from '../../ui/AutoTextarea'
import { StoredImage } from '../../ui/ImageSlot'
import { EntityIcon } from '../../ui/icons'
import { useMentions } from '../mentions/MentionContext'
import { MentionTextarea } from '../mentions/MentionTextarea'
import { useMapActions, type FinishHow } from './mapActions'
import styles from './MapCanvas.module.css'

export interface CardData extends Record<string, unknown> {
  label: string
  /** The card's stored text (with @-mention tokens) — what the editor starts from. */
  stored: string
  entity: {
    id: ID
    icon: string
    color: string
    typeName: string
    imageId: ID | null
    missing: boolean
  } | null
  /** On a story's plot board: the scene or part this card stands for (D54). */
  plan: { id: ID; label: string; missing: boolean } | null
  /** Accent for the card: its own colour, else its branch's. */
  tint: CatColor | null
  depth: number
  side: 'left' | 'right' | 'centre'
  style: MapStyle
  hidden: number
  hasChildren: boolean
  collapsed: boolean
  editing: boolean
  /** The key that started editing ("type to replace"). */
  seed: string | null
  dropTarget: boolean
}

export type CardNodeType = Node<CardData, 'card'>

const MENTION_ONLY = /^\s*@\[[^\]\n]*\]\([A-Za-z0-9_-]+\)\s*$/

/**
 * A card's words, with each @name a link: one click opens that entry (the
 * rest of the card still selects / drags / double-clicks to edit as before).
 */
function CardText({ stored }: { stored: string }) {
  const api = useMentions()
  const actions = useMapActions()
  const { text, spans } = toShown(stored, api.titleOf)
  const parts: React.ReactNode[] = []
  let at = 0
  for (const sp of spans) {
    if (sp.start > at) parts.push(text.slice(at, sp.start))
    const label = text.slice(sp.start, sp.end)
    parts.push(
      api.isLive(sp.id) ? (
        <button
          key={`${sp.id}-${sp.start}`}
          type="button"
          className={`${styles.mentionLink} nodrag`}
          title={`Open ${label.replace(/^@/, '')}`}
          aria-label={`Open ${label.replace(/^@/, '')}`}
          onClick={(e) => {
            e.stopPropagation()
            actions.openEntry(sp.id)
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {label}
        </button>
      ) : (
        <span
          key={`${sp.id}-${sp.start}`}
          className={styles.mentionGone}
          title="This entry was deleted"
        >
          {label}
        </span>
      ),
    )
    at = sp.end
  }
  if (at < text.length) parts.push(text.slice(at))
  return <>{parts}</>
}

export const CardNode = memo(function CardNode({ id, data, selected }: NodeProps<CardNodeType>) {
  const actions = useMapActions()
  const { entity, plan } = data
  const isCentre = data.style === 'branches' && data.depth === 0
  const style = data.tint
    ? ({ '--tint': `var(--color-cat-${data.tint})` } as CSSProperties)
    : undefined
  const outer = data.side === 'left' ? Position.Left : Position.Right

  return (
    <div
      className={styles.card}
      data-centre={isCentre || undefined}
      data-deep={data.style === 'branches' && data.depth >= 2 ? true : undefined}
      data-selected={selected || undefined}
      data-tinted={data.tint ? true : undefined}
      data-drop={data.dropTarget || undefined}
      data-missing={entity?.missing || plan?.missing || undefined}
      data-plan={plan ? true : undefined}
      style={style}
      onDoubleClick={(e) => {
        e.stopPropagation()
        if (!data.editing) actions.startEdit(id)
      }}
    >
      {/* The whole card accepts a line dropped on it. */}
      <Handle
        type="target"
        position={Position.Left}
        className={styles.dropArea}
        isConnectableStart={false}
      />
      {entity &&
        (entity.imageId ? (
          <StoredImage
            id={entity.imageId}
            alt=""
            className={styles.avatar}
            fallback={<EntityIcon name={entity.icon} size={15} className={styles.typeIcon} />}
          />
        ) : (
          <EntityIcon
            name={entity.icon}
            size={15}
            className={styles.typeIcon}
            style={{ color: `var(--color-cat-${entity.color})` }}
            aria-label={entity.typeName}
          />
        ))}
      {data.editing ? (
        <CardEditor id={id} data={data} />
      ) : (
        <span className={styles.label} data-empty={!data.label || undefined}>
          {plan && <span className={styles.planTag}>{plan.label}</span>}
          {entity || plan ? (
            data.label
          ) : data.label ? (
            <CardText stored={data.stored} />
          ) : isCentre ? (
            'Main idea'
          ) : (
            'Empty card'
          )}
        </span>
      )}
      {entity && !entity.missing && !data.editing && (
        <button
          type="button"
          className={`${styles.open} nodrag`}
          aria-label={`Open ${data.label}`}
          title={`Open ${entity.typeName.toLowerCase()}`}
          onClick={(e) => {
            e.stopPropagation()
            actions.openEntry(entity.id)
          }}
        >
          <ArrowUpRight size={14} />
        </button>
      )}
      {plan && !plan.missing && !data.editing && (
        <button
          type="button"
          className={`${styles.open} nodrag`}
          aria-label={`Open ${data.label}`}
          title={`Open this ${plan.label.toLowerCase().startsWith('scene') ? 'scene' : 'part'}`}
          onClick={(e) => {
            e.stopPropagation()
            actions.openPlanPart(plan.id)
          }}
        >
          <ArrowUpRight size={14} />
        </button>
      )}
      {data.style === 'branches' && data.hasChildren && (
        <button
          type="button"
          className={`${styles.fold} nodrag`}
          data-side={data.side === 'left' ? 'left' : 'right'}
          data-folded={data.collapsed || undefined}
          aria-label={data.collapsed ? `Show ${data.hidden} hidden` : 'Fold branch'}
          aria-expanded={!data.collapsed}
          onClick={(e) => {
            e.stopPropagation()
            actions.toggleCollapse(id)
          }}
        >
          {data.collapsed ? data.hidden : <Minus size={10} strokeWidth={3} />}
        </button>
      )}
      <Handle
        type="source"
        position={outer}
        className={styles.connect}
        title="Drag to connect"
        data-side={data.side === 'left' ? 'left' : 'right'}
      />
    </div>
  )
})

function CardEditor({ id, data }: { id: ID; data: CardData }) {
  const actions = useMapActions()
  // An entry's or a scene's card edits its name, as plain words.
  const isEntity = data.entity !== null || (data.plan !== null && !data.plan.missing)
  const [draft, setDraft] = useState(() => data.seed ?? (isEntity ? data.label : data.stored))
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)

  useEffect(() => {
    // A brand-new card is hidden for a frame or two while the canvas measures
    // it, and hidden boxes can't take focus — so keep trying briefly.
    let frame = 0
    let tries = 0
    const tryFocus = () => {
      const el = ref.current
      if (!el) return
      el.focus({ preventScroll: true })
      if (document.activeElement === el) {
        const end = el.value.length
        el.setSelectionRange(end, end)
      } else if (tries++ < 20) frame = requestAnimationFrame(tryFocus)
    }
    tryFocus()
    return () => cancelAnimationFrame(frame)
  }, [])

  function finish(value: string, how: FinishHow) {
    if (done.current) return
    done.current = true
    actions.finishEdit(id, value, how)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      finish(draft, 'enter')
    } else if (e.key === 'Tab') {
      e.preventDefault()
      finish(draft, 'tab')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      finish(draft, 'escape')
    }
    e.stopPropagation()
  }

  const common = {
    ref,
    className: `${styles.editor} nodrag nopan nowheel`,
    'aria-label':
      data.plan && !data.plan.missing ? 'Scene name' : isEntity ? 'Entry name' : 'Card text',
    placeholder: isEntity ? 'Name' : 'Type, or @ for an entry',
    onKeyDown,
    onBlur: () => finish(draft, 'blur'),
  }
  // The hidden copy of the text sizes the card, so it grows as you type.
  return (
    <div className={styles.sizer} data-value={`${plainText(draft)} `}>
      {isEntity ? (
        <AutoTextarea {...common} value={draft} onChange={setDraft} />
      ) : (
        <MentionTextarea
          {...common}
          value={draft}
          onChange={(v) => {
            setDraft(v)
            // Picking an entry from "@" turns the card into that entry straight away.
            if (MENTION_ONLY.test(v)) finish(v, 'mention')
          }}
        />
      )}
    </div>
  )
}
