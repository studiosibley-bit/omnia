/**
 * ⌘K — one place to find, jump and create, from anywhere.
 *
 *  - Type part of a name to jump to any entry in the space (notes are searched
 *    inside their bullets too), story, or piece of writing — writing is
 *    searched inside its text too (audit L3).
 *  - Jump to a list ("Characters"), the space overview, or another space.
 *  - "Create “Vell” as Character" makes a new entry without visiting a list.
 */
import { Command } from 'cmdk'
import {
  ArrowRight,
  BookOpen,
  FileText,
  GitFork,
  Keyboard,
  LayoutDashboard,
  Library,
  PenLine,
  Plus,
  Search,
} from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { create } from 'zustand'
import { entityTypesInOrder, liveEntities } from '../../core/doc'
import { liveMaps } from '../../core/maps'
import { plainText } from '../../core/mentions'
import type { Entity } from '../../core/model/types'
import { createEntity } from '../../core/ops'
import { SPACE_KIND_INFO } from '../../core/presets'
import { kindInfo } from '../../core/writing'
import { searchWriting, snippetAround } from '../../core/writingSearch'
import { useActions, useWorkspace, useWorkspaceShallow } from '../../state/react'
import { liveSpaces } from '../../state/workspace'
import { timeAgo } from '../../ui/format'
import { EntityIcon, SPACE_KIND_ICONS } from '../../ui/icons'
import { useShortcutsHelp } from '../../ui/ShortcutsDialog'
import { displayValue } from '../entries/display'
import { matchScore } from '../entries/match'
import styles from './CommandPalette.module.css'
import { storiesOf } from '../../core/projectLinks'

export const usePalette = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

const MAX_RESULTS = 30

export function CommandPalette() {
  const { open, setOpen } = usePalette()
  const [query, setQuery] = useState('')
  // Every search starts fresh (audit R9).
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setQuery('')
  }
  const doc = useWorkspace((s) => s.doc)
  const spaces = useWorkspaceShallow(liveSpaces)
  const { perform } = useActions()
  const navigate = useNavigate()
  const q = query.trim()

  const types = useMemo(() => (doc ? entityTypesInOrder(doc) : []), [doc])

  // Rank entries ourselves: names first, then words inside summaries and bullets.
  // An entry found by words inside it shows those words, as writing does (A4, D97).
  const { entries, snippets } = useMemo(() => {
    const snippets = new Map<string, string>()
    if (!doc) return { entries: [], snippets }
    const live = liveEntities(doc)
    if (!q)
      return {
        entries: [...live].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8),
        snippets,
      }
    const scored: Array<{ e: Entity; score: number }> = []
    for (const e of live) {
      const type = doc.entityTypes[e.typeId]
      let score = matchScore(e.title, q, [type?.name ?? '', ...e.tags])
      // Its other names count nearly as much as its name (D104).
      for (const a of e.aliases ?? []) {
        const s = matchScore(a, q) * 0.95
        if (s > score) {
          score = s
          snippets.set(e.id, `Also called ${a}`)
        }
      }
      if (score === 0) {
        const body = [plainText(e.summary), ...e.fields.map(displayValue)].join(' ')
        if (matchScore(body, q) > 0) {
          score = 0.2
          const words = snippetAround(body, q)
          if (words) snippets.set(e.id, words)
        }
      }
      if (score > 0) scored.push({ e, score })
    }
    return {
      entries: scored
        .sort((a, b) => b.score - a.score || b.e.updatedAt - a.e.updatedAt)
        .slice(0, MAX_RESULTS)
        .map((s) => s.e),
      snippets,
    }
  }, [doc, q])

  const stories = useMemo(
    () =>
      doc && q
        ? storiesOf(doc)
            .filter((p) => matchScore(p.title, q, ['story']) > 0)
            .slice(0, 6)
        : [],
    [doc, q],
  )
  const writing = useMemo(() => (doc && q ? searchWriting(doc, q) : []), [doc, q])

  const lists = types.filter((t) => !q || matchScore(t.pluralName, q, [t.name]) > 0)
  const showOverview = !q || matchScore('Overview', q) > 0
  const showWriting = !q || matchScore('Writing', q, ['documents', 'write']) > 0
  const maps = doc ? liveMaps(doc).filter((m) => !q || matchScore(m.title, q, ['map']) > 0) : []

  // Offer to create as the types you use most (a list of every type is noise).
  const createTypes = useMemo(() => {
    if (!doc) return []
    const counts = new Map<string, number>()
    for (const e of liveEntities(doc)) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1)
    const named = types.find((t) => q && matchScore(t.name, q.split(' ')[0] ?? '') === 1)
    const ranked = [...types].sort(
      (a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.order - b.order,
    )
    return [...new Set([...(named ? [named] : []), ...ranked])].slice(0, 4)
  }, [doc, types, q])

  // Always keep the best match highlighted, so Enter does the obvious thing.
  const first = entries[0]
    ? `entry:${entries[0].id}`
    : stories[0]
      ? `story:${stories[0].id}`
      : writing[0]
        ? `doc:${writing[0].document.id}`
        : q && createTypes[0]
          ? `create:${createTypes[0].id}`
          : lists[0]
            ? `list:${lists[0].id}`
            : ''
  const [selected, setSelected] = useState('')
  const [selectedFor, setSelectedFor] = useState<string | null>(null)
  if (selectedFor !== `${q}|${first}`) {
    setSelectedFor(`${q}|${first}`)
    setSelected(first)
  }
  const otherSpaces = spaces.filter(
    (s) => s.id !== doc?.space.id && (!q || matchScore(s.title, q) > 0),
  )

  function close() {
    setOpen(false)
    setQuery('')
  }

  function go(path: string) {
    close()
    navigate(path)
  }

  function createAs(typeId: string, typeName: string) {
    const result = perform(`New ${typeName.toLowerCase()}`, (ctx, d) =>
      createEntity(d!, { typeId, title: q }, ctx),
    )
    if (result && doc) {
      close()
      navigate(`/space/${doc.space.id}/entry/${result.entity.id}`, {
        state: { isNew: !q },
      })
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} aria-describedby={undefined}>
          <Dialog.Title className="visually-hidden">Search and jump</Dialog.Title>
          <Command
            label="Search and jump"
            shouldFilter={false}
            loop
            value={selected}
            onValueChange={setSelected}
          >
            <div className={styles.inputRow}>
              <Search size={17} aria-hidden="true" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={
                  doc ? `Search ${doc.space.title}, or type a name to create…` : 'Find a space…'
                }
                className={styles.input}
                autoFocus
              />
              <kbd className={styles.esc}>esc</kbd>
            </div>

            <Command.List className={styles.list}>
              <Command.Empty className={styles.empty}>Nothing found.</Command.Empty>

              {doc && entries.length > 0 && (
                <Command.Group heading={q ? 'Entries' : 'Recently edited'} className={styles.group}>
                  {entries.map((e) => {
                    const type = doc.entityTypes[e.typeId]
                    return (
                      <Command.Item
                        key={e.id}
                        value={`entry:${e.id}`}
                        className={styles.item}
                        onSelect={() => go(`/space/${doc.space.id}/entry/${e.id}`)}
                      >
                        <EntityIcon
                          name={type?.icon ?? 'StickyNote'}
                          size={16}
                          style={{ color: `var(--color-cat-${type?.color ?? 'violet'})` }}
                        />
                        <span className={styles.title}>
                          {e.title || 'Untitled'}
                          {snippets.get(e.id) && (
                            <span className={styles.snippet}>{snippets.get(e.id)}</span>
                          )}
                        </span>
                        <span className={styles.meta}>
                          {type?.name} · {timeAgo(e.updatedAt)}
                        </span>
                      </Command.Item>
                    )
                  })}
                </Command.Group>
              )}

              {doc && stories.length > 0 && (
                <Command.Group heading="Stories" className={styles.group}>
                  {stories.map((p) => (
                    <Command.Item
                      key={p.id}
                      value={`story:${p.id}`}
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}/story/${p.id}`)}
                    >
                      <BookOpen size={16} className={styles.faintIcon} />
                      <span className={styles.title}>{p.title || 'Untitled story'}</span>
                      <span className={styles.meta}>Story</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {doc && writing.length > 0 && (
                <Command.Group heading="Writing" className={styles.group}>
                  {writing.map((h) => (
                    <Command.Item
                      key={h.document.id}
                      value={`doc:${h.document.id}`}
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}/write/${h.document.id}`)}
                    >
                      <FileText size={16} className={styles.faintIcon} />
                      <span className={styles.title}>
                        {h.title}
                        {h.snippet && <span className={styles.snippet}>{h.snippet}</span>}
                      </span>
                      <span className={styles.meta}>
                        {kindInfo(h.document.kind).label} · {timeAgo(h.document.updatedAt)}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {doc && q && (
                <Command.Group heading="Create" className={styles.group}>
                  {createTypes.map((t) => (
                    <Command.Item
                      key={t.id}
                      value={`create:${t.id}`}
                      className={styles.item}
                      onSelect={() => createAs(t.id, t.name)}
                    >
                      <Plus size={16} className={styles.faintIcon} />
                      <span className={styles.title}>
                        Create “{q}” <span className={styles.as}>as {t.name}</span>
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {doc && (showOverview || showWriting || lists.length > 0 || maps.length > 0) && (
                <Command.Group heading="Go to" className={styles.group}>
                  {showOverview && (
                    <Command.Item
                      value="go:overview"
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}`)}
                    >
                      <LayoutDashboard size={16} className={styles.faintIcon} />
                      <span className={styles.title}>{doc.space.title} overview</span>
                    </Command.Item>
                  )}
                  {showWriting && (
                    <Command.Item
                      value="go:writing"
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}/write`)}
                    >
                      <PenLine size={16} className={styles.faintIcon} />
                      <span className={styles.title}>Writing</span>
                      <ArrowRight size={14} className={styles.faintIcon} />
                    </Command.Item>
                  )}
                  {lists.map((t) => (
                    <Command.Item
                      key={t.id}
                      value={`list:${t.id}`}
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}/type/${t.id}`)}
                    >
                      <EntityIcon
                        name={t.icon}
                        size={16}
                        style={{ color: `var(--color-cat-${t.color})` }}
                      />
                      <span className={styles.title}>{t.pluralName}</span>
                      <ArrowRight size={14} className={styles.faintIcon} />
                    </Command.Item>
                  ))}
                  {maps.map((m) => (
                    <Command.Item
                      key={m.id}
                      value={`map:${m.id}`}
                      className={styles.item}
                      onSelect={() => go(`/space/${doc.space.id}/map/${m.id}`)}
                    >
                      <GitFork size={16} className={styles.faintIcon} />
                      <span className={styles.title}>{m.title || 'Untitled map'}</span>
                      <span className={styles.meta}>Map</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {(otherSpaces.length > 0 || !doc) && (
                <Command.Group heading="Spaces" className={styles.group}>
                  {otherSpaces.map((s) => {
                    const Icon = SPACE_KIND_ICONS[s.kind]
                    return (
                      <Command.Item
                        key={s.id}
                        value={`space:${s.id}`}
                        className={styles.item}
                        onSelect={() => go(`/space/${s.id}`)}
                      >
                        <Icon size={16} className={styles.faintIcon} />
                        <span className={styles.title}>{s.title}</span>
                        <span className={styles.meta}>{SPACE_KIND_INFO[s.kind].label}</span>
                      </Command.Item>
                    )
                  })}
                  {(!q || matchScore('Keyboard shortcuts', q) > 0) && (
                    <Command.Item
                      value="help:shortcuts"
                      className={styles.item}
                      onSelect={() => {
                        close()
                        useShortcutsHelp.getState().setOpen(true)
                      }}
                    >
                      <Keyboard size={16} className={styles.faintIcon} />
                      <span className={styles.title}>Keyboard shortcuts</span>
                    </Command.Item>
                  )}
                  <Command.Item value="go:library" className={styles.item} onSelect={() => go('/')}>
                    <Library size={16} className={styles.faintIcon} />
                    <span className={styles.title}>All spaces</span>
                  </Command.Item>
                </Command.Group>
              )}
            </Command.List>

            <footer className={styles.footer}>
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd> move
              </span>
              <span>
                <kbd>↵</kbd> open
              </span>
              <span>
                <kbd>esc</kbd> close
              </span>
            </footer>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
