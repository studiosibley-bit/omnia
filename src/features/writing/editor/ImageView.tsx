/**
 * A picture in a document (D67). The picture itself is stored in the app; the
 * document keeps its id. Selected, it offers sizes and alignment.
 */
import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react'
import { useImageUrl } from '../../../ui/ImageSlot'
import styles from '../Writing.module.css'

const WIDTHS = [25, 50, 75, 100]

export function ImageView({ node, updateAttributes, selected, editor }: ReactNodeViewProps) {
  const url = useImageUrl((node.attrs.imageId as string | null) ?? null)
  const width = Number(node.attrs.width ?? 100)
  const align = String(node.attrs.align ?? 'center')
  const src = url ?? (node.attrs.src as string | null)
  return (
    <NodeViewWrapper
      className={styles.figure}
      data-align={align}
      data-selected={selected || undefined}
      style={{ width: `${width}%` }}
    >
      {src ? (
        <img src={src} alt={String(node.attrs.alt ?? '')} draggable={false} data-drag-handle />
      ) : (
        <div className={styles.figureMissing}>Picture loading…</div>
      )}
      {selected && editor.isEditable && (
        <div className={styles.figureTools} contentEditable={false}>
          {WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={width === w}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateAttributes({ width: w })}
            >
              {w}%
            </button>
          ))}
          <span className={styles.figureSep} />
          {(
            [
              ['left', AlignLeft],
              ['center', AlignCenter],
              ['right', AlignRight],
            ] as const
          ).map(([a, Icon]) => (
            <button
              key={a}
              type="button"
              aria-label={`Align ${a}`}
              aria-pressed={align === a}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateAttributes({ align: a })}
            >
              <Icon size={14} />
            </button>
          ))}
        </div>
      )}
    </NodeViewWrapper>
  )
}
