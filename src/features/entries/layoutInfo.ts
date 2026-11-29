import type { PageLayout } from '../../core/model/types'

/**
 * Each type's page is fixed (docs/ENTRY-TYPES.md). Pages that aren't built yet
 * fall back to the standard page until their purpose-built version lands.
 */
const BUILT: ReadonlySet<PageLayout> = new Set([
  'standard',
  'profile',
  'checklist',
  'place',
  'outline',
  'lore',
  'reference',
  'article',
])

export function resolveLayout(layout: PageLayout | undefined): PageLayout {
  return layout && BUILT.has(layout) ? layout : 'standard'
}
