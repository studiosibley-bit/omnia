import { Command } from 'cmdk'
import { Popover } from 'radix-ui'
import { useMemo, useState, type ReactNode } from 'react'
import { entityTypesInOrder, liveEntities, type SpaceDoc } from '../../core/doc'
import type { EntityType, ID } from '../../core/model/types'
import { EntityIcon } from '../../ui/icons'
import styles from './EntityPicker.module.css'
import { matchScore } from './match'

const CREATE = '__create__'

/**
 * A searchable popover listing entries in the space. Used for entry-reference
 * fields now, and for linking/mentions later.
 */
export function EntityPicker({
  doc,
  exclude,
  onPick,
  onCreate,
  createLabel,
  createTypes,
  trigger,
  label,
  typeIds,
  placeholder = 'Search entries…',
}: {
  doc: SpaceDoc
  exclude: ReadonlySet<ID>
  /** Only entries of these kinds (e.g. Sources, to cite one). */
  typeIds?: ReadonlySet<ID>
  placeholder?: string
  onPick: (id: ID) => void
  /** Offer "Create “text”" for a name that isn't there yet. */
  onCreate?: (title: string, typeId?: ID) => void
  /** Offer one "Create “text” as <kind>" per kind (people first, usually). */
  createTypes?: EntityType[]
  /** e.g. "as Character" */
  createLabel?: string
  trigger: ReactNode
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const titles = useMemo(
    () => new Map(liveEntities(doc).map((e) => [e.id, e.title] as const)),
    [doc],
  )
  const groups = useMemo(() => {
    const live = liveEntities(doc).filter((e) => !exclude.has(e.id))
    return entityTypesInOrder(doc)
      .filter((type) => !typeIds || typeIds.has(type.id))
      .map((type) => ({
        type,
        entries: live
          .filter((e) => e.typeId === type.id)
          .sort((a, b) => a.title.localeCompare(b.title)),
      }))
      .filter((g) => g.entries.length > 0)
  }, [doc, exclude, typeIds])

  function close() {
    setOpen(false)
    setSearch('')
  }

  return (
    <Popover.Root open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.popover} align="start" sideOffset={6}>
          <Command
            label={label}
            className={styles.command}
            filter={(value, query, keywords) =>
              value.startsWith(CREATE) ? 0.01 : matchScore(titles.get(value) ?? '', query, keywords)
            }
          >
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder={placeholder}
              className={styles.input}
              autoFocus
            />
            <Command.List className={styles.list}>
              <Command.Empty className={styles.empty}>
                {onCreate && search.trim() ? null : 'No matching entries.'}
              </Command.Empty>
              {groups.map(({ type, entries }) => (
                <Command.Group key={type.id} heading={type.pluralName} className={styles.group}>
                  {entries.map((e) => (
                    <Command.Item
                      key={e.id}
                      value={e.id}
                      keywords={[type.name, ...e.tags]}
                      className={styles.item}
                      onSelect={() => {
                        onPick(e.id)
                        close()
                      }}
                    >
                      <EntityIcon
                        name={type.icon}
                        size={15}
                        style={{ color: `var(--color-cat-${type.color})` }}
                      />
                      <span className={styles.title}>{e.title || 'Untitled'}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
              {onCreate &&
                search.trim() &&
                // An entry with exactly this name already exists: pick it, don't duplicate it.
                ![...titles.values()].some(
                  (t) => t.trim().toLowerCase() === search.trim().toLowerCase(),
                ) &&
                (createTypes ? (
                  createTypes.map((t) => (
                    <Command.Item
                      key={t.id}
                      value={`${CREATE}${t.id}`}
                      className={styles.item}
                      onSelect={() => {
                        onCreate(search.trim(), t.id)
                        close()
                      }}
                    >
                      <span className={styles.create}>
                        Create “{search.trim()}” <span className={styles.as}>as {t.name}</span>
                      </span>
                    </Command.Item>
                  ))
                ) : (
                  <Command.Item
                    value={CREATE}
                    className={styles.item}
                    onSelect={() => {
                      onCreate(search.trim())
                      close()
                    }}
                  >
                    <span className={styles.create}>
                      Create “{search.trim()}”{' '}
                      {createLabel && <span className={styles.as}>{createLabel}</span>}
                    </span>
                  </Command.Item>
                ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
