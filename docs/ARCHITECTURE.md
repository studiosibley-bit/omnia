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

## Roadmap — bringing it home

Principle: **vertical slices.** Each slice ends with something a real person would use, fully
working, tested and polished, before the next begins. See docs/ENTRY-TYPES.md for each type's job.

### Done

Foundation (data, storage, undo, autosave, migrations) · spaces library · entries with fields and
links · one purpose-built page per type · Workflowy-style outliner · ⌘K palette · dashboard ·
images · 11-type lineup with Lore.

### Stage 1 — finish the encyclopedia ✅ (2026-11-28)

| #    | Slice                                                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| A ✅ | **Connecting everywhere:** @-mentions in bullets and long text; "Mentioned in" on every entry; one-step relationships on Characters and Groups |
| B ✅ | **Task "Today":** Today / Upcoming / Overdue, natural due dates ("tomorrow", "fri")                                                            |
| C ✅ | **Person conversation log**                                                                                                                    |
| D ✅ | **Group roster;** Character "appears in"                                                                                                       |
| E ✅ | **Source quotes · Topic hub**                                                                                                                  |
| F ✅ | **Safety net:** trash for entries, export/import (`.storyworld`), automatic backups and reminders                                              |
| G ✅ | **Projects inside a space** (two stories sharing one cast) and a simple type editor ("works like…")                                            |
| H ✅ | **First run:** a sample space, empty states, keyboard help                                                                                     |

### Stage 2 — mind maps ✅ (2026-11-29, D33)

Maps in every space (sidebar → Maps), each chosen once as **Branches from a centre** (keyboard-grown,
self-arranging) or **Whiteboard** (cards anywhere). Cards are words or entries (via "@" or "Add
entry"); "Make it an entry" promotes a card. A line between two entries is a real relationship;
other lines stay on the map. Fold branches, colour cards, duplicate maps, trash/restore, and maps
travel in `.storyworld` files. Built on React Flow (loaded only when a map opens).

Not yet: pictures on plain cards, frames/groups on whiteboards, drag-to-reorder siblings with the
mouse (the keyboard does it), and fitting very large maps for printing.

### Stage 3 — story planner ✅ (2026-11-29, D34)

On each story's page: pick a structure (Three acts, Hero's Journey, Save the Cat, Kishōtenketsu,
Blank), then plan in an **Outline** you type (acts → beats/chapters → scenes → notes) or on a
**Board** of scene cards — the same plan, so edits in one show in the other. A scene's details
(progress, summary, point of view, place, cast, threads, clues, turning points) open beside either.
**Arcs**, **Threads** and **Clues** tabs; premise and synopsis under **Overview**; **versions** to
try alternatives. Characters and places list the scenes they're in.

Not yet: Seven-point and five-act structures, custom saved structures, word-count targets, and
printing/exporting the outline.

### Stage 4 — timelines & relationship maps

Story and world timelines with custom calendars; events placed and dragged in time; a whole-space
relationship web.

### After Stage 4 — consistency pass (requested 2026-11-29)

Before Stages 5–6, go through every screen and make the same things work the same way everywhere:
adding (fields, entries, cards, scenes), renaming, removing with undo, menus, empty states,
pickers and wording. Collect the differences first, agree the rules, then apply them.

### Stage 5 — storyboards

Per-scene shot boards: frames, shot type, camera, movement, mood, notes; contact-sheet view.

### Stage 6 — writing room

Manuscript per scene with focus mode, drafts and revisions, word counts and goals, export to
Markdown and DOCX.

### Ship it

Tauri desktop app for Mac and Windows; installers built on GitHub Actions; self-signed auto-updates
via GitHub Releases; a short illustrated install guide (unsigned builds, D2); privacy note.
