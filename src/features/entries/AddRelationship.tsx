import { Command } from 'cmdk'
import { Plus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { applyPatches, liveEntities, type SpaceDoc } from '../../core/doc'
import { linkKinds } from '../../core/graph'
import type { Entity, ID } from '../../core/model/types'
import { addLink, createEntity } from '../../core/ops'
import { isMutualKind, PERSON_ROLES, RELATION_SUGGESTIONS, roleToLink } from '../../core/relations'
import { useActions } from '../../state/react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { EntityIcon } from '../../ui/icons'
import { matchScore } from './match'
import styles from './AddRelationship.module.css'

/**
 * Add a relationship in one step: who, then how. Mutual kinds are stored as
 * undirected links, so both entries show them the same way.
 */
export function AddRelationship({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<{ id: ID | null; title: string } | null>(null)
  const [kind, setKind] = useState('')
  const { perform } = useActions()
  const kindInput = useRef<HTMLInputElement>(null)

  const people = useMemo(() => {
    const q = search.trim()
    return liveEntities(doc)
      .filter((e) => e.id !== entity.id && e.title)
      .map((e) => ({ e, score: q ? matchScore(e.title, q) : 1 }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title))
      .slice(0, 8)
      .map((x) => x.e)
  }, [doc, entity.id, search])

  const ownType = doc.entityTypes[entity.typeId]
  /** People say who someone *is* to them: "Ben is Ana's doctor". */
  const personal = ownType?.presetKey === 'person'
  const kinds = personal
    ? PERSON_ROLES
    : [...new Set([...RELATION_SUGGESTIONS.story, ...linkKinds(doc)])].slice(0, 18)

  function reset() {
    setSearch('')
    setTarget(null)
    setKind('')
  }

  function save() {
    const k = kind.trim()
    if (!target || !k) return
    const mutual = isMutualKind(k)
    const asRole = personal ? roleToLink(k) : null
    perform(`Add relationship: ${k}`, (ctx, d) => {
      let doc2 = d!
      const patches = []
      let toId = target.id
      if (!toId) {
        // A new person/group, of the same type as this entry.
        const made = createEntity(doc2, { typeId: entity.typeId, title: target.title }, ctx)
        patches.push(...made.patches)
        doc2 = applyPatches(doc2, made.patches)
        toId = made.entity.id
      }
      const link = asRole
        ? // "Ben is Ana's doctor" → Ben — doctor of → Ana
          addLink(doc2, { fromId: toId, toId: entity.id, ...asRole }, ctx)
        : addLink(doc2, { fromId: entity.id, toId, kind: k, directed: !mutual }, ctx)
      return [...patches, ...link.patches]
    })
    setOpen(false)
    reset()
  }

  const name = entity.title || 'This entry'

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
        <Plus size={14} aria-hidden="true" /> Add
      </button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) reset()
        }}
        title="Add a relationship"
        onSubmit={save}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!target || !kind.trim()}>
              Add relationship
            </Button>
          </>
        }
      >
        {!target ? (
          <div className={styles.step}>
            <p className={styles.label}>Who is {name} connected to?</p>
            <Command label="Choose an entry" shouldFilter={false} className={styles.command} loop>
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Search, or type a new name…"
                className={styles.search}
                autoFocus
              />
              <Command.List className={styles.list}>
                {people.map((e) => {
                  const t = doc.entityTypes[e.typeId]
                  return (
                    <Command.Item
                      key={e.id}
                      value={e.id}
                      className={styles.item}
                      onSelect={() => setTarget({ id: e.id, title: e.title })}
                    >
                      <EntityIcon
                        name={t?.icon ?? 'StickyNote'}
                        size={15}
                        style={{ color: `var(--color-cat-${t?.color ?? 'violet'})` }}
                      />
                      <span className={styles.itemTitle}>{e.title}</span>
                      <span className={styles.itemMeta}>{t?.name}</span>
                    </Command.Item>
                  )
                })}
                {search.trim() &&
                  !people.some((p) => p.title.toLowerCase() === search.trim().toLowerCase()) && (
                    <Command.Item
                      value="__new"
                      className={styles.item}
                      onSelect={() => setTarget({ id: null, title: search.trim() })}
                    >
                      <Plus size={15} className={styles.itemMeta} />
                      <span className={styles.itemTitle}>
                        Create “{search.trim()}”{' '}
                        <span className={styles.itemMeta}>as {ownType?.name ?? 'entry'}</span>
                      </span>
                    </Command.Item>
                  )}
              </Command.List>
            </Command>
          </div>
        ) : (
          <div className={styles.step}>
            {personal ? (
              <p className={styles.sentence}>
                <button type="button" className={styles.change} onClick={() => setTarget(null)}>
                  {target.title}
                </button>{' '}
                is <strong>{name}</strong>’s <em>{kind.trim() || '…'}</em>
              </p>
            ) : (
              <p className={styles.sentence}>
                <strong>{name}</strong>
                <span className={styles.dot} aria-hidden="true">
                  ·
                </span>
                <em>{kind.trim() || 'how are they related?'}</em>
                <span className={styles.dot} aria-hidden="true">
                  ·
                </span>
                <button type="button" className={styles.change} onClick={() => setTarget(null)}>
                  {target.title}
                </button>
              </p>
            )}
            <input
              ref={kindInput}
              className={styles.kindInput}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              placeholder={
                personal
                  ? `What are they to ${name}? e.g. sister, doctor, coworker`
                  : 'How are they related? e.g. sister, rival, mentor of'
              }
              aria-label="Relationship"
              autoFocus
            />
            <div className={styles.kinds}>
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={styles.kind}
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k)
                    // Back to the text box, so Enter adds the relationship.
                    kindInput.current?.focus()
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
