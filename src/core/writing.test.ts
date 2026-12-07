import { describe, expect, it } from 'vitest'
import { applyPatches, type SpaceDoc } from './doc'
import { exportSpace, importFile } from './exchange'
import { sequentialIds } from './ids'
import type { RichContent } from './model/types'
import { createProject } from './ops'
import type { Patch } from './patch'
import {
  contentImageIds,
  countCharacters,
  countWords,
  fromPlainText,
  headingsOf,
  mapContent,
  toPlainText,
} from './richText'
import { testSpace } from './testing'
import {
  childrenOf,
  createDocument,
  duplicateDocument,
  isScript,
  makeRevision,
  moveDocument,
  projectWords,
  purgeDocument,
  restoreDocumentTree,
  restoreDocument,
  setContent,
  settingsOf,
  trashDocument,
  updateDocument,
  WRITING_KINDS,
} from './writing'

function setup() {
  const t = testSpace('story')
  let doc: SpaceDoc = t.doc
  const apply = <R extends { patches: Patch[] } | Patch[]>(r: R): R => {
    doc = applyPatches(doc, Array.isArray(r) ? r : r.patches)
    return r
  }
  return { ...t, doc: () => doc, apply }
}

const body = (...paras: string[]): RichContent => ({
  type: 'doc',
  content: paras.map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
})

describe('rich text (D67)', () => {
  it('counts words and characters, and reads as plain text', () => {
    const c: RichContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Chapter One' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'It was a dark — and stormy — night' },
            { type: 'footnote', content: [{ type: 'text', text: 'not counted' }] },
          ],
        },
      ],
    }
    expect(toPlainText(c)).toBe('Chapter One\nIt was a dark — and stormy — night')
    expect(countWords(c)).toBe(9)
    expect(countCharacters(body('ab c')).withoutSpaces).toBe(3)
    expect(headingsOf(c)).toEqual([{ level: 1, text: 'Chapter One', index: 0 }])
  })

  it('turns plain text into paragraphs', () => {
    expect(toPlainText(fromPlainText('One.\n\nTwo.\nThree.\n\n'))).toBe('One.\n\nTwo.\nThree.')
    expect(countWords(fromPlainText(''))).toBe(0)
  })

  it('finds and remaps pictures and mentions inside a body', () => {
    const c: RichContent = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { imageId: 'img1' } },
        { type: 'paragraph', content: [{ type: 'mention', attrs: { id: 'e1', label: 'Maren' } }] },
      ],
    }
    expect(contentImageIds(c)).toEqual(['img1'])
    const m = mapContent(c, (id) => `new-${id}`)
    expect(contentImageIds(m)).toEqual(['new-img1'])
    expect(m.content![1]!.content![0]!.attrs!.id).toBe('new-e1')
  })
})

describe('documents (D67)', () => {
  it('every kind starts with sensible settings and a starter body', () => {
    for (const k of WRITING_KINDS) {
      // Every kind starts blank, with a hint rather than words to delete.
      expect(countWords(k.starter())).toBe(0)
      expect(k.placeholder.length).toBeGreaterThan(5)
      expect(settingsOf({ kind: k.kind })).toMatchObject(k.settings)
    }
    expect(isScript('screenplay')).toBe(true)
    expect(settingsOf({ kind: 'screenplay', settings: { size: 14 } })).toMatchObject({
      font: 'courier',
      size: 14,
    })
  })

  it('creates standalone and project documents, saves words, and counts them', () => {
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Book', kind: 'novel' }, s.ctx)).project
    const { document: essay } = s.apply(
      createDocument(s.doc(), { title: 'On tides', kind: 'essay' }, s.ctx),
    )
    expect(essay).toMatchObject({ projectId: null, parentId: null, role: 'document', words: 0 })
    s.apply(setContent(s.doc(), essay.id, body('The sea comes in and goes out.'), s.ctx))
    expect(s.doc().documents[essay.id]!.words).toBe(7)
    const { document: ch } = s.apply(
      createDocument(s.doc(), { title: 'Ch 1', kind: 'novel', projectId: story.id }, s.ctx),
    )
    s.apply(setContent(s.doc(), ch.id, body('One two three'), s.ctx))
    expect(projectWords(s.doc(), story.id)).toBe(3)
    expect(projectWords(s.doc(), null)).toBe(7)
    s.apply(updateDocument(s.doc(), ch.id, { title: 'Chapter\n1', favorite: true }, s.ctx))
    expect(s.doc().documents[ch.id]).toMatchObject({ title: 'Chapter 1', favorite: true })
  })

  it('organises documents in folders: move, reorder, trash with contents, restore', () => {
    const s = setup()
    const make = (title: string, extra = {}) =>
      s.apply(createDocument(s.doc(), { title, kind: 'notes', ...extra }, s.ctx)).document
    const folder = make('Drafts', { role: 'folder' })
    const a = make('A')
    const b = make('B')
    s.apply(moveDocument(s.doc(), b.id, folder.id, 0, s.ctx))
    s.apply(moveDocument(s.doc(), a.id, folder.id, 0, s.ctx))
    expect(childrenOf(s.doc(), null, folder.id).map((d) => d.title)).toEqual(['A', 'B'])
    expect(childrenOf(s.doc(), null, null).map((d) => d.title)).toEqual(['Drafts'])
    expect(() => moveDocument(s.doc(), folder.id, folder.id, 0, s.ctx)).toThrow()
    s.apply(trashDocument(s.doc(), folder.id, s.ctx))
    expect(childrenOf(s.doc(), null, null)).toHaveLength(0)
    expect(s.doc().documents[a.id]!.deletedAt).toBeDefined()
    // A document restored on its own goes back to the top when its folder is still in the trash.
    s.apply(restoreDocument(s.doc(), a.id, s.ctx))
    expect(s.doc().documents[a.id]).toMatchObject({ parentId: null })
    expect(s.doc().documents[a.id]!.deletedAt).toBeUndefined()
  })

  it('duplicates a folder with its contents, and keeps versions', () => {
    const s = setup()
    const folder = s.apply(
      createDocument(s.doc(), { title: 'Part One', kind: 'novel', role: 'folder' }, s.ctx),
    ).document
    const ch = s.apply(
      createDocument(s.doc(), { title: 'Ch', kind: 'novel', parentId: folder.id }, s.ctx),
    ).document
    const { document: copy } = s.apply(duplicateDocument(s.doc(), folder.id, s.ctx))
    expect(copy.title).toBe('Part One copy')
    const inner = childrenOf(s.doc(), null, copy.id)
    expect(inner.map((d) => d.title)).toEqual(['Ch'])
    expect(inner[0]!.id).not.toBe(ch.id)
    const rev = makeRevision(s.doc().documents[ch.id]!, s.ctx, { label: 'First go' })
    expect(rev).toMatchObject({ documentId: ch.id, label: 'First go', words: 0 })
  })

  it('travels in backups with fresh ids, its pictures and links intact', () => {
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Book', kind: 'novel' }, s.ctx)).project
    const folder = s.apply(
      createDocument(
        s.doc(),
        { title: 'Part', kind: 'novel', role: 'folder', projectId: story.id },
        s.ctx,
      ),
    ).document
    const { document } = s.apply(
      createDocument(
        s.doc(),
        {
          title: 'Ch',
          kind: 'novel',
          projectId: story.id,
          parentId: folder.id,
          planNodeId: 'scene-1',
          content: { type: 'doc', content: [{ type: 'image', attrs: { imageId: 'img1' } }] },
        },
        s.ctx,
      ),
    )
    const bytes = exportSpace(s.doc(), [
      {
        id: 'img1',
        spaceId: s.doc().space.id,
        mime: 'image/png',
        data: new ArrayBuffer(4),
        width: 1,
        height: 1,
        createdAt: 0,
      },
    ])
    const [space] = importFile(bytes, sequentialIds('n'))
    const copy = space!.documents.find((d) => d.title === 'Ch')!
    const part = space!.documents.find((d) => d.title === 'Part')!
    expect(copy.id).not.toBe(document.id)
    expect(copy.parentId).toBe(part.id)
    expect(copy.projectId).toBe(space!.projects[0]!.id)
    expect(copy.planNodeId).toBe('scene-1')
    expect(contentImageIds(copy.content!)).toEqual([space!.images[0]!.id])
  })

  it('a trashed folder comes back whole from the Trash, or goes for good', () => {
    const s = setup()
    const folder = s.apply(
      createDocument(s.doc(), { title: 'Part', kind: 'novel', role: 'folder' }, s.ctx),
    ).document
    const inside = s.apply(
      createDocument(s.doc(), { title: 'Ch', kind: 'novel', parentId: folder.id }, s.ctx),
    ).document
    s.apply(trashDocument(s.doc(), folder.id, s.ctx))
    s.apply(restoreDocumentTree(s.doc(), folder.id, s.ctx))
    expect(childrenOf(s.doc(), null, folder.id).map((d) => d.id)).toEqual([inside.id])
    s.apply(trashDocument(s.doc(), folder.id, s.ctx))
    s.apply(purgeDocument(s.doc(), folder.id))
    expect(s.doc().documents[folder.id]).toBeUndefined()
    expect(s.doc().documents[inside.id]).toBeUndefined()
  })
})

describe('organising writing (D68)', () => {
  it('moves a folder with its contents into a project, and refuses folders inside themselves', async () => {
    const { moveDocumentTo, foldersIn, folderTrail } = await import('./writing')
    const s = setup()
    const story = s.apply(createProject(s.doc(), { title: 'Book', kind: 'novel' }, s.ctx)).project
    const folder = s.apply(
      createDocument(s.doc(), { title: 'Drafts', kind: 'notes', role: 'folder' }, s.ctx),
    ).document
    const inner = s.apply(
      createDocument(
        s.doc(),
        { title: 'Inner', kind: 'notes', role: 'folder', parentId: folder.id },
        s.ctx,
      ),
    ).document
    const page = s.apply(
      createDocument(s.doc(), { title: 'Page', kind: 'notes', parentId: inner.id }, s.ctx),
    ).document
    expect(foldersIn(s.doc(), null).map((f) => f.path)).toEqual(['Drafts', 'Drafts › Inner'])
    expect(folderTrail(s.doc(), inner.id).map((f) => f.title)).toEqual(['Drafts', 'Inner'])
    expect(() =>
      moveDocumentTo(s.doc(), folder.id, { projectId: null, parentId: inner.id }, s.ctx),
    ).toThrow()
    s.apply(moveDocumentTo(s.doc(), folder.id, { projectId: story.id, parentId: null }, s.ctx))
    expect(s.doc().documents[page.id]).toMatchObject({ projectId: story.id, parentId: inner.id })
    expect(childrenOf(s.doc(), story.id, null).map((d) => d.title)).toEqual(['Drafts'])
  })

  it('starts a document with the page set up as chosen (D71)', () => {
    const s = setup()
    const { document: d } = s.apply(
      createDocument(
        s.doc(),
        {
          title: 'Essay',
          kind: 'essay',
          settings: { page: 'a4', font: 'garamond', view: 'page' },
        },
        s.ctx,
      ),
    )
    expect(d.settings).toEqual({ page: 'a4', font: 'garamond', view: 'page' })
    // The rest still comes from the kind.
    expect(settingsOf(d)).toMatchObject({
      page: 'a4',
      font: 'garamond',
      lineHeight: 2,
      width: 'reading',
    })
  })

  it('saves a template and starts new documents from it', async () => {
    const { saveAsTemplate, createFromTemplate } = await import('./writing')
    const s = setup()
    const { document: letter } = s.apply(
      createDocument(
        s.doc(),
        { title: 'Cover letter', kind: 'business', content: body('Dear …') },
        s.ctx,
      ),
    )
    s.apply(
      updateDocument(s.doc(), letter.id, { tags: ['letters'], settings: { size: 14 } }, s.ctx),
    )
    const { document: t } = s.apply(saveAsTemplate(s.doc(), letter.id, s.ctx))
    expect(t).toMatchObject({ template: true, title: 'Cover letter', projectId: null })
    const { document: made } = s.apply(
      createFromTemplate(s.doc(), t.id, { title: 'Letter to the gallery' }, s.ctx),
    )
    expect(made).toMatchObject({ kind: 'business', tags: ['letters'], settings: { size: 14 } })
    expect(made.template).toBeUndefined()
    expect(toPlainText(made.content)).toBe('Dear …')
  })

  it('searches titles, tags and words, with the passage that matched', async () => {
    const { searchDocuments, tagsInUse } = await import('./writing')
    const s = setup()
    const a = s.apply(
      createDocument(
        s.doc(),
        { title: 'Harbour', kind: 'notes', content: body('Boats at dawn.') },
        s.ctx,
      ),
    ).document
    const b = s.apply(
      createDocument(
        s.doc(),
        { title: 'Notes', kind: 'notes', content: body('We walked down to the harbour wall.') },
        s.ctx,
      ),
    ).document
    s.apply(updateDocument(s.doc(), b.id, { tags: ['sea', 'walks'] }, s.ctx))
    s.apply(updateDocument(s.doc(), a.id, { tags: ['sea'] }, s.ctx))
    const docs = [s.doc().documents[a.id]!, s.doc().documents[b.id]!]
    const r = searchDocuments(docs, 'harbour')
    expect(r.map((x) => x.document.title)).toEqual(['Harbour', 'Notes'])
    expect(r[1]!.snippet).toContain('harbour wall')
    expect(searchDocuments(docs, 'walks').map((x) => x.document.title)).toEqual(['Notes'])
    expect(tagsInUse(docs)).toEqual([
      { tag: 'sea', count: 2 },
      { tag: 'walks', count: 1 },
    ])
  })
})

describe('changing kind (D70)', () => {
  it('turns prose into script lines and back, as one change', async () => {
    const { changeKind } = await import('./writing')
    const s = setup()
    const { document } = s.apply(
      createDocument(
        s.doc(),
        {
          title: 'Mill',
          kind: 'short-story',
          content: {
            type: 'doc',
            content: [
              {
                type: 'heading',
                attrs: { level: 2 },
                content: [{ type: 'text', text: 'The mill' }],
              },
              { type: 'paragraph', content: [{ type: 'text', text: 'Rain on the wheel.' }] },
            ],
          },
        },
        s.ctx,
      ),
    )
    s.apply(changeKind(s.doc(), document.id, 'screenplay', s.ctx))
    const script = s.doc().documents[document.id]!
    expect(script.kind).toBe('screenplay')
    expect(script.content!.content!.map((n) => n.type)).toEqual(['sceneHeading', 'action'])
    // Within the same family (prose to prose), the words are left alone.
    s.apply(changeKind(s.doc(), document.id, 'tv', s.ctx))
    expect(s.doc().documents[document.id]!.content).toEqual(script.content)
    s.apply(changeKind(s.doc(), document.id, 'essay', s.ctx))
    expect(s.doc().documents[document.id]!.content!.content!.map((n) => n.type)).toEqual([
      'heading',
      'paragraph',
    ])
  })
})
