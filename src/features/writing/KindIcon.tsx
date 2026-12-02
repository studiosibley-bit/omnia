/** The icon for each kind of document (D67). */
import {
  BookOpen,
  Briefcase,
  Clapperboard,
  Feather,
  FileText,
  GraduationCap,
  Library,
  Newspaper,
  NotebookPen,
  StickyNote,
  Tv,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react'
import type { WritingKind } from '../../core/model/types'

const ICONS: Record<WritingKind, LucideIcon> = {
  novel: BookOpen,
  'short-story': Feather,
  screenplay: Clapperboard,
  tv: Tv,
  essay: GraduationCap,
  article: Newspaper,
  journal: NotebookPen,
  notes: StickyNote,
  research: Library,
  business: Briefcase,
  custom: FileText,
}

export function KindIcon({ kind, ...props }: { kind: WritingKind } & LucideProps) {
  const Icon = ICONS[kind] ?? FileText
  return <Icon {...props} />
}
