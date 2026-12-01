/**
 * Playlists (D59): songs that fit a story, a character, a place or a scene —
 * a title, the artist, a link to hear it (YouTube, Spotify…) and why it fits.
 * Links open in your browser; nothing is fetched or played inside the app.
 */
import { ExternalLink, Music, Pencil, Plus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { newId } from '../../core/ids'
import type { Song } from '../../core/model/types'
import { cleanUrl, serviceOf } from '../../core/songs'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Panel } from '../../ui/Panel'
import { TextField } from '../../ui/TextField'
import styles from './Songs.module.css'

export function SongRows({
  songs,
  onEdit,
  onRemove,
  from,
}: {
  songs: Song[]
  onEdit?: (song: Song) => void
  onRemove?: (song: Song) => void
  /** Where each song comes from ("Scene 3", "Nell Harrow"), for gathered lists. */
  from?: (song: Song) => ReactNode
}) {
  return (
    <ul className={styles.list}>
      {songs.map((s) => {
        const service = serviceOf(s.url)
        return (
          <li key={s.id} className={styles.song}>
            <Music size={14} className={styles.icon} aria-hidden="true" />
            <div className={styles.body}>
              <span className={styles.title}>
                {s.url ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    title={`Listen on ${service}`}
                  >
                    {s.title}
                    <ExternalLink size={11} aria-hidden="true" />
                  </a>
                ) : (
                  s.title
                )}
                {s.artist && <span className={styles.artist}> — {s.artist}</span>}
              </span>
              {(s.note || from || service) && (
                <span className={styles.meta}>
                  {from?.(s)}
                  {from && (s.note || service) && ' · '}
                  {s.note}
                  {s.note && service && ' · '}
                  {service}
                </span>
              )}
            </div>
            {onEdit && (
              <button
                type="button"
                className={styles.tool}
                aria-label={`Edit ${s.title}`}
                onClick={() => onEdit(s)}
              >
                <Pencil size={12} />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                className={styles.tool}
                aria-label={`Remove ${s.title}`}
                onClick={() => onRemove(s)}
              >
                <X size={13} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A playlist panel: its songs, "+ Add", and edit or remove any song. */
export function SongsPanel({
  songs,
  onChange,
  title = 'Playlist',
  empty = 'Songs that fit — add one with a link to listen, and why it fits.',
  children,
}: {
  songs: Song[]
  onChange: (label: string, next: Song[]) => void
  title?: string
  empty?: string
  /** More below the panel's own songs (e.g. songs gathered from scenes). */
  children?: ReactNode
}) {
  const [editing, setEditing] = useState<Song | 'new' | null>(null)
  return (
    <Panel
      title={title}
      action={
        <Button size="sm" variant="ghost" onClick={() => setEditing('new')}>
          <Plus size={14} aria-hidden="true" /> Add
        </Button>
      }
    >
      {songs.length === 0 && !children ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <SongRows
          songs={songs}
          onEdit={setEditing}
          onRemove={(s) =>
            onChange(
              'Remove song',
              songs.filter((x) => x.id !== s.id),
            )
          }
        />
      )}
      {children}
      <SongDialog
        song={editing}
        onClose={() => setEditing(null)}
        onSave={(song) => {
          const exists = songs.some((x) => x.id === song.id)
          onChange(
            exists ? 'Edit song' : 'Add song',
            exists ? songs.map((x) => (x.id === song.id ? song : x)) : [...songs, song],
          )
          setEditing(null)
        }}
      />
    </Panel>
  )
}

function SongDialog({
  song,
  onClose,
  onSave,
}: {
  song: Song | 'new' | null
  onClose: () => void
  onSave: (song: Song) => void
}) {
  const [draft, setDraft] = useState({ title: '', artist: '', url: '', note: '' })
  const [openFor, setOpenFor] = useState<Song | 'new' | null>(null)
  if (song !== openFor) {
    setOpenFor(song)
    if (song)
      setDraft(
        song === 'new'
          ? { title: '', artist: '', url: '', note: '' }
          : {
              title: song.title,
              artist: song.artist ?? '',
              url: song.url ?? '',
              note: song.note ?? '',
            },
      )
  }
  const url = cleanUrl(draft.url)
  const badUrl = draft.url.trim() !== '' && !url
  return (
    <Dialog
      open={song !== null}
      onOpenChange={(o) => !o && onClose()}
      title={song === 'new' ? 'Add a song' : 'Edit song'}
      onSubmit={() => {
        if (!draft.title.trim() || badUrl) return
        onSave({
          id: song && song !== 'new' ? song.id : newId(),
          title: draft.title.trim(),
          ...(draft.artist.trim() ? { artist: draft.artist.trim() } : {}),
          ...(url ? { url } : {}),
          ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
        })
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!draft.title.trim() || badUrl}>
            {song === 'new' ? 'Add' : 'Save'}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <TextField
          label="Song"
          value={draft.title}
          autoFocus
          maxLength={160}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
        <TextField
          label="Artist (optional)"
          value={draft.artist}
          maxLength={120}
          onChange={(e) => setDraft({ ...draft, artist: e.target.value })}
        />
        <TextField
          label="Link to listen (optional)"
          value={draft.url}
          placeholder="Paste a YouTube or Spotify link"
          onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        />
        {badUrl && <p className={styles.error}>That doesn’t look like a web link.</p>}
        <TextField
          label="Why it fits (optional)"
          value={draft.note}
          maxLength={240}
          onChange={(e) => setDraft({ ...draft, note: e.target.value })}
        />
      </div>
    </Dialog>
  )
}
