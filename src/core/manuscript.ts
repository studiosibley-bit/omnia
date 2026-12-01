/**
 * The manuscript (D55): every scene's draft, read in order as one book.
 *
 * - Drafts save as you type. A scene keeps earlier versions: one is kept
 *   automatically each time you come back to a scene after a while (a new
 *   writing session), and you can keep one yourself at any time. Restoring
 *   one keeps what was there as a version too, so nothing is ever lost.
 * - Word counts for each scene, each part and the whole, with optional goals.
 * - Export as Markdown, plain text or a web page (opens in Word and Pages).
 */
import { plainText } from './mentions'
import type { DraftRevision, ID, PlanNode, StoryPlan } from './model/types'
import { scenesInOrder, wordCount, type SceneRef } from './plans'

/** A gap this long between edits starts a new writing session (and keeps a version). */
export const SESSION_GAP = 30 * 60_000
/** Versions kept per scene; the oldest go first. */
export const MAX_REVISIONS = 30

const keep = (list: DraftRevision[]) => list.slice(-MAX_REVISIONS)

/**
 * The changes to a scene when its draft is edited: the new text, the version
 * kept if this starts a new session, and "drafted" once an idea has words.
 */
export function writeDraft(
  scene: PlanNode,
  text: string,
  now: number,
  newId: () => ID,
): Partial<PlanNode> {
  const before = scene.draft ?? ''
  const revisions = scene.revisions ?? []
  const last = revisions[revisions.length - 1]
  const lastEdit = scene.draftAt ?? 0
  const changes: Partial<PlanNode> = { draft: text, draftAt: now }
  if (before.trim() && now - lastEdit > SESSION_GAP && last?.text !== before) {
    changes.revisions = keep([...revisions, { id: newId(), at: lastEdit || now, text: before }])
  }
  if ((scene.status ?? 'idea') === 'idea' && wordCount(text) > 0) changes.status = 'drafted'
  return changes
}

/** Keep the current draft as a version now. */
export function keepVersion(
  scene: PlanNode,
  now: number,
  newId: () => ID,
  note?: string,
): Partial<PlanNode> {
  const text = scene.draft ?? ''
  if (!text.trim()) return {}
  const revisions = scene.revisions ?? []
  if (revisions[revisions.length - 1]?.text === text && !note) return {}
  return {
    revisions: keep([...revisions, { id: newId(), at: now, text, ...(note ? { note } : {}) }]),
  }
}

/** Bring back an earlier version; what's there now is kept as a version first. */
export function restoreVersion(
  scene: PlanNode,
  revisionId: ID,
  now: number,
  newId: () => ID,
): Partial<PlanNode> {
  const rev = scene.revisions?.find((r) => r.id === revisionId)
  if (!rev) return {}
  const kept = keepVersion(scene, now, newId, 'Before restoring')
  return {
    revisions: kept.revisions ?? scene.revisions,
    draft: rev.text,
    draftAt: now,
  }
}

export interface ManuscriptSection {
  ref: SceneRef
  /** Headings that start before this scene (an act, a chapter…). */
  headings: Array<{ level: 1 | 2; text: string }>
  words: number
}

/** The manuscript in reading order, with the headings between scenes. */
export function manuscriptSections(plan: Pick<StoryPlan, 'outline'>): ManuscriptSection[] {
  let act: ID | null | undefined
  let group: ID | null | undefined
  return scenesInOrder(plan.outline).map((ref) => {
    const headings: ManuscriptSection['headings'] = []
    const a = ref.act?.id ?? null
    const g = ref.group?.id ?? null
    if (a !== act && ref.act)
      headings.push({ level: 1, text: plainText(ref.act.text) || 'Untitled' })
    if ((g !== group || a !== act) && ref.group)
      headings.push({ level: 2, text: plainText(ref.group.text) || 'Untitled' })
    act = a
    group = g
    return { ref, headings, words: wordCount(ref.scene.draft) }
  })
}

export function manuscriptWords(plan: Pick<StoryPlan, 'outline'>): number {
  return scenesInOrder(plan.outline).reduce((n, r) => n + wordCount(r.scene.draft), 0)
}

export type ExportFormat = 'md' | 'txt' | 'html'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The manuscript as a file. Scene titles are optional (most books don't print
 * them); between scenes in the same chapter there's a "* * *" break.
 */
export function exportManuscript(
  plan: Pick<StoryPlan, 'outline' | 'title'>,
  storyTitle: string,
  format: ExportFormat,
  opts: { sceneTitles?: boolean } = {},
): string {
  const sections = manuscriptSections(plan)
  const title = storyTitle || 'Untitled story'
  const paragraphs = (text: string) =>
    plainText(text)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)

  if (format === 'html') {
    const body: string[] = [`<h1>${esc(title)}</h1>`]
    sections.forEach((s, i) => {
      for (const h of s.headings) body.push(`<h${h.level + 1}>${esc(h.text)}</h${h.level + 1}>`)
      if (i > 0 && s.headings.length === 0) body.push('<p class="break">* * *</p>')
      if (opts.sceneTitles)
        body.push(`<h4>${esc(plainText(s.ref.scene.text) || 'Untitled scene')}</h4>`)
      for (const p of paragraphs(s.ref.scene.draft ?? ''))
        body.push(`<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    })
    return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:Georgia,serif;max-width:38em;margin:3em auto;line-height:1.7;font-size:12pt}
h1{text-align:center}h2,h3{margin-top:2.5em}p{margin:0 0 1em;text-indent:0}.break{text-align:center}</style>
</head><body>
${body.join('\n')}
</body></html>
`
  }

  const md = format === 'md'
  const out: string[] = [md ? `# ${title}` : title.toUpperCase(), '']
  sections.forEach((s, i) => {
    for (const h of s.headings) {
      out.push(
        md ? `${'#'.repeat(h.level + 1)} ${h.text}` : h.level === 1 ? h.text.toUpperCase() : h.text,
        '',
      )
    }
    if (i > 0 && s.headings.length === 0) out.push(md ? '\\* \\* \\*' : '* * *', '')
    if (opts.sceneTitles)
      out.push(md ? `#### ${plainText(s.ref.scene.text)}` : plainText(s.ref.scene.text), '')
    for (const p of paragraphs(s.ref.scene.draft ?? '')) out.push(p, '')
  })
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd() + '\n'
  )
}

/** Every word drafted in a space — all its stories' current plans (for writing sprints). */
export function spaceWords(doc: {
  plans: Record<string, StoryPlan>
  projects: Record<string, { planId?: string | null; deletedAt?: number }>
}): number {
  let n = 0
  for (const p of Object.values(doc.projects)) {
    if (p.deletedAt !== undefined || !p.planId) continue
    const plan = doc.plans[p.planId]
    if (plan) n += manuscriptWords(plan)
  }
  return n
}

export interface SprintResult {
  at: number
  minutes: number
  words: number
  goal?: number
}

/** Words per hour for a finished sprint (rounded). */
export const wordsPerHour = (r: Pick<SprintResult, 'minutes' | 'words'>) =>
  r.minutes > 0 ? Math.round((r.words / r.minutes) * 60) : 0
