/**
 * The Workflowy-style outliner. You type straight onto bullets — no menus.
 *
 *   Enter              new bullet (splits at the caret)
 *   Shift+Enter        line break inside a bullet
 *   Tab / Shift+Tab    indent / outdent
 *   Backspace          on an empty bullet: delete it; at the start: join with the one above
 *   ↑ / ↓              move between bullets
 *   ⌘↑ / ⌘↓            collapse / expand
 *   ⌥⇧↑ / ⌥⇧↓          move the bullet up / down
 *   ⌘Enter             mark done (strike-through)
 *   ⌘] / ⌘[            zoom into a bullet / back out (or click its dot)
 *   ⌘Z / ⌘⇧Z           undo / redo
 *   Paste many lines   each line becomes a bullet (indentation kept)
 */
import { ChevronDown, ChevronRight, GripVertical } from 'lucide-react'
import {
  forwardRef,
  memo,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import type { ID, Outline, OutlineNode } from '../../core/model/types'
import * as o from '../../core/outline'
import { shownOffset, storedOffset } from '../../core/mentions'
import { useMentions } from '../mentions/MentionContext'
import { MentionTextarea } from '../mentions/MentionTextarea'
import styles from './OutlineEditor.module.css'

export interface OutlineEditorProps {
  value: Outline
  /** Called with the new outline; `coalesceKey` merges rapid typing into one undo step. */
  onChange: (next: Outline, label: string, coalesceKey?: string) => void
  newId: () => ID
  label: string
  /** Show only this bullet's children (zoomed in). */
  zoomId?: ID | null
  /** Enables zooming (clicking a bullet's dot, ⌘] / ⌘[). */
  onZoom?: (id: ID | null) => void
  onUndo?: () => void
  onRedo?: () => void
  /** "1.", "1.1", … instead of dots (for rules). */
  numbered?: boolean
  placeholder?: string
  /** Arrow-up from the first bullet (e.g. to return to the title). */
  onExitTop?: () => void
  /** Per-line extras (the story planner): a marker instead of the dot, things after the text. */
  decorate?: (node: OutlineNode, depth: number) => RowDecoration | null
  /** A line got the caret. */
  onFocusRow?: (id: ID) => void
}

export interface RowDecoration {
  /** Set as data-kind on the line, for styling. */
  kind?: string
  marker?: ReactNode
  after?: ReactNode
  placeholder?: string
  label?: string
}

export interface OutlineEditorHandle {
  focusStart: () => void
}

interface Focus {
  id: ID
  at: number | 'end'
}

const GHOST = '__ghost__'

export const OutlineEditor = forwardRef<OutlineEditorHandle, OutlineEditorProps>(
  function OutlineEditor(props, ref) {
    const { value, zoomId = null, numbered = false, placeholder = 'Start typing…' } = props
    const rows = useMemo(() => o.visibleRows(value, zoomId), [value, zoomId])

    // Handlers read the latest props through a ref, so rows can stay memoised.
    const { titleOf } = useMentions()
    const latest = useRef({ props, rows, titleOf })
    latest.current = { props, rows, titleOf }

    /**
     * Edits work in *stored* text positions (mentions are long tokens there);
     * text boxes show the short "@Name" form. Convert a stored caret position
     * into where it lands in the text box.
     */
    const caretFor = useCallback((f: Focus, el: HTMLTextAreaElement) => {
      if (f.at === 'end') return el.value.length
      const { props: p, titleOf: t } = latest.current
      const text = o.findNode(p.value, f.id)?.text ?? ''
      return Math.min(shownOffset(text, f.at, t), el.value.length)
    }, [])

    const inputs = useRef(new Map<ID, HTMLTextAreaElement>())
    const ghostKey = useRef<ID>(props.newId())
    const pendingFocus = useRef<Focus | null>(null)

    const register = useCallback((id: ID, el: HTMLTextAreaElement | null) => {
      if (el) inputs.current.set(id, el)
      else inputs.current.delete(id)
    }, [])

    // Put the caret where the last edit wants it, after React has rendered.
    useLayoutEffect(() => {
      const f = pendingFocus.current
      if (!f) return
      const el = inputs.current.get(f.id)
      if (!el) return
      pendingFocus.current = null
      el.focus()
      const at = caretFor(f, el)
      el.setSelectionRange(at, at)
    })

    useImperativeHandle(ref, () => ({
      focusStart() {
        const first = latest.current.rows[0]?.node.id ?? GHOST
        const el = inputs.current.get(first)
        el?.focus()
        el?.setSelectionRange(0, 0)
      },
    }))

    const change = useCallback(
      (next: Outline, label: string, focus?: Focus, coalesceKey?: string) => {
        if (focus) pendingFocus.current = focus
        latest.current.props.onChange(next, label, coalesceKey)
      },
      [],
    )

    const onText = useCallback(
      (id: ID, text: string) => {
        const { props: p } = latest.current
        if (id === GHOST) {
          // Reuse the id the placeholder row was keyed with, so React keeps the
          // same text box (and any half-typed @mention) as it becomes a real bullet.
          const fresh = o.node(ghostKey.current, text)
          ghostKey.current = p.newId()
          const next = p.zoomId ? o.insertFirstChild(p.value, p.zoomId, fresh) : { nodes: [fresh] }
          change(next, 'Type', { id: fresh.id, at: 'end' }, `outline-text:${fresh.id}`)
          return
        }
        change(o.setText(p.value, id, text), 'Type', undefined, `outline-text:${id}`)
      },
      [change],
    )

    const onToggle = useCallback(
      (id: ID) => {
        const { props: p } = latest.current
        const n = o.findNode(p.value, id)
        change(o.toggleCollapsed(p.value, id), n?.collapsed ? 'Expand' : 'Collapse')
      },
      [change],
    )

    const onKey = useCallback(
      (e: KeyboardEvent<HTMLTextAreaElement>, id: ID) => {
        if (e.nativeEvent.isComposing) return
        const { props: p, rows: rs } = latest.current
        const el = e.currentTarget
        const mod = e.metaKey || e.ctrlKey
        const index = rs.findIndex((r) => r.node.id === id)
        const row = rs[index]
        const storedText = row?.node.text ?? ''
        const start = storedOffset(storedText, el.selectionStart, latest.current.titleOf)
        const end = storedOffset(storedText, el.selectionEnd, latest.current.titleOf)
        const focusSame: Focus = { id, at: start }

        // Undo / redo work on the whole outline, not just this text box.
        if (mod && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          pendingFocus.current = focusSame
          if (e.shiftKey) p.onRedo?.()
          else p.onUndo?.()
          return
        }
        if (mod && e.key.toLowerCase() === 'y') {
          e.preventDefault()
          pendingFocus.current = focusSame
          p.onRedo?.()
          return
        }

        if (id === GHOST) {
          if (e.key === 'ArrowUp' && p.onExitTop) {
            e.preventDefault()
            p.onExitTop()
          }
          return
        }
        if (!row) return

        switch (e.key) {
          case 'Enter': {
            if (e.shiftKey) return // a line break inside the bullet
            e.preventDefault()
            if (mod) {
              change(
                o.toggleDone(p.value, id),
                row.node.done ? 'Mark not done' : 'Mark done',
                focusSame,
              )
              return
            }
            // Typing over a selection then pressing Enter: drop the selected text first.
            const base =
              end > start
                ? o.setText(p.value, id, row.node.text.slice(0, start) + row.node.text.slice(end))
                : p.value
            const r = o.split(base, id, start, p.newId())
            change(r.outline, 'New bullet', { id: r.focusId, at: r.focusAt })
            return
          }

          case 'Tab': {
            e.preventDefault()
            const next = e.shiftKey
              ? o.outdent(p.value, id, p.zoomId ?? null)
              : o.indent(p.value, id)
            if (next !== p.value) change(next, e.shiftKey ? 'Outdent' : 'Indent', focusSame)
            return
          }

          case 'Backspace': {
            if (start !== 0 || end !== 0) return
            const prev = rs[index - 1]
            if (row.node.text === '' && row.node.children.length === 0) {
              e.preventDefault()
              const target = prev ?? rs[index + 1]
              change(
                o.remove(p.value, id),
                'Delete bullet',
                target ? { id: target.node.id, at: prev ? 'end' : 0 } : undefined,
              )
              if (!target) pendingFocus.current = { id: GHOST, at: 0 }
              return
            }
            if (prev) {
              const r = o.mergeUp(p.value, id, prev.node.id)
              if (r) {
                e.preventDefault()
                change(r.outline, 'Join bullets', { id: r.focusId, at: r.focusAt })
              }
            }
            return
          }

          case 'Delete': {
            if (el.selectionStart !== el.value.length || el.selectionEnd !== el.selectionStart)
              return
            const next = rs[index + 1]
            if (!next || next.depth !== row.depth) return
            const r = o.mergeUp(p.value, next.node.id, id)
            if (r) {
              e.preventDefault()
              change(r.outline, 'Join bullets', { id, at: start })
            }
            return
          }

          case 'ArrowUp':
          case 'ArrowDown': {
            const up = e.key === 'ArrowUp'
            if (e.altKey && e.shiftKey) {
              e.preventDefault()
              change(o.moveWithinSiblings(p.value, id, up ? -1 : 1), 'Move bullet', focusSame)
              return
            }
            if (mod) {
              e.preventDefault()
              if (row.node.children.length) {
                change(o.toggleCollapsed(p.value, id, up), up ? 'Collapse' : 'Expand', focusSame)
              }
              return
            }
            if (e.shiftKey || e.altKey) return
            if (!(up ? onFirstLine(el) : onLastLine(el))) return
            const target = rs[index + (up ? -1 : 1)]
            if (target) {
              e.preventDefault()
              pendingFocus.current = { id: target.node.id, at: up ? 'end' : 0 }
              focusNow(inputs.current, pendingFocus, caretFor)
            } else if (up && p.onExitTop) {
              e.preventDefault()
              p.onExitTop()
            }
            return
          }

          case ']':
          case '[': {
            if (!mod || !p.onZoom) return
            e.preventDefault()
            if (e.key === ']') p.onZoom(id)
            else {
              const parents = p.zoomId ? o.ancestorsOf(p.value, p.zoomId) : []
              p.onZoom(parents[parents.length - 1]?.id ?? null)
            }
            return
          }
        }
      },
      [change, caretFor],
    )

    const onPaste = useCallback(
      (e: ClipboardEvent<HTMLTextAreaElement>, id: ID) => {
        const text = e.clipboardData.getData('text/plain')
        if (!text.includes('\n')) return // single line: normal paste
        e.preventDefault()
        const { props: p } = latest.current
        const parsed = o.fromText(text, p.newId)
        if (parsed.length === 0) return
        let next: Outline
        if (id === GHOST) {
          next = p.zoomId
            ? parsed.reduceRight((acc, n) => o.insertFirstChild(acc, p.zoomId!, n), p.value)
            : { nodes: [...p.value.nodes, ...parsed] }
        } else {
          next = o.insertManyAfter(p.value, id, parsed)
          const current = o.findNode(p.value, id)
          if (current && !current.text && !current.children.length) next = o.remove(next, id)
        }
        change(next, 'Paste bullets', { id: parsed[parsed.length - 1]!.id, at: 'end' })
      },
      [change],
    )

    const numbers = useMemo(() => (numbered ? numberRows(rows) : null), [rows, numbered])

    // Drag a bullet by its grip: drop it before, after, or inside another.
    const [dragId, setDragId] = useState<ID | null>(null)
    const [drop, setDrop] = useState<{ id: ID; where: DropWhere } | null>(null)
    const dragRef = useRef<ID | null>(null)
    const onGrab = useCallback((id: ID | null) => {
      dragRef.current = id
      setDragId(id)
      if (!id) setDrop(null)
    }, [])
    const onDragOverRow = useCallback((e: DragEvent<HTMLLIElement>, id: ID) => {
      const from = dragRef.current
      if (!from || from === id) return
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      const y = (e.clientY - r.top) / r.height
      const where: DropWhere = y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'inside'
      setDrop((d) => (d && d.id === id && d.where === where ? d : { id, where }))
    }, [])
    const onDropRow = useCallback(
      (e: DragEvent<HTMLLIElement>) => {
        e.preventDefault()
        const from = dragRef.current
        const to = drop
        onGrab(null)
        if (!from || !to) return
        const next = o.moveTo(latest.current.props.value, from, to.id, to.where)
        if (next !== latest.current.props.value) change(next, 'Move', { id: from, at: 'end' })
      },
      [drop, onGrab, change],
    )

    return (
      <div className={styles.outline} data-numbered={numbered || undefined}>
        <ul className={styles.list} aria-label={props.label}>
          {rows.length === 0 ? (
            <Row
              key={ghostKey.current}
              id={GHOST}
              node={GHOST_NODE}
              depth={0}
              register={register}
              onText={onText}
              onKey={onKey}
              onPaste={onPaste}
              onToggle={onToggle}
              placeholder={placeholder}
            />
          ) : (
            rows.map((r, i) => (
              <Row
                key={r.node.id}
                id={r.node.id}
                node={r.node}
                depth={r.depth}
                number={numbers?.[i]}
                register={register}
                onText={onText}
                onKey={onKey}
                onPaste={onPaste}
                onToggle={onToggle}
                onZoom={props.onZoom}
                decorate={props.decorate}
                onFocusRow={props.onFocusRow}
                dragging={dragId === r.node.id}
                dropWhere={drop?.id === r.node.id ? drop.where : null}
                onGrab={onGrab}
                onDragOverRow={onDragOverRow}
                onDropRow={onDropRow}
              />
            ))
          )}
        </ul>
        {/* Clicking the empty space below puts the caret at the end, like a page. */}
        <div
          className={styles.tail}
          aria-hidden="true"
          onMouseDown={(e) => {
            e.preventDefault()
            const last = rows[rows.length - 1]?.node.id ?? GHOST
            pendingFocus.current = { id: last, at: 'end' }
            focusNow(inputs.current, pendingFocus, caretFor)
          }}
        />
      </div>
    )
  },
)

const GHOST_NODE: OutlineNode = { id: GHOST, text: '', children: [] }

interface RowProps {
  id: ID
  node: OutlineNode
  depth: number
  number?: string
  placeholder?: string
  register: (id: ID, el: HTMLTextAreaElement | null) => void
  onText: (id: ID, text: string) => void
  onKey: (e: KeyboardEvent<HTMLTextAreaElement>, id: ID) => void
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>, id: ID) => void
  onToggle: (id: ID) => void
  onZoom?: (id: ID) => void
  decorate?: OutlineEditorProps['decorate']
  onFocusRow?: OutlineEditorProps['onFocusRow']
  dragging?: boolean
  dropWhere?: DropWhere | null
  onGrab?: (id: ID | null) => void
  onDragOverRow?: (e: DragEvent<HTMLLIElement>, id: ID) => void
  onDropRow?: (e: DragEvent<HTMLLIElement>) => void
}

type DropWhere = 'before' | 'after' | 'inside'

/** One bullet. Memoised: typing in one bullet doesn't re-render the others. */
const Row = memo(function Row({
  id,
  node,
  depth,
  number,
  placeholder,
  register,
  onText,
  onKey,
  onPaste,
  onToggle,
  onZoom,
  decorate,
  onFocusRow,
  dragging,
  dropWhere,
  onGrab,
  onDragOverRow,
  onDropRow,
}: RowProps) {
  const hasChildren = node.children.length > 0
  const label = node.text.trim().slice(0, 40) || 'empty bullet'
  const deco = id === GHOST ? null : (decorate?.(node, depth) ?? null)
  return (
    <li
      className={styles.row}
      style={{ '--depth': depth } as React.CSSProperties}
      data-depth={depth}
      data-kind={deco?.kind}
      data-done={node.done || undefined}
      data-collapsed={(hasChildren && node.collapsed) || undefined}
      data-dragging={dragging || undefined}
      data-drop={dropWhere ?? undefined}
      onDragOver={onDragOverRow && id !== GHOST ? (e) => onDragOverRow(e, id) : undefined}
      onDrop={onDropRow}
    >
      <span className={styles.gutter}>
        {hasChildren && (
          <button
            type="button"
            tabIndex={-1}
            className={styles.toggle}
            aria-label={node.collapsed ? `Expand ${label}` : `Collapse ${label}`}
            onClick={() => onToggle(id)}
          >
            {node.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </button>
        )}
        {deco?.marker ? (
          deco.marker
        ) : number ? (
          <span className={styles.number}>{number}</span>
        ) : onZoom && id !== GHOST ? (
          <button
            type="button"
            tabIndex={-1}
            className={styles.dot}
            aria-label={`Zoom into ${label}`}
            onClick={() => onZoom(id)}
          />
        ) : (
          <span className={styles.dot} aria-hidden="true" />
        )}
      </span>
      {onGrab && id !== GHOST && (
        <span
          className={styles.grip}
          draggable
          role="button"
          tabIndex={-1}
          aria-label={`Drag to move ${label}`}
          title="Drag to move (or Alt+Shift+↑/↓)"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', label)
            onGrab(id)
          }}
          onDragEnd={() => onGrab(null)}
        >
          <GripVertical size={13} />
        </span>
      )}
      <MentionTextarea
        ref={(el) => register(id, el)}
        className={styles.text}
        value={node.text}
        aria-label={deco?.label ?? `Bullet, level ${depth + 1}`}
        placeholder={deco?.placeholder ?? placeholder}
        spellCheck
        onChange={(text) => onText(id, text)}
        onKeyDown={(e) => onKey(e, id)}
        onPaste={(e) => onPaste(e, id)}
        onFocus={onFocusRow ? () => onFocusRow(id) : undefined}
      />
      {deco?.after}
    </li>
  )
})

/* ---------- Helpers ---------- */

function focusNow(
  inputs: Map<ID, HTMLTextAreaElement>,
  pending: { current: Focus | null },
  caretFor: (f: Focus, el: HTMLTextAreaElement) => number,
) {
  const f = pending.current
  if (!f) return
  const el = inputs.get(f.id)
  if (!el) return
  pending.current = null
  el.focus()
  const at = caretFor(f, el)
  el.setSelectionRange(at, at)
}

function isOneVisualLine(el: HTMLTextAreaElement): boolean {
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 24
  return el.scrollHeight <= lh * 1.7
}

/** Is the caret on the first line (so ↑ should leave this bullet)? */
function onFirstLine(el: HTMLTextAreaElement): boolean {
  if (el.selectionStart === 0) return true
  return !el.value.slice(0, el.selectionStart).includes('\n') && isOneVisualLine(el)
}

function onLastLine(el: HTMLTextAreaElement): boolean {
  if (el.selectionEnd === el.value.length) return true
  return !el.value.slice(el.selectionEnd).includes('\n') && isOneVisualLine(el)
}

/** "1", "1.1", "1.2", "2" … for numbered outlines (rules). */
function numberRows(rows: o.VisibleRow[]): string[] {
  const counters: number[] = []
  return rows.map((r) => {
    counters.length = r.depth + 1
    counters[r.depth] = (counters[r.depth] ?? 0) + 1
    return counters.map((c) => c ?? 1).join('.')
  })
}
