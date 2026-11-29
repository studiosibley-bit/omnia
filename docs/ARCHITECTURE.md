# Architecture

Story Studio is a local-first creative studio: an encyclopedia, mind maps, an outliner, story
planning, timelines, storyboards and a manuscript editor — all lenses over **one graph** of
entities and links stored on the user's computer.

See [DECISIONS.md](DECISIONS.md) for the reasoning behind each choice.

## Layers

```
┌──────────────────────────────────────────────────────────┐
│ features/   Encyclopedia · Maps · Outliner · Story · …    │  React. Each workspace has its own look.
├──────────────────────────────────────────────────────────┤
│ ui/         Design-system components                      │  Buttons, menus, field editors.
├──────────────────────────────────────────────────────────┤
│ state/      Zustand stores                                │  In-memory universe + UI state.
├──────────────────────────────────────────────────────────┤
│ core/       Model · operations (undo) · graph · search ·  │  Pure TypeScript. No React.
│             import/export · migrations                    │  Most tests live here.
├──────────────────────────────────────────────────────────┤
│ storage/    StorageAdapter interface                      │  IndexedDB now; files/SQLite/cloud
│             ├─ indexeddb/   ├─ memory/ (tests)            │  later without touching features.
└──────────────────────────────────────────────────────────┘
```

**Rules**

1. Features never talk to storage directly. They call operations in `core/ops`.
2. Operations are the only thing that changes data. Each one is undoable and is persisted by the
   storage adapter.
3. `core/` never imports React, so the data rules can be tested in isolation and reused (e.g. a
   future sync server).
4. Components use design tokens (`styles/tokens.css`), never raw colours.

## Data flow

```
user action → operation → in-memory store updates (UI re-renders instantly)
                       → storage adapter writes (autosave indicator)
                       → undo stack records the inverse
```

On opening a universe: storage → migrations (if the saved schema is older) → in-memory store.

## Folder structure

```
docs/                 ARCHITECTURE.md, DECISIONS.md
src/
  app/                App shell, routing, theme, command palette
  core/               Pure TypeScript data layer
    model/types.ts    Every record type
    ops.ts            Operations (the only way data changes)
    patch.ts          Before/after patches → undo, redo, storage writes
    history.ts        Undo/redo stack with typing coalescing
    doc.ts            In-memory space + queries
    graph.ts          Backlinks / connections (derived, never stored)
    presets.ts        Starting entry types per kind of space (with layouts & views)
    fields.ts         Lookups by field role (done, partOf, project…), hierarchy, progress
    migrations.ts     Pure upgrade functions for older saved data
  storage/            Adapter interface; memory (tests) + IndexedDB (app); migrations
  state/              Workspace store: applies patches, history, autosave
  ui/                 Shared design-system components (Panel, ImageSlot, Button, Dialog…)
  features/
    specimen/         Design system + profile mock (dev builds only)
    library/          Spaces: create, rename, trash, restore
    space/            Space layout (loads the space) + overview
    palette/          ⌘K search, jump and create
    entries/          Entry list page + views/, entry page + layouts/ (one tool per type), parts, field editors, picker
    encyclopedia/     Entity pages, types, fields (Stage 1)
    maps/             Mind-map canvas (Stage 2)
    outliner/         Nested outliner (Stage 2b, proposed)
  styles/             tokens.css, base.css
  test/               Test setup
tests/e2e/            Playwright acceptance flows (Stage 1+)
src-tauri/            Desktop wrapper (added when we package)
```

## Commands

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `npm run dev`    | Run the app in a browser at localhost:5173    |
| `npm test`       | Run all unit and component tests              |
| `npm run check`  | Typecheck + lint + tests (run before commits) |
| `npm run build`  | Production build                              |
| `npm run format` | Auto-format all files                         |

## Roadmap

| Stage | Scope                                                                                         | Status  |
| ----- | --------------------------------------------------------------------------------------------- | ------- |
| 0     | Tooling, tests, tokens, themes, specimen, docs                                                | ✅ Done |
| 1     | Storage, schema, spaces/projects, entities, fields, links, search, ⌘K, export/import, backups | Next    |
| 2     | Mind-map canvas                                                                               |         |
| 2b    | Outliner (proposed — see D11)                                                                 |         |
| 3     | Story planner                                                                                 |         |
| 4     | Timelines + relationship maps                                                                 |         |
| 5     | Storyboards                                                                                   |         |
| 6     | Writing environment                                                                           |         |

Stages 1 + 2 (+ 2b) form the first version worth putting in front of real users.

### Stage 1 progress

| Step | What                                                                                                                                             | Status |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 1.1  | Data model, IDs, presets, operations, undo/redo, backlinks                                                                                       | ✅     |
| 1.2  | Storage adapters (memory + IndexedDB), schema versioning, migrations                                                                             | ✅     |
| 1.3  | App shell, library: create / rename / trash / restore / purge spaces                                                                             | ✅     |
| 1.4  | Entity pages: create entries, edit fields, add/remove/reorder fields                                                                             | ✅     |
| 1.5  | Each type gets its own page & list: Character sheet, Project/Task checklist, nested Places; fixed lists (gallery, checklist, board, tree…)       | ✅     |
| 1.6  | Outliner (Workflowy-style) → Notes everywhere, Ideas (+ "Turn into a project"), Rules & Systems                                                  | ✅     |
| 1.6b | Smoothness pass: ⌘K palette, inline add everywhere, calmer entry pages                                                                           | ✅     |
| 1.6c | Visual redesign: Inter, spacing system, panels, space dashboard, image uploads                                                                   | ✅     |
| 1.7  | Rich text + @-mentions; Culture & Religion guided prompts; Species stat block; Person conversation log; Source quotes; Topic hub; "open in maps" | Next   |
| 1.8  | Links panel (any link with a kind; prevents "part of" loops) → Organization roster, Object ownership history                                     |        |
| 1.9  | Images (portraits, covers) → Location maps with pins                                                                                             |        |
| 1.10 | Search + command palette (⌘K) + quick create                                                                                                     |        |
| 1.11 | Trash for entries, type editor ("works like…"), projects inside a space                                                                          |        |
| 1.12 | Export/import, snapshots, backup reminders                                                                                                       |        |
| 1.13 | Onboarding sample space, empty states                                                                                                            |        |
| 1.14 | Accessibility & polish pass, end-to-end tests                                                                                                    |        |
