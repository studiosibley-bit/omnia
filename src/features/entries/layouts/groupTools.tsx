import { Crown, Plus, X } from 'lucide-react'
import { applyPatches, isLive, type SpaceDoc } from '../../../core/doc'
import { dateSort, fieldByKey, refsByKey } from '../../../core/fields'
import { connectionsOf, mentionedIn } from '../../../core/graph'
import type { Entity } from '../../../core/model/types'
import { addLink, createEntity, removeLink, updateLink } from '../../../core/ops'
import { useActions } from '../../../state/react'
import { StoredImage } from '../../../ui/ImageSlot'
import { initials } from '../display'
import { EntityPicker } from '../EntityPicker'
import { Block, Card, catStyle, EntryLink } from '../parts'
import styles from './layouts.module.css'

const MEMBER = /member/i

/**
 * A group's roster: who belongs and what they do there. Members are links
 * ("member of") from each person to the group, with their role in the link's
 * notes — so the membership also shows on each member's own page.
 */
export function Roster({ doc, group }: { doc: SpaceDoc; group: Entity }) {
  const { perform } = useActions()
  const leader = refsByKey(doc, group.id, 'leader')[0]
  // The leader shows once, at the top, and counts as a member (G1, D93).
  const members = connectionsOf(doc, group.id).filter(
    (c) => c.direction === 'in' && MEMBER.test(c.link.kind) && c.other.id !== leader?.id,
  )
  const exclude = new Set([group.id, ...members.map((m) => m.other.id)])
  if (leader) exclude.add(leader.id)
  // New members are people: Characters in stories, People elsewhere.
  const personType = Object.values(doc.entityTypes).find(
    (t) => isLive(t) && (t.presetKey === 'character' || t.presetKey === 'person'),
  )

  const join = (memberId: string) =>
    perform('Add member', (ctx, d) =>
      addLink(d!, { fromId: memberId, toId: group.id, kind: 'member of' }, ctx),
    )

  return (
    <Block title="Members" count={members.length + (leader ? 1 : 0)}>
      {leader && (
        <div className={styles.rosterRow}>
          <Avatar doc={doc} entity={leader} />
          <EntryLink doc={doc} entity={leader} />
          <span className={styles.rosterLeader}>
            <Crown size={13} aria-hidden="true" /> Leader
          </span>
        </div>
      )}
      <ul className={styles.roster}>
        {members.map(({ link, other }) => (
          <li key={link.id} className={styles.rosterRow}>
            <Avatar doc={doc} entity={other} />
            <EntryLink doc={doc} entity={other} />
            <input
              className={styles.rosterRole}
              value={link.notes}
              placeholder="Role or rank"
              aria-label={`${other.title}'s role`}
              onChange={(e) =>
                perform(
                  'Edit role',
                  (ctx, d) => updateLink(d!, link.id, { notes: e.target.value }, ctx),
                  { coalesceKey: `role:${link.id}` },
                )
              }
            />
            <button
              type="button"
              className={styles.rosterRemove}
              aria-label={`Remove ${other.title} from ${group.title}`}
              onClick={() => perform('Remove member', (_ctx, d) => removeLink(d!, link.id))}
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <EntityPicker
        doc={doc}
        exclude={exclude}
        label={`Add a member to ${group.title}`}
        onPick={join}
        onCreate={
          personType
            ? (title) => {
                perform('Add member', (ctx, d) => {
                  const made = createEntity(d!, { typeId: personType.id, title }, ctx)
                  const link = addLink(
                    applyPatches(d!, made.patches),
                    { fromId: made.entity.id, toId: group.id, kind: 'member of' },
                    ctx,
                  )
                  return [...made.patches, ...link.patches]
                })
              }
            : undefined
        }
        createLabel={personType ? `as ${personType.name}` : undefined}
        trigger={
          <button type="button" className={styles.rosterAdd}>
            <Plus size={14} aria-hidden="true" /> Add member
          </button>
        }
      />
    </Block>
  )
}

function Avatar({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const t = doc.entityTypes[entity.typeId]
  return (
    <span className={styles.rosterAvatar} style={catStyle(t?.color)}>
      <StoredImage
        id={entity.imageIds[0]}
        alt=""
        className={styles.avatarImage}
        fallback={<>{initials(entity.title)}</>}
      />
    </span>
  )
}

/** The events a character is part of — linked or mentioned — in date order. */
export function InEvents({ doc, entity }: { doc: SpaceDoc; entity: Entity }) {
  const eventTypes = new Set(
    Object.values(doc.entityTypes)
      .filter((t) => t.presetKey === 'event')
      .map((t) => t.id),
  )
  const seen = new Map<string, Entity>()
  for (const c of connectionsOf(doc, entity.id)) {
    if (eventTypes.has(c.other.typeId)) seen.set(c.other.id, c.other)
  }
  for (const e of mentionedIn(doc, entity.id)) if (eventTypes.has(e.typeId)) seen.set(e.id, e)
  const events = [...seen.values()].sort(
    (a, b) => (dateSort(a) ?? Infinity) - (dateSort(b) ?? Infinity),
  )
  if (events.length === 0) return null
  return (
    <Card title="In events">
      <ol className={styles.eventList}>
        {events.map((e) => {
          const when = fieldByKey(e, 'date')
          const label =
            when && typeof when.value === 'object' && when.value && 'label' in when.value
              ? when.value.label
              : ''
          return (
            <li key={e.id}>
              <span className={styles.eventWhen}>{label || 'Undated'}</span>
              <EntryLink doc={doc} entity={e} />
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
