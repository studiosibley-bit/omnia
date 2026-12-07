/**
 * Smart punctuation (D107, writer review P1-6): curly quotes and apostrophes,
 * an em dash from "--", and "…" from "...", as you type. Backspace straight
 * after one puts back what you typed (Tiptap's undoInputRule), so a straight
 * quote or two hyphens are always one key away.
 *
 * Only the standard document editor has it; scripts build their own editor
 * and keep plain typewriter punctuation. Settings → Writing turns it off;
 * the switch is read as you type, so it applies at once to open documents.
 */
import { Extension, InputRule } from '@tiptap/core'
import { browserStorage, loadSmartPunctuation } from '../../../app/preferences'

/**
 * Characters after which a quote opens rather than closes. Not dashes: after
 * one, a quote usually closes cut-off speech ("Wait—").
 */
const OPENS_AFTER = `\\s{[(<'"‘“`

/** The rules, in the order they're tried. Exported for tests. */
export const SMART_RULES: Array<{ find: RegExp; replace: string }> = [
  { find: /--$/, replace: '—' },
  { find: /\.\.\.$/, replace: '…' },
  { find: new RegExp(`(?:^|[${OPENS_AFTER}])(")$`), replace: '“' },
  { find: /"$/, replace: '”' },
  { find: new RegExp(`(?:^|[${OPENS_AFTER}])(')$`), replace: '‘' },
  { find: /'$/, replace: '’' },
]

/**
 * What text ending in `typed` becomes, or undefined if no rule applies.
 * `before` is the text already in the paragraph. Pure, for tests.
 */
export function smartenTyped(before: string, typed: string): string | undefined {
  const text = before + typed
  for (const rule of SMART_RULES) {
    const m = rule.find.exec(text)
    if (!m) continue
    const keep = m[1] ? m[0].length - m[1].length : 0
    return text.slice(0, m.index + keep) + rule.replace
  }
  return undefined
}

export const SmartPunctuation = Extension.create<{ enabled: () => boolean }>({
  name: 'smartPunctuation',
  addOptions() {
    return { enabled: () => loadSmartPunctuation(browserStorage()) }
  },
  addInputRules() {
    return SMART_RULES.map(
      ({ find, replace }) =>
        new InputRule({
          find,
          handler: ({ state, range, match }) => {
            if (!this.options.enabled()) return null
            let start = range.from
            if (match[1]) start += match[0].length - match[1].length
            state.tr.insertText(replace, start, range.to)
          },
        }),
    )
  },
})
