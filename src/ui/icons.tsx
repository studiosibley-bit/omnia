import {
  Atom,
  BookMarked,
  CalendarClock,
  CircleCheck,
  FolderKanban,
  Gem,
  Hash,
  Landmark,
  Library,
  Lightbulb,
  MapPin,
  PawPrint,
  Sparkles,
  StickyNote,
  Telescope,
  User,
  Users,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react'
import type { SpaceKind } from '../core/model/types'

/**
 * Icons that can be stored by name on entity types. Only icons listed here are
 * bundled, so add to this map when offering new choices in the type editor.
 */
export const ENTITY_ICONS: Record<string, LucideIcon> = {
  Atom,
  BookMarked,
  CalendarClock,
  CircleCheck,
  FolderKanban,
  Gem,
  Hash,
  Landmark,
  Lightbulb,
  MapPin,
  PawPrint,
  Sparkles,
  StickyNote,
  User,
  Users,
}

export function EntityIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ENTITY_ICONS[name] ?? StickyNote
  return <Icon aria-hidden="true" {...props} />
}

export const SPACE_KIND_ICONS: Record<SpaceKind, LucideIcon> = {
  story: Library,
  planning: FolderKanban,
  research: Telescope,
}
