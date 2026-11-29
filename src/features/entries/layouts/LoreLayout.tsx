import { Ellipsis, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fieldByKey } from '../../../core/fields'
import { LORE_KINDS, LORE_PROMPTS, promptFor, type LoreKind } from '../../../core/lore'
import type { Field } from '../../../core/model/types'
import { addField, removeField, setFieldByKey } from '../../../core/ops'
import { useActions, useWorkspaceStore } from '../../../state/react'
import { Menu } from '../../../ui/Menu'
import { toast } from '../../../ui/toast'
import { OutlineField } from '../../outline/OutlineField'
import { FieldEditor } from '../FieldEditor'
import {
  AboutCard,
  ConnectionsCard,
  Eyebrow,
  SummaryEditor,
  TagsEditor,
  TitleEditor,
  isEmptyField,
  type EntryProps,
} from '../parts'
import styles from './layouts.module.css'

const KIND_DEF = {
  key: 'loreKind' as const,
  label: 'Kind',
  kind: 'select' as const,
  options: [...LORE_KINDS] as string[],
}

const SHOW_QUESTIONS = 5

/**
 * Lore — culture, religion, species, magic, artifacts, legends. Instead of a
 * form, it asks you good questions; you answer the ones you like. Only answers
 * are stored, so the page never fills up with empty boxes.
 */
export function LoreLayout(props: EntryProps) {
  const { doc, entity, type, connections } = props
  const { perform } = useActions()
  const store = useWorkspaceStore()
  const [focusId, setFocusId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [ownQuestion, setOwnQuestion] = useState('')

  const kindField = fieldByKey(entity, 'loreKind')
  const kind = (
    typeof kindField?.value === 'string' && kindField.value ? kindField.value : undefined
  ) as LoreKind | undefined
  const rules = fieldByKey(entity, 'body')
  // Only real answers show as cards. An empty answer field (e.g. carried over
  // from an older version) waits in the questions list like any other question,
  // until you open it.
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set())
  const others = entity.fields.filter((f) => f.key !== 'loreKind' && f.key !== 'body')
  const answers = others.filter((f) => revealed.has(f.id) || !isEmptyField(doc, entity, f))
  const emptyFields = others.filter((f) => !answers.includes(f))
  const present = new Set(others.map((f) => f.label.toLowerCase()))
  const open: Array<{ key: string; question: string; start: () => void }> = [
    ...emptyFields.map((f) => ({
      key: f.id,
      question: promptFor(kind, f.label)?.question ?? f.label,
      start: () => reveal(f.id),
    })),
    ...(kind ? LORE_PROMPTS[kind] : [])
      .filter((p) => !present.has(p.label.toLowerCase()))
      .map((p) => ({ key: p.label, question: p.question, start: () => answer(p.label) })),
  ]
  const visibleOpen = showAll ? open : open.slice(0, SHOW_QUESTIONS)

  function reveal(id: string) {
    setRevealed((r) => new Set(r).add(id))
    setFocusId(id)
  }

  // Put the cursor in an answer that was just started.
  useEffect(() => {
    if (!focusId) return
    document
      .querySelector<HTMLElement>(`#answer-${focusId} textarea, #answer-${focusId} input`)
      ?.focus()
    setFocusId(null)
  }, [focusId])

  function setKind(next: LoreKind) {
    perform(`Kind: ${next}`, (ctx, d) => setFieldByKey(d!, entity.id, KIND_DEF, next, ctx))
  }

  function answer(label: string) {
    const r = perform('Answer a question', (ctx, d) =>
      addField(d!, entity.id, { label, kind: 'longText' }, ctx),
    )
    if (r) reveal(r.field.id)
  }

  function removeAnswer(field: Field) {
    perform('Remove answer', (ctx, d) => removeField(d!, entity.id, field.id, ctx))
    toast(`Removed “${field.label}”`, {
      action: { label: 'Undo', run: () => store.getState().undo() },
    })
  }

  return (
    <div className={styles.twoCol}>
      <div className={`${styles.main} ${styles.sheet}`}>
        <div className={styles.loreTop}>
          <Eyebrow type={type} />
          {kind && (
            <select
              className={styles.kindSelect}
              value={kind}
              aria-label="Kind of lore"
              onChange={(e) => setKind(e.target.value as LoreKind)}
            >
              {LORE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          )}
        </div>
        <TitleEditor {...props} />
        <SummaryEditor {...props} placeholder="In one line, what is it?" />
        <TagsEditor entity={entity} />

        {!kind ? (
          <section className={styles.kindPicker} aria-labelledby={`kind-${entity.id}`}>
            <h2 id={`kind-${entity.id}`}>What kind of lore is this?</h2>
            <p className={styles.muted}>We’ll suggest good questions to help you build it out.</p>
            <div className={styles.kindChoices}>
              {LORE_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={styles.kindChoice}
                  onClick={() => setKind(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            {kind === 'Magic or technology' && (
              <section className={styles.loreRules} aria-label="Rules">
                <h2 className={styles.loreHeading}>The rules</h2>
                <p className={styles.muted}>
                  One rule per line. Tab to add exceptions under a rule.
                </p>
                <OutlineField
                  entity={entity}
                  field={rules}
                  label="Rules"
                  numbered
                  placeholder="Magic always takes something in return…"
                />
              </section>
            )}

            {answers.length > 0 && (
              <div className={styles.answers}>
                {answers.map((field) => {
                  const prompt = promptFor(kind, field.label)
                  const labelId = `q-${field.id}`
                  return (
                    <section key={field.id} id={`answer-${field.id}`} className={styles.answer}>
                      <header className={styles.answerHeader}>
                        <h3 id={labelId}>{prompt?.question ?? field.label}</h3>
                        <Menu
                          trigger={
                            <button
                              type="button"
                              className={styles.answerMenu}
                              aria-label={`Options for ${field.label}`}
                            >
                              <Ellipsis size={14} />
                            </button>
                          }
                          items={[
                            {
                              label: 'Remove answer',
                              icon: Trash2,
                              danger: true,
                              onSelect: () => removeAnswer(field),
                            },
                          ]}
                        />
                      </header>
                      <FieldEditor doc={doc} entity={entity} field={field} labelId={labelId} />
                    </section>
                  )
                })}
              </div>
            )}

            <section className={styles.questions} aria-labelledby={`qs-${entity.id}`}>
              <h2 id={`qs-${entity.id}`} className={styles.loreHeading}>
                {answers.length === 0 ? 'Start with a question' : 'Questions to explore'}
              </h2>
              <ul className={styles.questionList}>
                {visibleOpen.map((p) => (
                  <li key={p.key}>
                    <button type="button" className={styles.question} onClick={p.start}>
                      <Plus size={14} aria-hidden="true" />
                      {p.question}
                    </button>
                  </li>
                ))}
                {!showAll && open.length > SHOW_QUESTIONS && (
                  <li>
                    <button
                      type="button"
                      className={styles.moreQuestions}
                      onClick={() => setShowAll(true)}
                    >
                      {open.length - SHOW_QUESTIONS} more questions
                    </button>
                  </li>
                )}
                <li className={styles.ownQuestion}>
                  <Plus size={14} aria-hidden="true" />
                  <input
                    value={ownQuestion}
                    onChange={(e) => setOwnQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && ownQuestion.trim()) {
                        e.preventDefault()
                        answer(ownQuestion.trim())
                        setOwnQuestion('')
                      }
                    }}
                    placeholder="Ask your own question and press Enter"
                    aria-label="Ask your own question"
                  />
                </li>
              </ul>
            </section>
          </>
        )}
      </div>
      <aside className={styles.aside}>
        <ConnectionsCard doc={doc} connections={connections} mentions={props.mentions} />
        <AboutCard doc={doc} entity={entity} type={type} />
      </aside>
    </div>
  )
}
