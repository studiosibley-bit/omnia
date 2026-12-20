# Decisions

A running log of key choices and why. Newest at the bottom. If a decision is reversed, add a new
entry rather than editing the old one.

---

### D1 — Desktop app first, built as a web app inside (2026-11-28)

**Choice:** Ship as a desktop app using **Tauri**. The UI is a normal React web app, so it also runs
in a browser for development and a possible demo.

**Why:** Browser storage isn't safe enough for years of writing (Safari can delete a site's data
after ~7 days unused; other browsers clear it under disk pressure or with "clear browsing data").
Inside a desktop app, storage lives in the app's own folder and isn't cleared by the OS. Tauri
downloads are ~10 MB vs ~100 MB for Electron.

**Tradeoff:** Tauri uses the system web engine (WebKit on Mac, WebView2 on Windows), so we must test
both. Electron remains a fallback.

### D2 — Free app, zero budget (2026-11-28)

**Choice:** The app is free. No paid services, certificates, or licences.

**Consequences:**

- **No paid code signing.** Mac users will see "unidentified developer" on first launch; Windows
  SmartScreen will warn once. We'll ship a short illustrated install guide (right-click → Open on
  Mac; "More info → Run anyway" on Windows). Fine for family and early users; revisit if it grows.
- **Hosting & updates:** GitHub Releases (free). Tauri's updater uses keys we generate ourselves
  (free) — this is separate from OS code signing.
- **Windows builds:** built on GitHub Actions (free), since Windows apps can't easily be built on a
  Mac.
- **No payments, licence keys, or EULA needed.** A short privacy note is still worthwhile ("nothing
  leaves your computer; the app checks GitHub for updates").

### D3 — Platforms: Mac and Windows at launch (2026-11-28)

Linux is close to free with Tauri and can be added later.

### D4 — Core stack (2026-11-28)

TypeScript, React, Vite. Dexie (IndexedDB) behind a storage adapter. Zustand for state. React Flow
for the canvas. TipTap for rich text. Plain CSS + CSS modules + design tokens (no Tailwind).
Vitest + Testing Library for tests; Playwright for end-to-end flows (added in Stage 1).

Approved small dependencies: Radix UI primitives, cmdk, MiniSearch, ulid, fflate, zod, React Router.

**Why React Flow over a custom canvas or tldraw:** each node is a real React component (rich text,
images, live entity previews); MIT licence; grouping, custom edges and viewport culling built in.
tldraw requires a paid licence for distributed products. Custom canvas = months before parity.
Honest limit: smooth up to a few thousand nodes per map, not "unlimited".

### D5 — Storage: IndexedDB + automatic file backups (2026-11-28)

IndexedDB (via Dexie) inside the app, **plus** automatic rolling backups as `.storyworld` files
(zip of JSON + images) in a visible folder. A SQLite or folder-of-files adapter is deferred until
needed; the adapter interface keeps that door open.

### D6 — Each open universe is held in memory (2026-11-28)

Load a universe's entities and links into memory, write every change through to storage. Manuscript
text and images load lazily. Makes backlinks, search and graphs instant and simple. A very large
universe (10k entities, 50k links) is only a few MB.

### D7 — All changes go through an operation layer (2026-11-28)

Every mutation (`createEntity`, `updateField`, `addLink`, …) is an operation. This gives undo/redo,
autosave and a change log that future sync could build on.

### D8 — Data model refinements (approved 2026-11-28)

1. Anything a user might link to is an **Entity** — including scenes, chapters and timeline events.
   Positional records (map nodes, panels, beat order) are not.
2. Relationships are stored **once**, as Links. Scene participants and entity-reference fields are
   Links, never duplicated arrays.
3. Every project lives in a universe (a standalone project gets a quiet one of its own).
4. Fictional dates are stored as a sortable number plus a calendar that formats it.
5. "Versioning" in Stage 1 means whole-universe snapshots (automatic daily + manual named).
6. IDs are ULIDs; every record has `createdAt`, `updatedAt`, optional `deletedAt`.

### D9 — Fonts bundled locally (2026-11-28)

All candidate fonts are SIL Open Font License, installed from npm (`@fontsource-variable/*`) so the
app works fully offline. Final pairing to be chosen from the specimen page.
Candidates — serif: Newsreader, Source Serif 4, Fraunces. Sans: Instrument Sans, Inter. _(Superseded by D12.)_

### D10 — Design tokens are tested (2026-11-28)

A unit test checks that light and dark themes define the same tokens and that key text/background
pairs meet WCAG contrast (body text ≥ 7:1, secondary ≥ 4.5:1). Changing a colour that breaks
readability fails the build.

### D11 — Not only for stories (2026-11-28) — _roadmap change proposed, awaiting approval_

The app must also serve general planning (Workflowy-style). Proposed response:

- **Neutral language for containers.** A "Universe" is presented as a **Space**, with starting
  presets: _Story world_, _Planning_, _Research / notes_. Story-specific UI only appears in story
  spaces.
- **Non-story entity presets:** Person, Place, Project, Task, Idea, Note, Source/Reference.
  Extra field types: checkbox, status, URL.
- **An Outliner workspace** (infinitely nested bullets, zoom into any bullet, collapse, fast
  keyboard editing, any bullet can be promoted to an entry). Proposed as **Stage 2b**, right after
  the mind map, because (a) it's the core experience for non-story use and (b) the Stage 3 story
  outline can reuse it rather than being built twice.

### D12 — Visual direction follows the user's visual spec (2026-11-28)

Replaces the warm "paper & oxblood" palette from Stage 0 and updates D9.

- **Dark-first.** New installs open in dark; light and System remain available. Dark is a cool
  charcoal (not pure black); light is a cool off-white.
- **Violet accent** with a split between `accent` (text/icons) and `accent-fill` (solid buttons) so
  both pass contrast. Seven **category colours** (violet, blue, teal, green, amber, orange, rose)
  for tags, canvas-node icons and status dots — all ≥ 4.5:1 on surfaces, enforced by tests.
- **Typography:** Cormorant Garamond for display (names, titles, canvas hero nodes), Newsreader for
  long-form reading, Inter for UI. EB Garamond kept as a display alternative on the specimen page.
  Fraunces, Source Serif 4 and Instrument Sans removed.
- **App shell:** left icon sidebar, top search bar with ⌘K hint, editorial entity profiles with
  relationship mini-graph and arc track.
- **Icons:** Lucide (`lucide-react`, ISC licence) — small, consistent line icons, imported one by
  one so only used icons ship.
- **Images:** the spec's look relies on photography. We never ship stock or generated imagery as
  user content; portraits and covers are user-supplied, with designed empty states until then.

### D13 — "Space" is the container name (2026-11-28)

The spec's "Universe" is called a **Space** everywhere (code and UI), with three kinds: _Story world_,
_Planning_, _Research & notes_. The kind only picks starting presets; nothing else is locked.

### D14 — Changes are recorded as before/after patches (2026-11-28)

Implements D7. Every operation returns patches (`{ table, id, before, after }`). From those alone we
get: undo (swap before/after), redo, autosave (write each `after`), and a future sync log. Rapid
edits to the same thing within 1.5 s merge into one undo step, so undo after typing a name restores
the whole name, not one letter.

- Undo history resets when you open a different space (it's per-space, per-session).
- ⌘Z / ⌘⇧Z (Ctrl+Z / Ctrl+Y on Windows) are app-level undo **except** while typing in a text field,
  where the field's own undo applies.
- Moving a space to the trash is instant and undoable; "Delete forever" asks first and cannot be
  undone.

### D15 — Autosave behaviour (2026-11-28)

Changes appear instantly and are written to storage ~0.4 s after the last edit, and immediately when
the window is hidden or closed. If a write fails, the unsaved changes are kept in memory, the top bar
shows "Not saved — retrying", and it retries every 3 s. The app refuses to start (with a clear
message) if storage can't be opened, rather than appearing to work without saving.

### D16 — Hash-based routes (2026-11-28)

URLs look like `#/space/…`. This works identically in a browser and inside the desktop app, where
there's no web server to handle real paths.

### D17 — Navigation shows only what exists (2026-11-28)

Unlike the visual spec's full sidebar, items appear only when their feature is built. Dead links
make an app feel broken; the sidebar will fill in as stages land.

### D18 — Entry editing model (2026-11-28)

- **Everything is edited in place.** Title, summary, tags and every field are always-editable
  surfaces that look like text until hovered or focused — no separate "edit mode".
- **Each entry owns its fields.** A new entry copies its type's fields; adding, renaming, removing or
  reordering a field on one entry never affects others (no rigid templates). Editing the _type's_
  default fields comes with the type editor in 1.9.
- **Titles are saved exactly as typed** and tidied (trimmed, never empty) when you leave the field,
  so typing a space between words never gets swallowed.
- **Dates are free text** ("3rd of Frostmoon, 412 AE"). For timeline ordering we store a sort key —
  for now the year-like number in the text. Custom calendars (Stage 4) will replace that parser.
- **Entry-link fields** (e.g. "Part of", "Leader") store their value as Links, so they appear in the
  Connections card of both entries automatically.
- **Search is predictable, not fuzzy.** Pickers match names by prefix / word / substring (accent- and
  case-insensitive). Fuzzy matching surfaced wrong results ("salt" → "Maren Ashvale").
- **Web links** only open `http`, `https` and `mailto` URLs.

### D19 — Layouts and list views (2026-11-28)

_Partly superseded by D20 — users no longer switch layouts or views._ Each entry type has a
**page layout** and a **list view**,
chosen by its preset and changeable per type (⋯ → Page layout…, and the view switcher on each
list). Both are undoable and never change content.

- Built now: Standard, **Profile**, **Checklist**, **Place** layouts; Gallery, Table, Checklist,
  Board, Documents, Tree and a simple Timeline view. Outline, Article, Reference and Moment layouts
  show as Standard until they're built (the picker says when).
- **Field keys** give fields a role (`done`, `partOf`, `project`, `status`…) independent of their
  label, so renaming "Part of" to "Located in" doesn't break the place hierarchy.
- Hierarchies, project progress and "who's here" are **derived from links**, never stored twice.
  Loops (A part of B part of A) are tolerated and displayed sensibly.
- Board: unsorted entries form the first column (an inbox); cards move by drag-and-drop or, for
  keyboard users, via a "Move to…" menu.
- **Database v2** migration upgrades existing data in place (verified on real saved data).

### D20 — One job per type; no layout or view options (2026-11-28)

Supersedes the switching part of D19. Feedback: "sometimes a million options isn't the most
useful thing." Each type now has **one purpose-built tool and one list**, fixed by its preset
(docs/ENTRY-TYPES.md). The layout picker and view switcher were removed before release.

- Notes in every kind of space — including Planning — are a Workflowy-style outliner (1.6).
- Type-specific tools still to build are scheduled in the roadmap, most-used first.
- Open: custom types will choose what they "work like" (proposed; decide at step 1.11).

### D21 — The outliner (2026-11-28)

Notes (in every space), Ideas and Rules are Workflowy-style outlines: you type straight onto
bullets, with no menus. Enter / Tab / Shift-Tab / Backspace behave like Workflowy; ⌘↑/↓ collapse,
⌘Enter marks done, clicking a bullet's dot zooms in (breadcrumb to zoom out), pasted lines become
bullets. ⌘Z inside the outline undoes structure (indent, delete…), not just letters.

- Stored as a nested tree in the entry's "body" field; every edit is an ordinary undoable patch.
- Rules show numbered bullets (1, 1.1, 2…). Ideas have "Turn into a project", which creates a linked
  project carrying the idea's bullets as its goal.
- **Database v3** converts existing note/idea/rule text into bullets line by line — no text lost.
- Bullet text is plain for now; formatting and @-mentions arrive with rich text in 1.7.
- A quiet line of keyboard tips sits under each outline, for discoverability.

### D22 — Smoothness pass (2026-11-28)

Feedback: "clunky" — specifically too many clicks to add things, heavy entry pages, and hard to
get around.

- **⌘K palette** (also the "Search or jump…" button): jump to any entry (notes are searched inside
  their bullets), any list, or another space; type a new name and "Create “…” as Character". The
  best match is always pre-selected so Enter does the obvious thing; "create" offers only the four
  types you use most.
- **Fewer clicks to add:** every list has an inline "type a name, press Enter" row (you stay on the
  list); empty lists invite you to name the first one; each sidebar type has a hover **+**; entry-link
  pickers can **create** the entry they point to, choosing a sensible type (Leader → Character,
  Headquarters → Location, Part of → same type).
- **Calmer entry pages:** empty fields fold into a faint row of "+ Field" chips — click one and it
  opens, focused. A newly added field opens immediately. Side cards lost their boxes; "About this
  entry" became a quiet one-line footer.
- The old top-bar filter is gone; long lists (6+) get their own small filter box.

### D23 — Visual redesign: Inter, one spacing system, panels, dashboard, images (2026-11-28)

Feedback: the look was "sloppy", with inconsistent spacing. Decisions (asked and answered first):

- **One font: Inter** for everything (supersedes the serif choices in D9/D12). Compact type scale:
  12 / 13 / 14 (body) / 16 / 18 / 22 / 28 (page titles) / 36 (banners).
- **Strict spacing system** on a 4px grid: 8 inside controls, 16 inside and between panels,
  24 page gutters. Controls are 32px (28px small); sidebar and list rows are 36px.
- **Panels everywhere.** One `Panel` component (raised surface, header row with optional
  "View all →", 16px padding) used by the dashboard and entry pages; an entry's main column sits on
  the same surface.
- **Dashboard home per space** (compact, like the reference): cover banner with welcome and quick
  actions, Quick create (most-used types), Collections as cover cards, Recent activity, then "Up next"
  tasks (planning) or the cast (stories), and recent Notes.
- **Images moved earlier** (from 1.9): space covers, entry portraits/covers, picture-led gallery
  cards. Uploads are shrunk on the way in (covers ≤ 1800 px, portraits ≤ 900 px, WebP) and stored
  apart from the data (database v4 `images` table, as ArrayBuffers for reliability). With no image,
  a tinted cover in the type's colour is shown. SVG is refused (it can carry scripts).
- Known gap: removing a picture leaves its bytes stored (so undo can bring it back); a cleanup of
  unused pictures will come with export/backups.

### D24 — Fewer, better types (2026-11-28)

Honest review: most of the 17 types were the same form with different labels. Now 11 types, each
built around the question it answers (docs/ENTRY-TYPES.md to be updated):
Story — Character, Location, Group (was Organization), **Lore** (merges Culture, Religion, Species,
Rule/System, Object), Event, Note. Planning — Task, Project, Note, Person, Idea. Research — Note,
Source, Topic.

- **Lore** asks guided questions by kind; only answers are stored; you can add your own questions;
  Magic/technology gets numbered rules.
- **Database v5** moves existing entries into Lore (all fields kept, kind recorded), retires old
  types (soft-delete), renames Organization → Group, removes thin duplicates only when empty.
- Next: build the remaining types vertically, each great end-to-end — connecting things
  (@-mentions, easy relationships) first, then Task "Today", Person log, Character, Event timeline.

### D25 — Connecting everywhere: @-mentions and one-step relationships (2026-11-28)

- **@-mentions** work in bullets, long-text fields, Lore answers and summaries. Typing "@" suggests
  entries (best match pre-selected) or "Create “…” as …". Mentions show as tinted chips with the
  entry's **current** name (renames update everywhere); ⌘/Ctrl-click opens one.
- Stored as `@[Label](id)` inside ordinary text. The text box is still a plain `<textarea>`; chips
  are drawn by a mirror layer behind it, so typing, IME, spell-check and the outliner's keyboard
  handling are unchanged. (A full rich-text editor was considered and deferred: it would have meant
  rebuilding the outliner and its tests for little extra benefit right now.)
- **"Mentioned in"** is derived (never stored) and shown on every entry's Connections panel and on
  profiles.
- **Add relationship** on Characters and Groups: who (or create them), then how (chips: friend,
  sibling, rival, mentor of, member of…). Mutual kinds (friend, sibling, rival…) are undirected so
  both entries read them the same way.

### D26 — Tasks: natural due dates and "what's on today" (2026-11-28)

- Task lists are grouped **Overdue / Today / This week / Later / No date**, nothing to configure.
- Typing "Call Mum tomorrow" in the add box creates "Call Mum" due tomorrow. Understood: today,
  tomorrow, weekday names (next occurrence), "next week", "in 3 days", "14 March", "2027-03-14",
  "3/4". "3/4" is March 4 for US English and 3 April elsewhere. If nothing matches, the whole
  text is the title.
- Planning and research spaces use **real calendar dates** (stored as a day number plus ISO date
  in the same `{sort,label}` shape as story dates); story spaces keep free-text fictional dates.

### D27 — Person: a conversation log (2026-11-28)

- A Person page leads with **Conversations** (newest first, each dated automatically) and **Ask
  next time** (tick off when done). Both are outlines, so they work like Notes — @-mentions included.
- These are ordinary fields with roles (`log`, `followUps`), so renaming them is safe.

### D28 — Group roster and Character "appears in" (2026-11-28)

- A Group's **Members** are its "member of" links, with the role kept in the link's notes; the
  leader field shows as a badge. Adding a member is one step (pick or create, then the role).
- A Character lists the **events it appears in**, in date order, read from links (never stored).

### D29 — Source quotes and Topic hub (2026-11-28)

- **Source**: a citation line (author, year, link) plus **Quotes**, each with where it came from
  (page/time). Where a source is used shows automatically.
- **Topic**: a **hub** that gathers everything that links to it, mentions it, or is tagged with its
  name, plus sub-topics — so it stays current without upkeep.

### D30 — Stories inside a space, and your own types (2026-11-28)

- A story world can hold several **stories** (novel, series, film…). Characters, places and lore
  live in the shared world; an entry can "belong to" one story. Removing a story moves its entries
  back to the shared world — nothing is deleted.
- **Entry types…** (space menu): rename, recolour, reorder, remove (only when empty), or **make your
  own type** by choosing what it _works like_. This resolves the open custom-type question with no
  layout options, in line with D20.

### D31 — Safety net (2026-11-28)

- **Trash** for entries (restore or delete forever) per space.
- **.storyworld** export/import: a zip with `manifest.json`, `space.json` and `images/`, validated
  with zod on the way in. Import always makes a **new copy** with fresh ids (mentions are rewritten
  too), so it can never overwrite anything. "Back up" saves every space in one file.
- **Snapshots**: one automatic snapshot per space per day when it's opened (14 kept) and manual ones
  (20 kept); restoring makes a copy next to the original.
- **Backup reminder** on the library after 7 days of edits without a backup; "Later" snoozes 3 days.
- fflate bumped to 0.8.3 (fixes a hang on malformed ZIP64 files in 0.8.2).

### D32 — First run (2026-11-28)

- The welcome screen offers the three space kinds, **Explore a sample world** ("The Tidelands": 13
  entries showing every tool, built through ordinary operations) and **Restore from a backup**.
- **Keyboard help** opens from "?", the top-bar keyboard button, or the command palette.
- Lists and previews show mentions as readable text ("@Maren"), never the stored code.

### D33 — Mind maps: two kinds, one graph (2026-11-29)

- **Where:** a **Maps** section in every space's sidebar (story, planning and research alike).
- **Two kinds, chosen once when a map is made** (like choosing a space's kind; no switching later):
  - **Branches from a centre** — keyboard-first like Notes: Tab grows a branch, Enter adds the next
    idea, typing replaces a card's words, arrows move around, ⌘↑/↓ fold. It lays itself out
    (first-level branches balance left/right; each gets its own colour). Drag a card onto another to
    move it there, or onto empty space to float it.
  - **Whiteboard** — double-click anywhere for a card; Tab adds a connected card; cards stay where
    they're put.
- **Cards are words or entries.** Type "@" on a card to make it an entry (or create one), or use
  "Add entry". "Make it an entry" turns a card's words into a new entry of a chosen type. Entry cards
  show the entry's current name, type icon and picture, and open its page. An entry appears at most
  once per map, and every entry page lists the maps it's on.
- **A line between two entries is always a real relationship** (the user's choice): it appears on
  both entries' pages, existing relationships show automatically when both entries are on a map, and
  removing the line removes the relationship (with undo). Mutual kinds (friend, rival, sibling…) have
  no arrow. Lines touching a plain card stay on the map. When a card becomes an entry, its lines to
  other entries become relationships. **Branches themselves are the map's outline, not
  relationships** — so brainstorming under a character doesn't fill their page with "related to".
- **New cards are "ghosts" until you type**, so an abandoned card never reaches the data or undo
  history. The main centre of a branches map can't be deleted (rename it instead).
- **Data:** three tables (`maps`, `mapNodes`, `mapEdges`; database v8), soft-deleted like
  everything else, included in `.storyworld` export/import (older files without maps still open).
- **Library:** React Flow (`@xyflow/react`, MIT), pinned to 12.12.1 — v13 was under two weeks old.
  Loaded only when a map is opened (~69 KB gzipped). Its small attribution badge is hidden (the
  MIT licence permits this; if the app ever becomes commercial, revisit their Pro terms).
- Deliberately left out for now (fewer options): card shapes, line styles, frames/groups, pictures
  on plain cards.

### D34 — Story planner: one plan, outline and board (2026-11-29)

- **Lives on each story's page.** A story starts with **Plan this story**: choose a structure once —
  Three acts, Hero's Journey, Save the Cat (15 beats), Kishōtenketsu or Blank. It lays out acts and
  beats with a one-line hint each (our own plain-language wording); everything is ordinary,
  editable lines.
- **One plan, two ways to work it (the user's choice, "as long as both work together"):**
  - **Outline** — the Notes outliner itself, so typing feels identical (Enter, Tab, ⌘↑…). Every
    line has a kind — act, beat, chapter, scene, note — shown in the margin (click to change).
    Kinds fix themselves as you type and indent: a new line takes its neighbour's kind, a line
    under a beat becomes a scene, a line under a scene becomes a note.
  - **Board** — a column per act, scene cards under their beat or chapter; drag to move, "+ Scene"
    to add. It's the same outline underneath, so the two can never disagree.
  - Selecting a scene in either (the caret is enough in the outline) opens its **details** beside
    it: progress (Idea / Drafted / Done), summary, point of view, place, who's in it, threads,
    clues, and turning points for followed characters.
- **Scenes live inside the plan, not as entries** (the user's choice), but connect to the graph:
  point of view, place, cast and @-mentions make a character's or place's page list **Scenes**
  they're in (linking straight to the scene).
- **Arcs**: follow a character — where they start, where they end, and turning points tied to
  scenes, shown in story order. **Threads** (subplots): tag scenes, see each thread's scenes in
  order, coloured on cards and lines. **Clues**: plant in one scene, pay off in another; each clue
  shows whether it's not planted, open, paid off, or paid off before it's planted.
- **Versions (try alternatives):** "Try a variation…" copies the whole plan — scenes, threads,
  clues, arcs — and switches to it; the original stays exactly as it was. Switch, rename or delete
  versions from the same menu.
- **Data:** one `plans` record per version (database v9): the outline as a tree inside it, plus
  threads, clues and arcs. A story's `planId` says which version is in use. Plans travel in
  `.storyworld` files with their entry links renewed. The sample world now has a started plan.
- Small addition to the shared outliner: an optional per-line decoration (marker, extras after the
  text) and a "line got the caret" callback; Notes are unaffected.

### D35 — "@" can create any kind of entry (2026-11-29)

- Typing "@" and a new name offers **every type in the space** (planning: Person, Task, Project,
  Note, Idea), not just the three most used. A person (or character) is offered first — "@" is
  mostly for people — then the rest by how much they're used.
- Only the name is filled in; details can be added later. A short message says where it went
  ("Added “Ana” to People") with **Open**, for anyone who wants to add details straight away.

### D36 — Rename a space where you are (2026-11-29)

- The space's name on its **Overview** is edited in place: click it, type, Enter or click away to
  save, Escape to cancel. An empty name is never saved.
- The space's **⋯ menu** in the sidebar has **Rename…** too (the same dialog as the library card).

### D37 — Fields you'd actually add; people connected the way you'd say it (2026-11-29)

- **"Add a field" offers ready-made fields for the kind of entry** — for People: Phone, Email,
  Birthday, Job, Address, Website, How we met, Likes, Notes; Characters, Locations, Projects… each
  have their own — one click each, already the right kind (a Birthday is a date, an Email opens the
  email app). **"Something else"** names your own and picks from just four: Words, Paragraph,
  Date, Link. The technical kinds (Choice, List, Checkbox, Number, Entry link) are no longer offered;
  existing fields of those kinds keep working.
- **People get "People in their life"** instead of the radial map: grouped Family / Friends / Work /
  Other, each saying what the other person _is_ to this one. Adding someone is phrased the natural
  way — "**Dr Patel** is **Ana**’s **doctor**" — with roles to tap (parent, child, sibling,
  partner, spouse, grandparent, cousin, friend, neighbour, coworker, boss, employee, teacher,
  student, doctor, client) or any word you type.
- Each link reads right from both sides: stored once ("Dr Patel — doctor of → Ana"), shown as
  "doctor" on Ana's page and "patient" on Dr Patel's. Mutual roles (sibling, friend, coworker…)
  read the same both ways. Words we don't know the reverse of still read correctly ("pastor";
  "Ben is their pastor").
- Story characters keep the story relationship words and the relationship map.

### D38 — Any field can be added more than once (2026-11-29)

- A person can have two phone numbers (or two of any field). "Add a field" always offers the full
  list, exactly as named — including fields the entry already has (people know they have one). The
  new one goes right after the last of the same name.
- This is the shared field list, so it applies on every kind of entry across the app.

### D39 — Add boxes wrap long text (2026-11-29)

- Boxes where you type a sentence and press Enter — Conversations, Ask next time, quotes, quick-add
  on lists, a project's "Add a task", "+ Scene" on the board, your own Lore question — now wrap
  onto the next line and grow, so everything you typed stays readable. Enter still adds; the text
  never holds line breaks. One shared component (`LineInput`) does this everywhere.

### D40 — One look for fields (2026-11-29)

- Entry pages mixed three field styles (small grey capitals in two columns, big bold headings per
  long field, and labelled rows). Now there's one: **the field's name in a quiet grey column on
  the left, its value on the right, a thin line between rows** — short facts and long paragraphs
  alike, every value the same size.
- On people, characters, groups and places the fields form one **Details** block, with the same
  heading and divider as the page's other blocks (Conversations, Ask next time…), so a page reads
  as a few clearly separated blocks. Empty fields still wait as "+ Name" chips under it.
- The section links on the left (Overview, How we met…) still jump to each long field.

### D41 — A place's picture lives behind its title banner (2026-11-29)

- Place pages no longer have a separate (often empty) picture box above the title. The title
  banner is the picture slot: hover it for "Add image" (or drop a picture on it); a picture shows
  faded behind the banner, darker on the text side so the title stays readable. Without one, the
  banner keeps its tinted look. Same idea as a space's Overview banner.

### D42 — One design system (2026-11-29)

- Rules written down in docs/DESIGN-SYSTEM.md (spacing, type, surfaces, page frame, lists, adding,
  empty states). Every entry type now uses one frame: banner (picture, type, name, summary, tags)
  → sheet (the type's tool, then Details) + side column (Connections → extras → Mentioned in →
  About). The bubble map and the left section links are gone; connections are a grouped list that
  scrolls inside its panel. Overview rows fill edge to edge with equal-height panels.

### D43 — The characters workspace: directory, live relationship map, details (2026-11-29)

- **Characters open in a three-pane workspace** (the user's mockup): a directory on the left
  (category tabs, search, quick "Add" with just a name), a relationship map in the middle, and
  details on the right. The previous card grid is kept one click away ("See as cards").
- **Picking someone re-forms the map around them** (Character focus) without leaving the page —
  they sit in the middle, emphasised, their connections in an oval around them, cards gliding into
  place. **Full network** shows everyone with a small force layout. Double-click a card (or
  "Open full profile") for their page.
- **Relationships are colour-coded** by family, friendship, romantic, rivalry, professional,
  mentorship (worked out from their words — "sister of" is family, "rival" is rivalry); the legend
  doubles as filters. Click a line (or a relationship in the details) to edit it: the
  relationship, **description, history, current status, strength, notes**, or remove it with undo.
  These are new optional fields on links — existing relationships are untouched.
- **Categories are the Role choices**, edited once for all characters (rename, add, remove,
  reorder); renaming one moves everyone in it. Nothing is deleted.
- **Profiles get a picture gallery**: add many at once; the first is the portrait (banner, map,
  directory); any picture can be made the portrait; click to see it large. Changing the portrait
  in the banner no longer replaces the other pictures.

## D44 — Connections map for research Topics and planning Projects (2026-11-29)

The characters workspace (D43) is now one workspace driven by a _scheme_
(`src/features/cast/schemes.ts`), so other lists can open on a map too:

- **Research & notes → Topics** opens on a **Connections map**. The directory lists **topics
  only**; the map shows a topic and everything connected to it (sources, notes, sub-topics).
- **Planning → Projects** works the same: the directory lists **projects only**, and the map shows
  a project with the people, ideas and notes connected to it. There's no "everything" list —
  you go as far as the projects and what's in each one.
- Clicking something connected (a source, a person) **shows it on the right without re-centring**
  the map, with "← Back to <project>". Clicking another topic/project re-centres. Full network
  shows every topic/project plus what's connected to them. **Tasks stay
  off the map**: a project's details list the tasks attached to it (tick them off, or add one —
  it's created with that project as its Project). Other tasks live in Tasks as before.
- **Lines** are stored connections plus fields that point at an entry ("Part of", "Project") and
  **@mentions** (dashed, can't be edited — clicking one centres on whoever wrote the mention).
- **Colours by kind of connection**: Part of · Evidence & sources · Cause & order · Work ·
  Related (people's relationships count here) · Mentions · Other.
- **Wording**: connections read from each side ("Zebras · part of" on Zoo animals; "Zoo animals ·
  contains" on Zebras). The connection details keep Description and Notes; History, Status and
  Strength stay for characters.
- The usual list (board, tree…) is one click away ("See … as a list"), as with Characters.
- **Same reason, one box** (map, focus view): everything joined to the centre for the same reason
  ("helping out") shares one box listing them, with one line labelled with the reason. Each name
  in the box is clickable on its own; the label shows the centre's details, where they're listed
  together too (DESIGN-SYSTEM §5).
- Words with no known other side read as typed from both ends ("helping out"), never "this …".
- **Sub-topics are named as such.** "Part of" between two of the same kind (topic in topic, place
  in place) is a hierarchy, whether it was set with the Part of field or added as a connection:
  rows read "sub-topic" / "parent topic", the map line reads "sub-topic of", cards beside the
  centre say "Sub-topic" / "Parent topic", and the details show the path ("Zoo Animals ›").
  Adding a "part of" connection to another topic now fills the Part of field.
- **Sub-topics have their own "+ Add"** (topic page and map details), like Connections: pick
  topics to sit inside this one (only topics are offered, never this one or what it sits in), or
  name a new one; ✕ takes one back out (nothing is deleted). It sets the child's Part of field,
  replacing what it sat in before. In the map details, sub-topics are listed in their own section
  and the parent is the path above the name, so neither repeats under Connections.
- **Lists never bundle** (2026-11-30): Connections panels and the map's details list one row per
  entry, even when several share a reason. Same-reason grouping is only on the map (one box, one
  line).

## D45 — Quality audit (2026-11-30)

A full pass over every space, page, view and workflow (no new features). Fixed:

- **@-mention list ignored ↓ / ↑**: the selection reset on every key, so the keyboard always picked
  the first suggestion.
- **Mind map, Tab on a new empty card** threw it away (and the next words landed on the centre
  card); it now indents it under the card above, like an outline.
- **Mind map toolbar** floated over the selected card and covered its neighbours' words; it's now
  one bar at the top of the canvas, naming the card it acts on.
- **Mind map opened with wide cards cut off** at the edge (it fitted before cards were measured).
- **Pickers offered "Create …" for a name that already exists**, inviting duplicates.
- **Characters / Topics / Projects workspace**: panes fit the space the page has (the map was
  squeezed at laptop sizes); mode and filters no longer carry over between spaces; a big network
  (hundreds of people) lays out once and shows only the labels that can be read.
- **Layout consistency**: row lists (tree, timeline, notes, checklist) sit on a sheet; the story
  Overview's premise and synopsis are on one sheet with normal headings; boards fit five columns;
  the Overview's collections fit one row; shortened text always shows in full on hover.
- **Lists never bundle by reason** — one row per entry; grouping is the map's job.
- Names sort naturally (Person 2 before Person 10).

## D46 — New people (or anything) from "@" inside a map card (2026-11-30)

Typing "my friend @Charlie" in a mind-map card offers "Create “Charlie” as Person" (people first;
Character in a story world) and keeps the card as the sentence, with Charlie linked. Fixed on the
way: after choosing, the list re-opened on the "@Charlie" just made (in every text box, not only
maps) — a finished mention is never offered again; the list now sits below the line being typed,
or above it when there's no room, and allows for map zoom (it used to cover the card); an entry's
page counts maps that mention it ("On a map").

## D47 — "@" everywhere, with Create (2026-11-30)

- The "@" helper (mention or create any kind of entry) now covers every page inside a space, not
  only entry, story and map pages — so it also works in the Characters / Topics / Projects
  workspaces, list pages and the Overview.
- Every free-text box takes "@": map cards, notes, fields, summaries, scene text, premise, arcs,
  clues, turning points, relationship description / history / notes, list items.
- "Add" rows take it too (tasks, quick-add on every list, a project's tasks, board scenes, list
  items). An entry named with a mention gets a plain name and a connection: "Call @Bob" → the
  task "Call Bob", connected to Bob.
- Fixed: clicking an option in the "@" list inside a map card ended the edit (the click reached
  the card) — nothing was created. Enter always worked; now the mouse does too.
- **@names on map cards are links** (2026-11-30): one click on "@Dana" opens Dana's page; clicking
  the rest of the card still selects it, double-click still edits. A deleted entry's name shows
  struck through and doesn't open.

## D48 — Story planner, phase 1: units, free nesting, drag, templates (2026-11-30)

The narrative system is being built in phases on the existing planner (D34), all views reading the
same plan. Decided with the user: **units nest freely, scenes are the leaves**; **the writing
lives in each scene and is read as one** (phase 8); **each story gets its own map** built on the
mind map (phase 6).

- **Units**: Part, Act, Sequence, Chapter, Beat, Scene (+ notes inside scenes). Any unit can sit
  inside any other; one inside its own kind steps down a level while typing (act → beat, beat →
  scene) so Enter/Tab still flow. **Structure → Units & names**: rename any unit for this story
  ("Chapter" → "Issue") or add its own (Episode, Level…). Stored on the plan (`units`).
- **Board**: a column per top-level unit; deeper units become labelled sections ("Act 1 › Ch 2").
- **Drag to move** in the outline (Notes too): a grip beside each line on hover; drop before,
  after or inside another line.
- **Templates**: added Five acts and Seven-point. **Structure → Save as a template** keeps the
  story's units with titles and hints (no scenes) on the space; it's offered ("Yours") when any
  story there starts planning, and can be removed from that picker.

## D49 — Story planner, phase 2: the story dashboard (2026-11-30)

**Overview** is now the first tab and the story's home (starting a plan still lands in the
Outline). It holds:

- **The story** (one sheet): Premise, **Main conflict** (new), Synopsis — all with "@".
- **At a glance**: **Genre** and **Themes** (new; themes are chips). Stored on the plan, so a
  variation can try a different theme.
- **Progress**: scenes done / drafted / still ideas as a bar, and how many of each unit
  ("3 acts · 8 beats · 2 scenes").
- **Cast** and **Places** (and "Also in the story"): worked out from the scenes — point of view,
  who's in it, where it's set, @mentions — with scene counts and POV counts. Nothing typed twice.
- **Subplots & clues**: each subplot with its scene count, and how many clues are still open
  (both jump to their tab).
- The story's other panels (what belongs to it, the shared world) follow below.

## D50 — Story planner, phase 3: every part gets a workspace (2026-12-01)

Any part of the plan — a scene, or any unit (act, chapter, the story's own) — opens into its own
workspace (`?el=<line>`, over the view you came from, "← Outline" and the path back up):

- **Words**: Summary, Description, Narrative purpose, Conflict — all optional, all with "@".
- **The story's own fields**: "Add a field" (Mood, Stakes, Word goal…) adds it to every part of
  this plan; remove it from any part's workspace. Stored as `plan.fields`, values per part.
- **Pictures**: visual references (same picture grid as profiles; exported with the space).
- **Connections** to other parts: leads to, caused by, foreshadows, pays off, mirrors, contrasts
  with, flashback to, happens alongside — or any words; read from both ends ("foreshadowed by").
  A variation's copy keeps them, pointing at its own copies.
- **A scene** also shows all its details (progress, point of view, place, who's in it, threads,
  clues, turning points). **A unit** shows what's inside it (open any of it) and who & where its
  scenes involve, worked out from them.
- Open from: the ⤢ button beside any unit in the outline (on hover), or **Open workspace** in a
  scene's details.

## D51 — Story planner, phase 4: story time, the Timeline, and the Overview as a hub (2026-12-01)

**Story time.** A scene can say when it happens in the story's world (`PlanNode.when`, typed
freely: "Day 3, evening", "Spring 412", "14:00"). It's ordered by the numbers in it, left to right
("Year 412, day 3" before "Year 412, day 9"); dawn/morning/noon/afternoon/evening/night count as
part of the last number; "BC" makes a year negative. A time with nothing to order by ("Long ago")
is kept but not placed. Worked out, never typed (`core/storyTime.ts`):

- **Chronological order**, with scenes at the same time side by side ("at the same time").
- **Flashbacks**: a scene told after something that happens later ("Flashback · before scene 4").
- **Gaps**: "6 days later" when both times count in the same unit (day, week, month, year…),
  "Time passes" when the first number jumps by more than one.

**Timeline view** (new tab): **Narrative order** (as told, grouped by act; type each scene's time
on its card) or **Chronological** (by story time, gaps between, "Told as scene N", and the scenes
not placed yet below). Picking a scene opens its details beside it, as in Outline and Board.
Scene details gain **When in the story**, with notes for flashbacks and same-time scenes.

**The Overview becomes a hub** (from the user's mockup): every tool in a small panel that opens
its full view (⤢), all reading the same plan:

- The story (premise and conflict side by side, synopsis across) · At a glance · Progress.
- **Story outline**: acts, chapters, beats fold open and closed, with summaries and "1 / 3 scenes
  done" visible without opening anything; ⤢ on a unit opens its workspace.
- **Scene details** in the side column for whichever scene you pick (outline, timeline, arcs,
  subplots) — it follows you down the page.
- **Timeline** (narrative / chronological switch), **Character arcs** and **Subplots & clues**,
  each with a line from the first scene to the last marking where their scenes fall.
- Cast, Places, then the story's other panels.
  Story map and storyboard panels join the hub when those phases land, so it never shows a panel
  that doesn't work yet.

Also fixed: the story page and the planner grew to their content's width on narrow windows
(page grids now use `minmax(0, 1fr)`), the planner's tab row now wraps instead of hiding tabs
behind Structure, and the search box's label shortens instead of spilling out.

## D52 — The story overview, laid out as the user's mockup (2026-12-01)

The user asked for the overview to match their mockup exactly — layout and features — in the
app's own colours and design system. Supersedes D51's hub layout.

**Header band** (every tab): cover picture · title ✎ · the logline in italics · **Genre** ·
**Format** · **Themes** · **Main conflict** · **Progress** (a finished scene counts fully, a
drafted one half) with **View analytics** (progress by part, words drafted, scenes placed in time,
point-of-view share). The story gains `coverImageId` (exported with the space).

**Tabs**: Overview · Outline · Story Map · Timeline · Characters (arcs) · Subplots (subplots, then
clues) · Scenes (the board) · Storyboard · Manuscript. Old links (`?view=clues`) still work.

**The hub** (five columns when wide, two when middling, one on a phone):

- **Story Outline**: the structure menu ("Act structure"), list / grid, acts with their colour and
  "done / scenes", chapters and beats with summaries, scenes with a status circle (click to move
  it along: idea → drafted → done), "›" opens a part's workspace, "+ Add Act".
- **Story Map**: drawn from the outline — main plot, acts as "Confrontation (Act 2)", what each
  holds — in Grid or Flow, with zoom, fit and a legend (subplot dots, ★ turning points, ◆ key
  events). It never shrinks past easy reading; a wide plot scrolls. ⤢ opens the full map tab.
- **Scene Details**: Title, Summary, Location, Time, Characters (faces, + to add), Purpose, Notes;
  "Open full scene" (instead of a Save button — everything saves as you type) and ⋯ (progress,
  key event, delete with undo). Shows the picked scene, or the first one.
- **Timeline**: act bands, a line with a dot per scene, cards with each scene's first picture,
  Narrative / Chronological, zoom, find, ⤢.
- **Character Arcs**: one character at a time (‹ › for others): portrait, name, role, a rising line
  of their turning points along the story, and the turning points as a checklist (ticked once the
  scene is done).
- **Subplots**: each with its one-line description (new, typed in Subplots) and progress.
- **Storyboards**: every scene picture in story order; + adds one to the open scene.
- **Quick Actions**: Add Scene, Add Character (also put in the open scene), Create Mind Map, View
  Full Map.
  Premise & synopsis, cast & places and the story's other panels follow below.

**New views**: Story Map (full size), Storyboard (each scene's pictures, in order), Manuscript
(each scene's draft — `PlanNode.draft` — read in order, with word counts). Phases 6–8 deepen these.

Also: text boxes measure their height again when their width changes, so a narrower layout
never cuts a line off (this affected boxes across the app).

## D53 — Story planner, phase 5: character arc and subplot trackers (2026-12-01)

**Characters** (the arcs view, rebuilt):

- **Across the story**: every followed character against every scene — a light square where
  they're in the scene, a solid one where a step of their journey happens. Click a scene number
  to open it beside.
- For each character: **Wants**, **Needs**, **Flaw or fear**, **Inner conflict**, the **Shape** of
  the arc (positive, negative, flat, disillusionment — or any words), **Starts as → Ends as**.
- **Their journey**: steps tied to scenes, each with a kind (turning point, decision, revelation,
  setback, conflict, victory — or any words), what happens, and which way it moves them (toward
  who they become ↗, steady →, away ↘). Drawn as a line along the story (rising and falling with
  those steps), with a strip of the scenes they're in underneath.
- Stored on `PlanArc` (`want`, `need`, `flaw`, `conflict`, `shape`) and each moment (`kind`,
  `shift`; unset counts as "toward", so older arcs keep rising as before). Exported and imported,
  with @mentions in them carried across.

**Subplots** (rebuilt):

- **The weave**: every subplot against every scene; click a square to put the scene in that
  subplot or take it out. **Where they cross**: each pair of subplots sharing scenes.
- For each subplot: its one-line description, progress, its scenes (with progress), **who it
  involves** (worked out from its scenes) and **which subplots it crosses** where.
- Clues follow underneath, as before.

Picking a scene in either view opens its details beside. The overview's arc panel draws the same
rising-and-falling journey; a scene's details show each step's kind.

## D54 — Story planner, phase 6: each story's plot board (2026-12-01)

Each story can have its own map, built on the mind map (the user's choice in phase 0): the
**plot board**, a whiteboard where the story's scenes and parts sit as cards beside free ideas.

- **Story Map tab** now has two views: **Plot board** and **Structure** (the diagram drawn from
  the outline, as before). "Start the plot board" lays the plan out act by act — each act, then
  its scenes (or its beats, if it has no scenes yet), each leading to the next. The board is
  also listed with the space's maps and opens full screen ("Plot board · <story>" links back).
- **Scene cards** (`MapNode.planNodeId`): show the scene's current title with a "SCENE 3" /
  "ACT" tag; renaming the card renames the scene; ↗ / "Open" opens its workspace. If the scene
  isn't in the current version of the plan, the card says so and keeps its last title.
- **From the plan**: put any scene or part that isn't on the board yet onto it.
- **Ideas and what-ifs**: any plain card. **Make it a scene** adds it to the outline — into any
  act, chapter or beat, or at the end — and the card becomes that scene's card.
- **Cause and effect**: lines on a plot board have arrows and offer "leads to", "causes",
  "because of", "what if…", "instead of", "reveals", "complicates", "resolves" (or any words).
- A map knows its story (`MindMap.storyId`, carried through export and import).

Also fixed on every map: the selected card's toolbar and the map's tools now share one strip
across the top, so the toolbar moves under the tools when space is short instead of covering
them (it hid "Make it an entry" on narrower boards).

## D55 — Story planner, phase 8: the manuscript, continuity checks, and a full example (2026-12-01)

(Phase 7, storyboards, was skipped at the user's request; the simple Storyboard tab stays.)

**Manuscript tab**

- **Contents** down the side (acts, chapters, scenes with word counts) — click to jump.
- **Words and a goal** for the whole story (`plan.wordGoal`), with a progress bar.
- **Write / Read**: Write is a box per scene; Read shows the story as one book — act and chapter
  headings, "* * *" between scenes in a chapter, and a note where a scene isn't written yet.
- **Versions** for each scene (`PlanNode.revisions`, up to 30): one is kept automatically when you
  come back to a scene after 30 minutes (a new writing session), and "Keep this version" keeps one
  now. Restoring keeps what was there as a version first, so nothing is lost. A scene that's still
  an idea becomes "drafted" once it has words.
- **Export**: web page (opens in Word or Pages; with or without scene titles), Markdown, plain
  text.

**Continuity checks** (`core/continuity.ts`; the Continuity button in the Manuscript, and "N
continuity checks" under Progress in the header): worked out from the scenes.

- To fix: a clue paid off before it's planted, or paid off but never planted; someone in two
  different places at the same story time; a scene pointing at a deleted entry.
- Worth a look: a clue never paid off; a time with nothing to order by; a step of a character's
  journey in a scene they're not in; scenes with no point of view or place while the rest have
  one; a subplot in no scenes, or not seen after the first 60% of the story; parts with no
  scenes yet.

**Timeline gaps** compare the first number that differs, so "2018, day 1" → "2018, day 4" reads
"3 days later".

**Full example story** (Library → Examples → Full example story): _Wrenfield_ / _The Glass
Orchard_ — 7 characters, 6 places, a guild, lore, events and a note, all connected; 3 acts, 9
chapters, 18 scenes with every field, times (a flashback, same-night scenes), 3 subplots, 4
clues, 3 character arcs with their journeys, connections between parts, the story's own fields
(Mood, Stakes), drafted prose with versions, a word goal, and a plot board with what-ifs. One
open clue and one two-places-at-once are left in on purpose, for the continuity checks.

Also fixed: the sidebar scrolled sideways when a name was long (names now shorten, full name on
hover); the overview's character-arc placeholder portrait filled the whole panel, hiding the
journey and checklist; the arcs panel stacks when narrow.

## D56 — Ideas from a writer: backups, reordering, pictures, sprints (2026-12-01)

- **Backups** (already: "Back up" in the library — every space in one file, pictures included —
  "Export" for one space, Import, a weekly reminder, and the browser asked to keep the data).
  New: the reminder now shows on every page as a small **Back up** button in the top bar once a
  backup is due (a week of changes since the last one), and each space's menu has **Back up
  everything** beside **Export this space…**.
- **Rearranging chapters** (already, D48): in the Outline tab, drag any act, chapter or scene by
  its handle (above, below or inside another), or Alt+Shift+↑/↓ to move a line among its
  neighbours. Everything inside moves with it.
- **Adding pictures** (already: "Add pictures" on every profile and part, "Add image" on
  portraits and covers). Pasting from the clipboard was tried and dropped — not needed. Pictures
  can now also be dropped onto a Pictures block, like portraits already could.
- **Writing sprints** (new): **Sprint** in the top bar — 10, 15, 25, 45 or 60 minutes and an
  optional word goal. The timer keeps running across pages and survives a reload; pause, add 5
  minutes, or end early. Words written in the Manuscript (any story in the space) are counted
  live; at the end a soft chime and the result (words, words an hour, against the goal). Recent
  sprints and your best pace are remembered.

## D57 — Settings, and colour themes (2026-12-01)

A **Settings** page (sidebar, bottom). **Appearance**: light, dark or "Match my computer" (the
top bar's sun/moon follows it), and a **colour theme** — presets (Studio, Ocean, Forest, Ember,
Rose, Parchment, Midnight, Graphite) or **Your own**: an accent colour, and plain or tinted
backgrounds (tint colour and strength). Purely visual and non-destructive: kept in this
browser/computer only (`studio.appearance`), applied as a small generated stylesheet over the
design tokens, nothing in any space changes, and "Back to the original colours" undoes it.
Accent colours are nudged so text always meets contrast (tested for every preset and extreme
custom colours, light and dark); category colours (entry types, subplots, acts) never change.
Settings also has **Back up everything**. (`app/palette.ts`, `features/settings/`)

## D58 — Consistency pass (2026-12-01)

- **Names read as names.** Wherever text is shown rather than edited — scene and part titles on
  the board, timeline, map, overview, manuscript (and its exports), continuity checks, list
  previews, note previews — an @mention now reads "Nell Harrow", not "@Nell Harrow". Editors
  still show the @ chip. (`readText` in `core/mentions.ts`.)
- **The story's tabs stay at the top** while you scroll a long view (outline, board, manuscript);
  sticky side panels (scene details, the manuscript's contents) sit just under them. Once the
  story's header has scrolled away, the story's name shows at the start of that row (click it
  to go back to the top), and Structure / Versions shrink to icons so the row stays one line.
- **Every collection page says "New …"**: the Characters (and Topics, Projects) map page's
  button now reads "New character" like Locations, Groups, Lore, Events and Notes.

## D59 — Ideas from writers: capture, encouragements, playlists, mood boards, maps with pins (2026-12-01)

From the user's mom's writing group. Already there: word counts and goals, character profiles
and pictures, scene and chapter summaries, timelines (the story's, and Events), past events,
sources with links (research spaces, or add the type), and families on the relationship map.
New:

- **Quick idea capture** — "Idea" in the top bar (inside a space): jot something from any page;
  it's saved as a note (first line = title, the rest = bullets; @mentions work), kept with the
  story you're in if you like. ⌘/Ctrl+Enter saves. (`core/capture.ts`)
- **Encouragements** — a short line at the top of each story's Overview tab only (a new one each
  day, ↻ for another; at the user's request not on the space overview or after sprints). Built-in writing encouragements, optional Bible verses
  (KJV, public domain; off until chosen), and your own favourites — all in Settings, kept on this
  computer. (`core/encouragement.ts`)
- **Playlists** — songs (title, artist, a link to listen, why it fits) on characters, people,
  places (and any entry that has some), on each scene or part's workspace, and on the story; the
  story's playlist also gathers its scenes' and its people's and places' songs. Links open in the
  browser; nothing is fetched or played in the app. (`Entity.songs`, `Project.songs`,
  `PlanNode.songs`)
- **Mood board** — a story tab: pictures (or drop them on the board), colours and lines of words,
  with captions, move earlier/later, remove with undo, and a large view. Kept with the story
  (`Project.moodboard`), its pictures included in exports.
- **Maps with pins** — on any place's page: add a map picture (historical or drawn) and pin
  places, events, people, or plain labels; places inside it that aren't pinned are offered first;
  drag to move, click to open or take off. (`Entity.mapImageId`, `Entity.pins`, carried through
  export and import.)
- Idea and Sprint now only show inside a space (a running sprint stays visible).

## D60 — Alignment pass (2026-12-01)

Every page in every kind of space (story, planning, research) was measured for panel edges that
nearly but don't quite line up, and rows with ragged bottoms; the rules are now DESIGN-SYSTEM §9.
Fixed:

- **Story overview, below the hub**: one three-column grid — Cast · Places · Story playlist, then
  "In this story" (two wide) · Shared world — every row level, column lines shared; Premise and
  Synopsis start at the same height.
- **Entry pages**: the sheet runs down to meet the side column.
- **Boards** (Scenes, Ideas): columns end level.
- **Timeline**: every card on the line is the same height.
- **Row lists and tables** fill their sheet (a task's project tag sat mid-row); tables now sit on
  the same sheet as other lists, the add row inside it.
- **Research space overview**: with no middle panel, Recent activity fills its place (it left a
  hole).
- **Pictures** blocks had lost their divider (a drop-area wrapper broke the separator rule);
  fixed, and leftover "paste" wording removed.
- **The pinned tab row** stays one line on laptop screens.

## D61 — Drawn maps: the map builder, part 1 (2026-12-01)

A third kind of map beside Branches and Whiteboard: **Drawn map**, an original map you build on
a canvas. It's built on the app's own SVG canvas, with no new library, so it matches the rest of
the app and works offline.

- **Model**: `MindMap.style = 'atlas'` with `MindMap.atlas` (look, description, layers, names
  on/off). Each object is its own record in the new **`mapItems`** table (Dexie v10), so a map
  with hundreds of objects saves and undoes one change at a time. An object holds a kind (icon,
  path, area, text, entry), position, size, turn, layer and stacking order, plus room for the later
  parts: points, line style, description, notes, pictures, related entries, custom fields, group,
  and a linked map to open. Deleting is soft, so Trash and undo work. Copies, exports, imports and
  deleted maps carry objects, with ids remapped.
- **Library**: about 60 objects in groups (buildings, geography, infrastructure, markers,
  inside) plus a text label. Drag one onto the canvas, or click it to drop it in a free spot
  near the centre (`freeSpot`), so things never pile up. Lines keep a steady weight at any size.
- **Canvas**: scroll to pan, ⌘/Ctrl + scroll (or pinch) to zoom, hold Space or use the hand to
  move around, Fit. You can select, Shift-select, box-select, move (Shift locks the axis), resize
  from the corners, and turn with the top handle (Shift snaps to 15°). Delete, ⌘D duplicate,
  ⌘A, arrow nudges, and undo/redo all work. A drag of many objects is one change. The selection
  box includes the name under an object, and names stay upright when an object turns.
- **Properties**: with nothing selected, the map's name, description and look; with one object,
  its name or text, show its name, colour, size and turn; with several, colour for all; plus
  duplicate, front, back and delete. Text labels size their box to their words.
- **Looks**: Illustrated, Minimal, Town plan, Region, Floor plan, World (ground, ink, grid,
  texture).
- Layers start as Geography, Roads & paths, Buildings, Places, Characters, Events, Notes.
  Objects go on a fitting layer; hidden layers don't draw and locked ones can't change.
  Managing layers is part 4.

Still to come: roads, rivers, borders and areas (2); full details and linked entries (3); layers
panel and groups (4); looks, maps inside maps, and a check with hundreds of objects (5).

## D62 — Drawn maps, part 2: lines and areas (2026-12-01)

- **Draw lines** — Road, Path / trail, Street, River, Stream, Border, Wall, Sea route.
- **Draw areas** — Land / island, Sea / ocean, Lake, Forest, Fields, Desert, Marsh, District /
  zone, Room / floor.

Both sit at the top of the library and on the toolbar (line `L`, area `A`). Each kind starts
with its own colour, thickness, style and layer.

- **Drawing**: click points (Backspace takes the last one back), then double-click or press
  Enter; an area also closes when you click its first point. Press and drag draws freehand: the
  stroke is thinned (`simplify`) and smoothed when you let go. Esc stops.
- **Joined ends**: a line's ends snap to the centre of an object (or another line's end) and
  remember it (`MapItem.ends`). When that object moves, the end follows in the same undo step
  (`followEnds`). Moving the line by itself lets go of objects left behind, and Alt places a
  point exactly. A joined line is drawn up to the object's edge, not through it. Copies stay
  joined to copied objects.
- **Editing**: a selected line or area shows its points. Drag one to move it, drag a dot
  between two to add one, and double-click a point to remove it.
- **Properties**: name (shown along a line, or in the middle of an area), line or edge colour,
  fill (areas), thickness, line style (solid, dashed, dotted, double), and smooth curves.
- **Drawing order follows layers** (`drawOrder`), bottom layer first, then stacking within a
  layer, so lakes and rivers lie under roads, and roads under buildings.
- **Nothing covers words**: every name and text label is drawn in a pass above all shapes, and
  icons carry a thin knockout edge in the map's halo colour, so lines read as passing behind
  them.
- Areas have faint textures that scale with the map (trees, dots, hatching, reeds).

## D63 — Drawn maps, part 3: entries and details (2026-12-02)

- **Entries on the map, by reference**: the library has an **Objects / Entries** switch. Entries
  are listed by kind, with their picture or icon, and marked "On map" once placed. Drag one onto
  the map or click it. It becomes a round marker (`kind: 'entry'`, `entityId`) with the entry's
  portrait (or its kind's icon), ringed in its kind's colour, and its name below. Name and
  picture are read live, so a renamed character is renamed on every map. A deleted entry shows
  faded and dashed, labelled "Deleted entry". It goes on the fitting layer: characters and groups
  on Characters, places on Places, events on Events, anything else on Notes
  (`layerNameForType`).
- **Any icon can stand for an entry** ("this castle is Isendore"): Stands for → Link to an
  entry. With no name of its own, it shows the entry's name (`itemName`).
- **Open it**: double-click a marker or linked object on the map, or use Open … in the panel.
  Double-clicks look at what's under the pointer, since the canvas holds the pointer while
  clicking.
- **Details** on every object (folded away until something is filled in):
  - category, suggested from others on the map;
  - description and notes;
  - pictures;
  - related entries, shown as chips that open them;
  - your own fields, as name and value pairs.

  All of it is carried through copies, exports and imports.

- **Entry pages** list drawn maps under "On maps" when the entry is placed there, linked, related,
  or @-mentioned in an object's details (`mapsWithEntity`).
- New objects are placed in a clear spot **inside the part of the map in view** (`freeSpot` with
  `within`).

## D64 — Drawn maps, part 4: layers and groups (2026-12-02)

- **Drawn maps are for story spaces only.** The New map dialog offers "Drawn map" only in a story
  space. Planning and research spaces see Branches and Whiteboard, in two columns. Drawn maps
  already made elsewhere still open and work.
- **Layers tab** in the library (Objects · Entries · Layers), top layer first, as drawn:
  - show or hide, lock or unlock, and rename layers in place;
  - move a layer up or down, add a layer, or remove one. A removed layer's objects move to the
    layer beneath (or above, for the bottom one), and the last layer can't be removed;
  - the count on a layer selects its objects, and layers holding the current selection are
    outlined.

  Every layer change is one undo step (`addLayer`, `updateLayer`, `moveLayer`, `removeLayer`).

- **Locked layers are click-through**: their objects can't be clicked, box-selected or selected
  with ⌘A. Clicks go to what's beneath, so you can work over a locked background (geography, say)
  without nudging it. Hidden layers drop out of the selection.
- **Layer picker** in the properties panel moves the selection to another layer (shows "Several
  layers" when mixed).
- **Groups**: ⌘/Ctrl+G groups the selection and ⇧⌘/Ctrl+G ungroups, or use the Group / Ungroup
  buttons (`groupItems`, `ungroupItems`). Clicking any member selects the whole group, drawn
  with one outline around all of it. Alt/Option-click picks one member on its own.
- Selection outlines (and group outlines) take in an object's whole name, both below and across,
  so they never run through words.
- **Districts and zones get their own layer, on top and see-through.** Every drawn map has a
  **Zones** layer above all others (`role: 'zones'`, so renaming it is fine), and District / zone
  areas go there. They're tinted at about a fifth of full strength, so towns, roads and water show
  through. Because they lie over everything, only a zone's edge picks it up (or a box-select);
  clicks inside go to whatever is beneath. Older maps get the layer, with their districts moved
  onto it, by database upgrade v11 (`upgradeAtlasZones`). A map without one, such as an older
  import, gets it the first time a zone is drawn (`ensureZonesLayer`).

## D65 — Drawn maps, part 5: maps inside maps, names that make room, speed (2026-12-02)

- **Maps inside maps.** Any icon, entry marker or area can open a map of its own
  (`MapItem.linkMapId`): in its panel, **Opens a map → Make a map of it** (a new drawn map named
  after it), or **open one of your maps**.
  - A new map is one step closer in: world → region → town → floor plan, and a building drawn
    on an illustrated map gets a floor plan (`closerLook`, `createMapFor`). It also keeps the
    parent map's story.
  - On the map, a small blue badge marks things that open a map; click it to go in.
    Double-clicking goes into the map first, or else opens the entry.
  - Inside, the header shows the trail back (Region › Town › …) (`mapTrail`, `parentsOf`; a
    loop doesn't trap it).
  - A place's page lists **Its own map** (opened from an object that stands for that place,
    `ownMapsOf`) above the maps it's on.
- **Names make room for each other** (`planLabels`), in order of importance: text labels, area
  names, entries, icons, then lines. An icon's or entry's name moves above it when the spot below
  is taken. A road's or river's name slides along its line (35%, 65%, 25%…) to a clear stretch.
  Selection and group outlines follow wherever the name went.
- **Speed, checked with 520 objects on one map** (in a background tab):
  - panning took about 6 ms per step and zooming about 16 ms (within one 60 fps frame);
  - adding an object took about 24 ms.

  Dragging all 520 at once was about 50 ms per move. Now the dragged objects (and their
  outlines and badges) are drawn in one group that slides, so nothing inside it redraws until
  you let go. That brought a move down to about 9 ms, with a single save of about 70 ms on
  release. Unchanged objects never redraw (memoised shapes, stable props).

## D66 — Not placed yet (2026-12-02)

From the writing group: "a place for future events: things you know need to happen and don't
want to forget about, but don't know where or how you're incorporating them yet."

- **Kept as scenes-in-waiting** (`StoryPlan.unplaced`, the same kind of record as an outline
  scene), so an item can carry a note now and keep it when placed. Each plan version keeps its
  own list (`duplicatePlan` copies it). It's carried through export and import. Waiting items
  aren't in the story yet: no scene numbers, progress, timeline or manuscript until placed.
- **Beside the Outline** (and beside the plot board): a "Not placed yet" column. Jot one down,
  add a note (why it matters, who's in it, ideas for where), reorder, or remove it (with Undo).
  **Place** puts it at the end of any act, chapter or other part, or at the end of the story. It
  becomes a scene, opens its details, and offers Undo. The column stacks under the outline when
  a scene's details are open.
- **Back again**: "Not sure where it goes yet", at the foot of a scene's details, takes it out of
  the outline onto the list, with everything on it (`unplaceScene`).
- **Overview**: the Story Outline panel has a folded "Not placed yet" section with a count, a
  quick add and Place, so the mockup's hub grid is unchanged.
- **Plot board**: a card can stand for a waiting item (labelled "Not placed yet"). It shows as a
  scene once placed, and "From the plan" offers waiting items. An idea card's "Make it a scene"
  menu adds "Not sure where yet — keep it for later" (`cardToUnplaced`). Open on such a card
  goes to the Outline, where the list is.

## D67 — Writing Studio, phase 1: the editor (2026-12-02)

A real writing environment in every space (story, planning and research), built in phases, each
tested before the next.

**Framework: Tiptap 3 (on ProseMirror), MIT.** Compared with Lexical (MIT, but more to build
by hand) and CKEditor 5 (GPL or paid; its pagination, Word import/export and footnotes are paid
add-ons). Tiptap's strict document schema suits the screenplay mode to come, and its free
extensions cover tables, images, links, alignment, fonts, line height, Markdown and undo.
Approved packages: the Tiptap packages, `mammoth` (DOCX import) and `docx` (DOCX export).
PDF will come from the app's own print-to-PDF. The editor is its own chunk (about 160 KB
compressed), loaded only when a document opens.

**Data.**

- `documents` table (Dexie v12): one record per document or folder (`WritingDoc`) with its body
  as Tiptap JSON (`RichContent`), kind, settings, tags, favourite, archived, status, goal,
  cached word count, and `planNodeId` for the scene it writes (phase 3). It's part of the
  space, so backups, exports, snapshots and imports carry it, with fresh ids; pictures and
  @-mentions inside the text are remapped (`mapContent`).
- `docRevisions` table: version history kept apart and loaded when asked for.
- Pictures in documents are stored like every other picture, by id, not inside the text.
- Pure helpers (`core/richText.ts`) read bodies without the editor: plain text, words,
  characters, headings, pictures.

**Undo.** Structural changes (new, rename, move, trash, settings) are app undo steps. Typing uses
the editor's own undo (the app's ⌘Z already leaves editable text alone). Saving words uses
`perform(…, { record: false })`, so typing never floods the app's undo history.

**Autosave, built not to lose writing.**

- Saves half a second after a pause, at least every 4 seconds of non-stop typing, and on blur.
  When you leave the document, the page is hidden, or the app closes, it saves and writes to
  disk straight away.
- At the very last moment (`pagehide` / `beforeunload` / hidden), a rescue copy is also written
  synchronously to local storage. If it's newer than what's stored, it's restored next time
  ("Recovered writing that hadn't finished saving"), then cleared once safely saved. Tested:
  text typed 30 ms before a reload survived.
- Versions are kept automatically every 20 minutes of writing and when you come back after a
  break, and by hand with an optional name. Restoring first keeps what's there, and can be
  undone with ⌘Z.

**Editor (phase 1).**

- Toolbar: undo and redo; Normal, Title, Heading, Subheading, Small heading; font family and
  size; bold, italic, underline, strikethrough; alignment (left, centre, right, justify);
  bulleted and numbered lists; indent and outdent (Tab and ⇧Tab outside lists and tables);
  block quotes; links (⌘K while writing); pictures (25, 50, 75 or 100% wide, left, centre or
  right); tables (rows, columns, header row, merge and split, delete); page breaks (⌘Enter);
  divider; clear formatting.
- Find and replace (⌘F): highlights every match, with match case and whole words; replace one
  or all, each one undo step.
- Status bar: words and characters (of the selection when there is one), reading time,
  progress to the document's word goal, and save state.
- Side panel: Outline (headings; click to jump), Details (kind, typeface, size, line spacing,
  page width, book-style paragraph indents, goal, status, tags), History.
- Focus mode (⇧⌘F; Esc leaves) hides the app's own sidebar and top bar as well, leaving the
  page. (A separate full-screen button did the same job, so it was removed.)
- Kinds: Novel/Book, Short story, Screenplay, Television script, Essay/Academic paper,
  Article/Blog post, Journal, Notes, Research document, Business document, Custom. Each has
  default settings, and every kind **starts blank**, with a grey hint for that kind on the
  empty page ("Chapter one begins here…", "INT. LOCATION — DAY") rather than text to delete
  (after your feedback). Screenplay and TV are plain lines until phase 4 adds their editor.
- Trash lists documents. A trashed folder shows once and comes back whole; "Delete forever"
  removes it.

**Long documents.** Tested with about 120,000 words: about 1.7 ms of editor work per keystroke,
and it reloads intact. The whole-document word count refreshes a quarter-second after typing
pauses rather than on every key.

**Still to come**: the writing dashboard and document management (phase 2); story
manuscripts with the outline as organizer, and scene drafts migrated into documents (3);
screenplay and TV editor (4); footnotes, comments, print layout with headers, footers and page
numbers, and goals and statistics (5); import and export of DOCX, PDF, Markdown, TXT and
Fountain (6).

## D68 — Writing Studio, phase 2: the writing dashboard (2026-12-03)

The Writing home is now a dashboard for every document in the space.

- **Views**: Recent (what you've had open), All documents, Favourites, Drafts (not marked
  done), Archived (out of the other lists, not deleted, still searchable), Templates. Each shows
  a count, and the page shows how many documents and words are in view.
- **Places**: "On their own" (standalone) and each project. Inside a place, **folders**: make
  one (New folder), open it, nest folders, with a breadcrumb trail back up. Drag a document (or
  folder) onto a folder, a breadcrumb or a place in the side list to file it there, with
  Undo. Or use Move to…, which picks the place and folder and never puts a folder inside
  itself (`moveDocumentTo`, `foldersIn`, `folderTrail`). Moving a folder takes everything in
  it.
- **Tags**, set in a document's Details, are listed down the side; click one to filter.
- **Search** covers titles, tags and the words themselves (title matches first), and shows the
  passage that matched (`searchDocuments`). In a place, it searches everything under the
  current folder.
- **Sort**: recently opened (or your own order, in a place), last written, title, longest.
  **Cards or list**, remembered per computer.
- **On each document** (its ⋯ menu): favourite, rename, duplicate, move to…, save as template,
  archive or bring back, move to trash. Folders: rename, move, trash with their contents.
- **Templates**: "Save as template" keeps a copy (kind, settings, tags, words) under Templates
  (`saveAsTemplate`). **New document** offers your templates beside the kinds
  (`createFromTemplate`), and starts in the place and folder you're looking at.
- Where you are (view, place, folder, tag, search) is in the address, so Back works.

## D69 — Writing Studio, phase 3: the story's manuscript, connected to the planner (2026-12-03)

**One story structure.** The story's outline in the Story Planner stays the only structure. A
scene's writing is its own document in the Writing Studio, linked to the scene
(`WritingDoc.planNodeId`), never a second copy of the scene. Chapters and other parts can have
their own writing too (an opening, an epigraph).

- **Old drafts moved, nothing lost.** Scene drafts used to be plain text kept on the plan, with
  versions. Database upgrade v13 moves them into documents, with every version, its name and
  when it was written, and takes them off the plan (`liftDrafts`). Older backup files are
  converted the same way when imported, and so is the "Full example story".
- **Backups carry version history.** Space files and backups now include every document's
  saved versions, restored on import.
- **Planning → writing.** A scene's details (in the Outline view and on the Overview) have
  **Write this scene** / **Write · 1,240 words**. The Manuscript tab has **Write** / **Start
  writing** on every scene. The scene's document is made the first time (`ensureSceneDocument`).
- **Writing → planning.** Writing a scene, the header says "Scene 3 · The Glass Orchard" with a
  **Plan** link to the scene in the outline (summary, POV, place, cast, threads stay there).
  The title is the scene's: renaming it renames the scene (`renameSceneDocument`, `titleOf`).
- **The manuscript organizer.** Writing a scene, the left column is the story's outline:
  - parts and acts, chapters and numbered scenes, each with word counts (a part counts its
    scenes) and a progress dot (idea, drafted, done);
  - click a scene or part to write it, or add a scene to a part or the end;
  - **drag to reorder the story itself**: onto a smaller-to-larger part it goes inside, onto
    a scene it goes just before;
  - **duplicate a scene** with a copy of its writing (`duplicateScene`).
- **What's written.** A scene with words moves from idea to drafted, as before
  (`markSceneDrafted`). The organizer, Manuscript tab, story analytics and the dashboard's
  **Manuscript** card ("6 of 18 scenes written · 499 words") all read the documents.
- **The Manuscript tab** reads the story as one book: each scene's formatted writing in outline
  order, with word goal, contents, continuity checks and export (Markdown, plain text or web
  page, now with the formatting). Writing happens in the Writing Studio.
- Writing sprints count every word in the space's documents.
- References: a scene's POV, place and cast stay on the scene in the planner, linked to the
  entries, so nothing about characters or places is copied into the writing.

## D70 — Writing Studio, phase 4: the screenplay and TV editor (2026-12-03)

Screenplays and TV scripts get their own editor mode, built from Tiptap's pieces with its own
document schema, so it never changes how prose documents behave. It shares find and replace,
undo, counting and autosave. The rules are in `core/screenplay.ts`, with no editor code in
them, so exports (phase 6) will use the same page model.

- **Elements**: scene heading, action, character, parenthetical, dialogue, transition, shot,
  act heading (for TV). Each is its own node, laid out in 12-point Courier at industry margins:
  - text from 1.5" to 7.5";
  - character cues at 3.7";
  - dialogue from 2.5" to 6";
  - parentheticals from 3.1" to 5.5";
  - transitions to the right.

  Caps where scripts use them. Pick one from the toolbar's element menu or with ⌘1–⌘8.

- **As you type**:
  - Enter goes to what usually comes next: heading → action, character → dialogue, dialogue →
    action, transition → heading. Enter on an empty line goes back to action, and Enter
    mid-line splits it keeping the element.
  - Tab and ⇧Tab step an empty line through action → character → transition → heading. Tab on
    a speech adds a parenthetical "( )".
  - Typing "INT." or "EXT." makes a scene heading, "CUT TO:" (any "… TO:") a transition, and
    "(" on an empty dialogue line a parenthetical.
- **Suggestions**:
  - Scene heading prefixes, places used before and times of day.
  - Character names, from speakers so far and the space's Character and Person entries.
    Extensions such as (V.O.) and (O.S.) only after "(".
  - Transitions.

  ↑↓ choose, Tab or Enter take one, Esc dismisses. A name typed in full gets no suggestion, so
  Enter goes straight on to dialogue (a bug found in testing, fixed).

- **(CONT'D)** is shown automatically when a speaker continues after action in the same scene.
  It's shown, not stored.
- **Pages, by the industry line rule** (55 lines a page, each element wrapped at its width): live
  page breaks with the page number top right. A scene heading or character cue is never left at
  the foot of a page, and a speech moves over whole. Page count and "about N min on screen"
  show in the toolbar and status bar.
- **The page scales to fit.** When the column is narrower than a full page (side panel open,
  smaller screen), the whole page shrinks: text and margins together, so the layout stays true.
  It's 12pt when it fits. Before this fix, the page was squeezed while the indents kept full
  size, so action wrapped early and dialogue looked out of line (reported after the first try).
- **Scene numbers** in both margins (toolbar #), and a **title page** (title, credit, writers,
  based on, draft, contact) shown above the script, as it prints.
- The **Outline** tab lists the numbered scenes (click to jump) and **Who speaks**, with each
  character's number of speeches. Details hides the look settings, which screenplay format
  fixes.
- **Switching kind** between prose and script converts the words: headings ↔ scene headings,
  paragraphs ↔ action (`changeKind`). Prose opened in the script editor (for example a scene of
  a screenplay story written before this) becomes script lines.
- New screenplays start on an empty scene heading with its hint.
- Not yet: dual dialogue, (MORE)/(CONT'D) splitting a long speech across pages (it moves whole
  instead), revision colours, and exports (phase 6: PDF, Final Draft-style DOCX, Fountain).

## D71 — Full-width writing, page setup, and two views (2026-12-03)

The Writing Studio was a centred card with lots of empty space, and new documents couldn't be
set up before writing. This change refines the existing pages; nothing new to learn, and no new
dependencies.

- **Full width by default, for every kind.** The continuous view no longer draws a card: the
  writing fills the area, with margins that grow with the window. "Width while writing" in
  Details can still pick a Wide, Medium or Narrow reading column. Side columns still fold
  away, and Focus works as before.
- **Page setup** (`core/pageSetup.ts`, `PageSetup.tsx`), the same fields in two places:
  - New document → **Page setup…** (an optional second step; Start writing skips it). It is
    filled from the kind's defaults and resets when the kind changes. It also has "Open in"
    Continuous or Page layout.
  - **Details** in the side panel, applied as you change them.

  Fields:
  - Paper: Letter, A4, Legal, A5 or a custom size (2–48 in).
  - Portrait or landscape.
  - Four margins.
  - Font: Georgia, Times New Roman, Garamond, Palatino, Inter, Helvetica/Arial or Courier.
  - Size, line spacing, space between paragraphs, and book-style indents.
  - Header, footer, page numbers.

  Changes made by typing (a header, a margin) count as one undo step.

- **Kind defaults** (all full width, Letter, portrait):
  - Books: Georgia 12, 1.7 spacing, indents, numbered.
  - Essays and academic papers: Times 12, double spaced, indents, numbered.
  - Journal: A5, 0.75 in margins.
  - Notes, research and custom: Inter 11.
  - Business: as notes, plus numbered pages.
  - Screenplays: Courier 12, 1.5 in left margin.

  A document stores only what you change; the rest comes from its kind.

- **Two views**, switched in the header and remembered per document:
  - **Continuous** (the default).
  - **Page layout**: real paper at 96 px to the inch, pages one under another, margins,
    header and footer on each page, numbers, and inserted page breaks starting a new page.

  Pages are worked out by measuring the blocks (`editor/paged.ts`, `paginateBlocks`, tested):
  - The gaps between pages are decorations, so switching views never changes the words.
  - A paragraph isn't split across pages; one taller than a page runs on.
  - A page wider than the column is drawn smaller (scaled), so it never reflows.

- **Screenplays keep their own format** (D70): Courier, industry margins and the 55-line page
  rule, which is already a page layout. Their page setup offers Letter or A4 and page numbers;
  the view switch isn't shown for scripts. The novel organizer (D69) is unchanged.
- **Exports**: the paper size, margins, font and header/footer are stored with each document,
  ready for PDF and DOCX export in phase 6. Export doesn't exist yet, so nothing uses them there
  today.

## D72 — Writing Studio, phase 5: footnotes, comments, goals and progress (2026-12-03)

Headers, footers, page numbers and the page layout came in D71, and Focus mode was already in
place. This phase adds the rest of phase 5, with no new dependencies.

- **Footnotes**:
  - Toolbar ⁽¹⁾ or ⌥⌘F puts a numbered marker at the cursor, and a bar under the toolbar
    opens to write the note (Enter saves; Remove deletes it).
  - Numbers follow the order in the text. Clicking a marker, or a note in the list, opens the
    same bar to edit it.
  - Notes are listed at the end of the document in both views. In page layout they flow onto
    the last pages like any text. They are listed at the end (endnote style) rather than at
    the foot of each page.
  - They're stored in the marker (`footnote` node, `note` attribute) and left out of the word
    count. Markdown and HTML output include them (`[^1]`, numbered list), ready for phase 6.
- **Comments**:
  - Select words, then toolbar 💬 or ⌥⌘M (also in the screenplay toolbar): the side panel
    opens on a new Comments tab to write it (⌘Enter saves).
  - The words get a soft highlight: a `comment` mark carrying the id. Comments may overlap.
  - Each comment keeps its text, the words it was made on, the time, replies, and resolved or
    not, on the document (`WritingDoc.comments`, ops in `core/comments.ts`).
  - Clicking a comment selects its words; with the cursor in commented words, that comment
    lights up.
  - Resolve hides the highlight and the comment goes under "Show N resolved"; Reopen brings it
    back. Delete removes the comment and its highlight.
  - If the words are deleted, the comment stays with its quote, marked "words deleted".
  - Templates don't carry comments (their marks are stripped too). A copy of a document does.
- **Goals and progress** (`core/writingStats.ts`):
  - Every save notes the words it added in the space's daily log
    (`Space.writing.days`, keyed by local date).
  - Only additions count, so cutting while revising never lowers a day. Pasting counts as
    written.
  - Daily goal: set on the new **Progress** page in Writing. The status bar shows
    "Today 340 / 500" (✓ once met). A Today card sits at the foot of the Writing rail.
  - Progress page tiles:
    - Today, against the goal.
    - Streak (days in a row; a today with nothing yet doesn't break it).
    - This week, from Monday.
    - All words in the space, average per writing day, best day.
  - A 30-day bar chart: one series, with a goal line, a hover label per day, and a table for
    screen readers.
  - Project targets: words and an optional date, per project. Each shows a progress bar and
    the words a day still needed to make the date.
  - Days before this change have no record, so the history starts now.
- The panel's four tabs (Outline, Details, Comments, History) are tightened to fit.
- Not yet: footnotes at the foot of each page in page layout and in print/PDF (phase 6), and
  comments by name (there are no accounts; whoever opens the file writes them).

## D73 — Writing Studio, phase 6: import and export (2026-12-04)

- **Export from a document**: the document menu (⋯) lists an "Export: …" item for each format.
  It uses what's in the editor right now. The code is in `core/documentExport.ts` (pure) and
  `features/writing/exchange/`.
  - Prose: PDF, Word (.docx), Markdown, plain text.
  - Screenplay and TV: PDF, Word, Fountain, plain text. Their text and Markdown are Fountain.
- **Word** (`exchange/docx.ts`, the approved `docx` library, loaded only on first use):
  - Keeps the page setup: size, orientation, margins, header, footer text with page number.
  - Keeps the font (Inter becomes Arial, Courier Prime becomes Courier New), size, line
    spacing, paragraph spacing and first-line indents.
  - Keeps headings, lists, tables, links, page breaks, pictures (fitted to the text width)
    and real Word footnotes.
  - Scripts come out in screenplay format: the title page as its own section, element
    indents, and "N." page numbers top right from page 2.
- **PDF** is through the print dialog ("Save as PDF"), printed from a hidden frame.
  - Prose: @page size and margins. Header, footer and page numbers use CSS margin boxes,
    which only Chromium browsers honour (the Tauri app on Windows; Safari/WebKit leaves them
    off). Footnotes print as numbered notes at the end, matching the editor.
  - Scripts paginate themselves: 55 lines a page, the title page, "N." numbers from page 2,
    and "(CONT'D)" when a character speaks again after action. This gives the same pages
    in every browser.
- **Fountain**:
  - Export writes the title page keys and forcing marks where needed (`.`, `@`, `>`, `!`),
    act headings as `#`, page breaks as `===`, emphasis as `*` `**` `_`.
  - Import reads the title page, scene numbers, centered text, forced elements, notes and
    boneyard (both dropped).
- **Import**: the Writing rail has an **Import…** button under New document. It takes several
  files at once, into the current project or folder.
  - Word .docx (via the approved `mammoth`): headings, emphasis, lists, tables, links,
    pictures (saved into the space) and footnotes come across. Fonts and Word page setup
    don't; the document gets this app's defaults.
  - Markdown (with `[^n]` footnotes), HTML and plain text.
  - These arrive as kind Custom. Fountain arrives as a Screenplay with its title page.
  - Old .doc files give a message asking to save as .docx first. Outside pictures (web
    addresses) are dropped; only pictures stored in the space are kept.
- **Comments are never exported**: they're working notes for whoever has the file.
- **Whole-story manuscripts**: the planner's Manuscript Export menu adds PDF, Word, "Word,
  with scene titles" and (for script stories) Fountain, next to the earlier formats.
  - `manuscriptDocument()` builds one document from the plan: a title page, each chapter or
    part on a new page, and a break mark between scenes. Script stories run on as one script.
- Not yet: footnotes at the foot of each page (print and page view), and Final Draft (.fdx)
  files.

## D74 — One set of text sizes, and any size typed (2026-12-04)

- The toolbar and Page setup had different size lists (10–32 and 9–20). Both now use one box
  (`ui/SizeField`): type any size (halves allowed, 4–200 pt; "10,5" and "11pt" work), or pick
  from the set sizes 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72
  (`TEXT_SIZES` in `core/pageSetup.ts`). ↑/↓ steps to the next set size.
- In the toolbar, an empty box ("Size") means the document's size; the list offers it too.
- Page setup's field is now called "Text size", so it isn't confused with the paper size.

## D75 — Audit batches 1 and 2: fixes, and writing that knows its world (2026-12-04)

From the whole-app audit (docs/AUDIT.md).

- **B1. Whole-story exports use the story's page setup.** `storySettings()` takes the setup most
  of the story's scenes use (paper, margins, font, size, spacing, header, footer), or the first
  scene's if they all differ. A story still has no setup of its own (audit R3, later).
- **B2. "Add an event"**: `withArticle()` picks "a" or "an" for list names.
- **L1. @-mentions in writing.** Type "@" in any document (prose or script) for the same list as
  every other text box — entries, then "Create “…” as …". A mention is an inline `mention` node
  (`id`, `label`) that shows the entry's current name, softly underlined, with no "@", so the
  page reads as prose; exports print just the name. ⌘/Ctrl-click opens the entry; a mention of
  a deleted entry gets a dashed underline. An "@" followed by a space and no match (e.g. "@ noon")
  stays plain text; Escape closes the list until that "@" goes.
  - Entry pages' **Mentioned in** now lists the documents that mention the entry (with "×3" when
    more than once), above the entries. Derived from the text, never stored (`mentionedInWriting`).
- **L2. Scene tab.** Writing a scene, the side panel has a **Scene** tab (between Outline and
  Details): where it sits, title, summary, place, time, characters, purpose and notes, editable,
  the same as the story Overview's Scene Details; the expand button opens the full scene plan.
  Shown only for a scene's writing.
- **L3. ⌘K finds stories and writing.** New groups: **Stories** (by name) and **Writing** — by
  title (a scene's writing by the scene's name) and by the words inside, showing the words
  around the match. "Writing" is in Go to. The box always opens empty, and an empty "Go to"
  heading is no longer shown.

## D76 — Audit batch 3: room to work (2026-12-04)

- **R1. Slim story header.** The full header (cover, logline, genre, themes, conflict, progress)
  shows on a story's Overview only. On the working tabs (and when a scene is open) it becomes one
  row: a small cover, the title and the progress bar, with analytics behind an icon.
- **R2. Writing side columns take turns in narrow windows.** Below 80rem (about 1280 px) the
  documents list and the side panel don't both open: opening one hides the other, so the text
  column keeps its room. Wider windows show both as before. Nothing is saved differently — each
  still remembers whether it was open.
- **R3** (one page setup per story) became D77.

## D77 — One page setup per story (audit R3, 2026-12-04)

- A story (`Project.writing`) owns the page setup for all its writing: paper, orientation,
  margins, font, text size, line and paragraph spacing, indent, header, footer, page numbers,
  scene numbers and a script's title page (`STORY_SETUP_KEYS`). Each document keeps only how it's
  shown: Continuous or Page layout, and the width while writing.
- Which documents follow: any in a story or project (not a planning project) of the same sort of
  writing as the story — prose in a novel or short story, scripts in a screenplay, film or series.
  Stand-alone documents, planning projects and, say, a script inside a novel set up their own.
- **Nothing is migrated or removed.** A story never set up uses the setup most of its scenes have
  (`commonSetup`; scenes with no settings count too). The first change saves that setup plus
  the change on the story. Scenes' old settings stay where they were, unused, so moving a
  document out of the story brings its own setup back.
- Details shows "shared by all the writing in “…”"; changes are one undoable step on the story
  (`setPageSetup`). The title page of a scene in a screenplay is the story's, titled after it.
  New documents going into a story skip "Page setup…" and say they use the story's.
- Exports of one scene and of the whole story print with the story's setup.

## D78 — Audit batch 4: every space is whole (2026-12-04)

- **L4. The space overview shows the writing.** A **Writing** panel under the banner: today's
  words (against the daily goal), the streak, this week and the total; the four documents last
  worked on; and the stories (or planning Projects) with words and word-target progress.
  **Recent activity** lists writing too ("Started …", "Wrote in …"); the line under the title
  counts documents; Quick create starts with **New document**.
- **L5. A planning Project and its writing are one thing** (the user's choice). Each Project
  entry in a planning space has a writing record (`Project.entryId` → the entry, kind `plan`)
  that holds its documents and word target. It's made in the same step as the entry (undo
  removes both), renamed with it, and made for older spaces by database upgrade v14 and on
  import (`linkProjectEntries`). Writing lists planning Projects by name under Places (with a
  "Project page" button); the Project's page has a **Writing** section — its documents, words,
  target, "New document" and "Open in Writing". These records never show as stories
  (`storiesOf`); a Project in the trash leaves Writing unless it still holds documents
  (`writingProjects`).
- **L6. Cite a source.** In spaces with Sources, the writing toolbar has **Cite a source**: pick
  a source (or name a new one) and a footnote "Author, Title (Date)." goes in, remembering the
  source (`footnote.sourceId`). The source's **Mentioned in** lists the document. Citations
  survive export and import. Topics and sources mentioned with "@" are listed the same way (L1).
- **R7. Planning and research examples.** Examples now also offers "Planning example (a book
  fair)" — two projects with tasks, people, ideas, a meeting note and writing filed under each,
  with a word target — and "Research example (glass and light)" — nested topics, sources, notes
  and an essay citing its sources (`core/examples.ts`).

## D79 — Audit batch 5: time and arcs line up (2026-12-04)

- **L7. World events on the story's timeline.** A scene has an **Event** field (in its details
  and in the hub): pick the world event it shows, offering only Event entries. If the scene has
  no time yet it takes the event's "When". In **Chronological** order the timeline weaves in the
  space's dated events: an event sits with the scenes that show it, or with scenes at the same
  time, as a chip that opens the entry. Events no scene shows get their own dashed card between
  scenes, placed by date. Events with nothing to order by are left off. "N days later" gaps stay
  before any events in between. Continuity flags a scene whose event is in the trash
  (`chronology`, `worldEvents`, `pickEvent` in `core/storyTime.ts`; `PlanNode.eventId`, rekeyed
  on import).
- **L8. A character's arc is on their page.** The character page shows their arc from each story
  they're in: wants, needs, flaw, inner conflict, starts as and ends as, all editable and
  @mention-aware. It also shows their journey's turning points with links to the scenes. It is
  the same arc as the story's Characters tab, so editing either place edits both. Characters in a
  story with no arc yet get **Follow their arc**.
- **L10. One way of counting words.** Sprints now count words added, the same as Today and
  Progress, so cutting never takes any away. Older running sprints fall back to the old count.
  Each finished sprint remembers its space. Progress has a **Sprints** section listing recent
  sprints and the best pace, and the sprint dialog says how words are counted.
- **Clicking mentions and citations** (reported while working on this batch). A plain click on an
  @mention shows a small "Open … ↗" card under it; ⌘/Ctrl-click opens the entry straight away.
  Clicking a citation's footnote shows "Citation N" with **Open source**. Fixed a bug where
  saving a footnote's text dropped its source link. The research example made before D78
  already had title-only footnotes, which stay that way. A newly added example shows "Author,
  Title (Date)."

## D80 — Audit batch 6: pictures and maps (2026-12-04)

- **L9. A place and its drawn maps are linked.** A drawn map can say which place it shows
  (`MindMap.placeId`, set from **Map of** in the map's own panel). The map's header then reads
  "Drawn map of …" and links to the place. A Location's **Map** section lists its drawn maps to
  open (with their look), and offers **Draw a map of …**, which opens a new drawn map already
  linked, and **Use a drawn map…**. The map picture with pins is still there underneath. Taking a
  map off a place leaves the map itself. A place in the trash stops being shown as the map's
  place. The link is kept through export and import (`setMapPlace`, `placeOf`, `ownMapsOf` in
  `core/atlas.ts`).
- **L11. Pictures you already have are offered.** The storyboard offers each scene the pictures
  of who and what is in it (place and point of view first). The mood board offers the pictures of
  the story's cast and places, starting with those in the most scenes; a picture added there is
  captioned with the entry's name. Clicking one adds the same picture, shared rather than copied
  (`core/pictures.ts`, `PictureIdeas`).
- **R4. A compact storyboard.** Scenes with pictures keep their full picture strip. Runs of scenes
  without any sit together under their act as small tiles, each with Add, a drop target for
  pictures, and up to three suggestions.
- **R5. Maps open readable.** A map or plot board fits itself on opening but never below 75% zoom.
  A bigger board opens at its top-left corner, below the toolbar, and **Fit to screen** still
  shows all of it.

## D81 — Audit batch 7: polish (2026-12-04)

- **R6. One name for each thing.** A document's "Kind" is now **Format**, as it is for a story.
  The story tab "Characters" is now **Arcs**, since it shows their arcs, and "Scenes" is now
  **Scene board**. The scene hub uses the scene panel's labels: Where, When in the story and
  Who's in it.
- **R8. Writing's Recent list.** It now says "What you've opened or written in lately". When two
  or more empty "Untitled" documents are lying around, Recent and All offer to **Move them to the
  trash**, with Undo.
- **R9. ⌘K starts fresh.** This turned out to be fixed already: the palette clears its search
  each time it opens. Checked again here.
- **R10. Lists alike.** Every entry list with at least one entry has the same filter box. It used
  to appear only from six entries up, so Locations had one and Events didn't.
- **P1. Settings.** Under Appearance, **Text size** (Standard, Larger, Largest) scales the whole
  app. **New documents** sets a default font, text size, paper and view, which the New document
  page setup starts from. Scripts keep their standard font and size, and writing in a story
  follows the story's setup. **Keyboard shortcuts** opens the list. All of these are kept on
  this computer (`app/preferences.ts`).
- **P2.** The New map dialog describes a Drawn map as drawing the world.
- **P3.** No text is smaller than 12px. Badges, chips, scene numbers and initials are 12px, and
  small avatar circles are slightly larger so the initials fit.
- **P4.** The Subplots tab badge reads "1 open", and its tooltip explains it: clues planted but
  not paid off yet.
- **P5.** The overview banner without a cover is a plain tint. The thin line icon on it looked
  like a glitch.
- **P6.** Connections wrap long names and wordings instead of cutting them off or scrolling
  sideways.
- **P7.** Note previews show mentioned names without the "@".

## D82 — Encouragements removed (2026-12-04)

- At the user's request, the encouragements feature (D59) is gone. This was the daily line on a
  story's overview, with built-in lines, optional verses and your own favourites, plus its
  Settings panel. Its code and tests are deleted, and its saved choices are cleared from the
  computer the next time the app opens. Nothing in any space was stored by it, so no space
  changes.

## D83 — Nothing goes missing: stories, scenes and versions in the Trash (2026-12-04)

Audit pass 2, batch 8 (S1, S2, S8; part of S10).

- **Removing a story moves it to the Trash** with its writing and its maps (plot boards, drawn
  maps). Its entries still move to the shared world so nothing else loses them, but the story
  remembers which ones (`Project.sharedEntryIds`) and takes them back when restored, unless
  they've been moved somewhere else since. The Trash shows the story as one row ("Story, with
  7 documents and 1 map"). Deleting it for good also deletes its plan versions and any of its
  writing or maps in the Trash; its entries stay.
- **Deleting a scene moves it to the Trash** with the writing for it. The plan keeps it in
  `trashedScenes` with where it sat, and Restore puts it back in the same place (or at the end
  of the outline if that chapter is gone). The row shows how many words were written.
- **Deleted plan versions show in the Trash** and can be restored. Deleting one for good leaves
  the writing for its scenes in Writing.
- Things trashed together share one time, so a restore brings back exactly what went with it.
  Writing trashed on its own before stays in the Trash.
- New `core/trash.ts` holds this and the list the Trash page and the sidebar count share (the
  sidebar badge counts a story once, not each of its documents).
- Trash rows say "moved here 3 minutes ago" instead of "deleted"; the library trash says the
  same. Drawn maps show a map icon. Restore and Delete forever buttons name what they act on
  for screen readers. "1 words" now reads "1 word" in Writing.
- Toasts say "Moved … to the Trash" with Undo for stories, scenes and versions.

## D84 — Undo says what it does (2026-12-04)

Audit pass 2, batch 9 (S3, S5).

- **The Undo and Redo buttons name the step.** The tooltip reads "Undo Rename — Nell Harrow
  (⌘Z)", or "Nothing to undo". The name comes from what the step changed (an entry, a
  document, a story or its plan, a map, an entry type), looked up as it is now
  (`core/undoSubject.ts`). Screen readers hear "Undo" with the step as its description, so the
  button's name stays short.
- **Undoing says what it did.** "Undid: Rename — Nell Harrow-Quill", the same for ⌘Z and for
  Redo. If the change is on another page, the message has **Show**, which opens it, so nothing
  changes out of sight.
- **One clear Undo while writing.** The editor's own buttons are "Undo typing" and "Redo
  typing"; the top bar's Undo is for everything else and now says what that is.

## D85 — Copies, names and the Trash in continuity (2026-12-04)

Audit pass 2, batch 10 (S4, S6, S7, S9, S11; S10 and S11 were mostly false alarms).

- **Continuity names a trashed entry once.** Instead of one item per scene ("Scene 3 points at 2
  entries that were deleted"), it says "Nell Harrow is in the Trash but still in 14 scenes",
  lists the scenes, and has **Restore Nell Harrow**. Entries deleted for good are one item:
  "An entry that was deleted for good is still in 3 scenes."
- **A copy says it's a copy.** A space restored from a snapshot or duplicated remembers what it
  was copied from (`Space.copyOf`). Its overview shows "This is a copy of “Wrenfield” as it was
  on Fri, Dec 4, 7:00 PM, restored from a snapshot. The original is unchanged…" with **Got it**
  to dismiss. Restored copies are named with the time too ("restored from Dec 4, 7:00 PM").
  Importing a file never carries the note over.
- **The overview's space name wraps** instead of being cut off with "…".
- **No two spaces share a name.** Imports, copies, restored snapshots and examples get
  "(copy)", then "(copy 2)", "(copy 3)"… (`core/spaceNames.ts`). A copy of a copy doesn't stack
  "(copy) (copy)". Renaming a space or making a new one is still the person's choice.
- **Duplicate** is in a space's menu in the library (a full copy, named "(copy)", with the
  note above) and in an entry's options menu (its fields, pictures, pins, songs and
  connections both ways, named "(copy)", in the same story or the shared world).
- The manuscript's word goal shows "under 1%" instead of "0%" once there are words.
- S10's unnamed character links and S11's "of 0%" turned out to be how the testing tool read
  the page (it skips link text and input values); every link has a name and the goal shows.

## D86 — Export PDF makes a real .pdf file (2026-12-04)

Export → PDF used to open the print dialog, which wasn't what anyone expected. It now saves a
.pdf file straight away, for a single document and for a whole manuscript.

- Made in the browser with **pdfmake** 0.3.15 (MIT, exact version). Like Word export it loads
  only when someone exports a PDF: an 830 KB chunk (about 310 KB zipped) plus three small font
  files. App start-up size is unchanged.
- It uses the three fonts every PDF reader has: serif choices (Georgia, Times, Garamond,
  Palatino) come out in **Times**, sans choices (Inter, Helvetica) in **Helvetica**, typewriter
  and scripts in **Courier**. Files stay small (a 90,000-word novel is about 900 KB and 245
  pages, made in about a second) and look the same everywhere. These fonts only have Western
  European letters; anything else is folded to its plain letter ("ā" → "a") or shown as "?".
  Embedding full fonts (for other alphabets, or to match the screen font exactly) is a possible
  later step.
- Prose follows the page setup like the Word export: paper, orientation, margins, size, line
  and paragraph spacing, book indents, header, footer, page numbers, headings (never alone at
  the bottom of a page), emphasis, links, lists, quotes, scene breaks, tables (with merged
  cells), pictures and page breaks. Footnotes are numbered at the end, as when printing.
- Screenplays use the same page breaks as the screen and the Word file (the screenplay rule):
  Courier 12, industry indents, a title page, "2." top right from the second page. A full
  page is exactly 54 lines, so the bottom margin has 2 points of slack to keep rounding from
  spilling the last line onto a page of its own (tested).
- **Print…** stays as its own item at the end of both Export menus, for people who want paper.

## D87 — Page layout settles, and switching views keeps your place (2026-12-04)

Fixes audit W1 and W2 (long documents in Page layout).

- **W1, the layout that never settled.** A block that starts a page used to have its top
  margin removed by CSS. Measured without its margin it seemed to fit on the page before, so it
  moved back, got its margin again, and moved forward — about 95 times a second, for good. That
  kept the computer busy and made leaving the document take 8–15 seconds. Now every block keeps
  its own margin, and the gap before a new page takes it back with a matching negative margin
  (`push` in the page break), so a block measures the same on whichever page it lands. As a
  safety net, if nothing was typed and the layout would only flip back to the one before, it
  stays put. On the 90,000-word test document: no updates while idle (was about 285 in 3
  seconds), and leaving takes 0.1 seconds.
- **W2, the empty space after the last page.** Pages drawn smaller to fit the column still took
  their full size underneath, about 110,000 px of blank scrolling. The page frame now clips to
  the drawn height (`overflow: clip`, with room for the shadow; sideways scrolling when zoomed
  in still works).
- **Switching views keeps your place.** The text at the top of the screen is noted as you
  scroll. After switching between Continuous and Page layout it is brought back to the top, and
  followed for up to a second while the pages settle. It stops at once if you scroll yourself.
  Checked both ways on the long document: the same line stays at the top.

## D88 — Scripts stay readable, the panel folds on small windows, pasting isn't writing (2026-12-04)

Fixes audit W3, W4 and W5.

- **W3, script text too small.** A script page shrinks to fit the column, and it could shrink
  to 9 px. It now stops at 14 px (12 pt, 16 px, when there's room). In a narrower column the
  page scrolls sideways, so the layout stays true to the printed page.
- **W4, the side panel on small windows.** At 64rem (1024 px) wide or less, the outline,
  details and history panel starts folded away so the writing keeps its room. Its button
  brings it back for as long as you want it. On a wider window your remembered choice
  applies again.
- **W5, pasting counted as writing.** Words pasted or dropped into a document no longer count
  toward today's words, a streak or a sprint. Before, pasting a 90,000-word draft made "Today
  90,060", and moving a paragraph with cut and paste counted it twice. Typing still counts as
  before. Words you write elsewhere and paste in aren't counted; that keeps the rule simple,
  and the totals for each document and story still include them.

## D89 — Maps: ready to type, room for names, inner maps nest (2026-12-05)

Fixes audit M1, M6, M8 and M10. M9 stays as it is on purpose (see R5).

- **M1, new Branches map ignored the keyboard.** A new Branches map now selects its first
  idea and takes focus, so Tab adds a branch and Enter a sibling straight away.
- **M8, clicked-in objects covered names.** When you click to add an icon or an entry, the
  free-spot search now counts the name under each object, and under the new one, so no
  name ends up under another object.
- **M6, inner maps.** A map made from an unnamed icon takes the icon's name ("House")
  instead of "Untitled place". In the sidebar, maps opened from another map sit under it:
  shown nested while that map (or one inside it) is open, otherwise as "N maps inside".
  Moving a map to the trash says its inner maps stay in Maps; they move to the top level and
  nest again if it is restored.
- **M10, one name.** "Mind map" and "Branches" are now "Branches map" everywhere (map badge,
  Trash). The story dashboard says "New map" and "Open Story Map".
- **M9, kept.** The plot board opens at a readable size at its start rather than shrunk to
  fit, as decided in R5.

## D90 — Maps belong to stories (2026-12-05)

Fixes audit M3.

- **Choosing a story.** New map has a Story choice (shown when the space has stories). It starts
  on the story you're looking at: from a story's page, one of its maps, or its "New map" quick
  action. Any map except a plot board can change its story later from the small "For …"
  choice beside the map's kind in its header. Undo works as usual.
- **Where a story's maps show.** On the story's page, under "In this story" (planned or not),
  and on its Story Map tab as "Other maps for this story". In the sidebar, once two or more
  stories have maps, each story's maps sit under its name, with the rest under "Not in a story".
- **Plot boards stay separate.** `storyId` now means "the map is for this story"; drawn maps
  already used it that way. A plot board is marked `plotBoard: true`. Boards made before this
  have no marker, so a whiteboard or branches map with a story and no marker still counts as
  one, and every map given a story another way says `plotBoard: false`. No data upgrade is
  needed, and old backups import as they are. A copy of a plot board is just another map for
  the story. Only the plot board gets plan cards and "From the plan".
- **Trashing a story** takes its maps with it, as before ("moves to the Trash with its writing
  and maps"), and restoring brings them back. Maps now chosen for a story follow that rule too.

## D91 — Maps leave the app: picture, PDF, print (2026-12-05)

Fixes audit M2.

- **Where.** Map options (the ⋯ on any map) now start with "Save as picture (PNG)", "Save as PDF"
  and "Print…". All three work for drawn maps, Branches maps, whiteboards and plot boards.
- **What's in it.** Everything on the map, framed to fit with a little room round the edge,
  whatever part of the map is on screen. Editing marks stay out: selection, handles, the
  drawing preview and the "opens a map" badges. Hidden layers stay hidden, and names follow
  the map's "show names" setting.
- **Always the light theme**, even when the app is dark, because a map for the front of a book
  or for printing should be dark ink on a light page. Drawn maps keep their own ground and
  colours.
- **Size.** Pictures are drawn at twice the map's size. Very large maps are kept within
  8000 px a side (and 40 million pixels), so the computer doesn't run out of memory. The PDF
  is one Letter page turned to suit the map's shape, with the picture as large as fits inside
  half-inch margins. Print uses the same picture.
- **How, without a new library.** The map is copied into a hidden frame lit with the light
  theme, each element's look is written onto it, pictures and the Inter font are carried
  inside, and the result is drawn as an image. Branches maps and whiteboards are HTML cards,
  so they go in through an SVG `foreignObject`. Words that fit on one line on screen stay on
  one line in the picture, because text can come out a hair wider. The `html-to-image`
  package does the same job, but adding packages is asked about first, and this needed only
  about 300 lines. Nothing leaves the computer.
- **Limits.** Some browsers won’t let a page read back a drawing of HTML. There
  the picture and the PDF say so and suggest Print.

## D92 — Drawn maps on small windows and keyboards (2026-12-05)

Fixes audit M4, M5, M7 and M11.

- **Names stay readable when zoomed out (M11).** On a drawn map, names of objects, lines and
  areas never shrink below about 11 px on screen, and grow at most to three times their set
  size. They sit just below their object (or above, where set) so a bigger name doesn't cover
  it. Zoomed far out, neighbouring names may overlap; zooming in separates them. Pictures,
  PDFs and prints (D91) keep names at their true size on the map.
- **The library leads with what fits the look (M7).** A floor plan's library opens on Inside
  (furniture and fittings), with "Room / floor" and "Wall" first among areas and lines. A town
  leads with Buildings, then streets and roads, then districts. Other looks keep the usual
  order. Nothing is hidden; only the order changes.
- **Panels fold away on small windows (M5).** Below 64rem (1024 px) wide, the library and the
  details panel fold away, and the toolbar gains "Show the library" and "Show details".
  Selecting an object opens its details. Below 52rem only one panel shows at a time, so the
  map keeps most of the window. The library's tabs now share the width evenly and fit. The
  narrow-window check is now one shared hook (`useNarrow`) used by Writing and maps.
- **Keyboard and screen reader (M4).** The map is one stop in the Tab order, named with the
  map's title and how many objects it holds, with a short hidden hint on the keys. On the
  map, Tab and Shift+Tab step through objects in reading order (top to bottom, left to right),
  moving the view to each and announcing "Name, kind — 3 of 8". Past the last (or first)
  object, Tab moves on out of the map as usual. Enter opens details with the Name field ready
  to type; Escape from details returns to the map. Arrow keys move the selection as before
  (Shift for bigger steps), Delete removes it, and ⌘A selects all. Locked and hidden objects
  are skipped.

## D93 — Pages that tell the truth (2026-12-05)

Fixes audit E1, E3, E6, G1, G2 and N1.

- **Ideas show their one line (E1).** An idea's page now has the description line under its
  name ("The idea in a line…"), the same line the Ideas board shows on its card. Notes and
  rules still go straight to their bullets.
- **An idea that became a project (E6)** offers "Open the project" instead of "Turn into a
  project" again. That includes an idea that "became part of" an existing project.
- **A group counts its leader (G1).** The leader is listed once, at the top of Members, and
  counted with everyone else.
- **Roles carry through (G2).** A member's role or rank from the roster ("Lapsed novice")
  shows beside them in the group's Connections, and beside the group on their own page. With
  no role written, it still says "member".
- **What a note mentions (N1).** An entry's @-mentions now show on its own page too, in a
  "Mentions" card ("This mentions", then "Writing" and "Mentioned in" when there are any).
  Entries already connected by "Add" aren't listed twice. Connections no longer says
  "Nothing connected yet" when the page mentions things; it points to Mentions.
- **Labels keep their words whole (E3).** A connection's label ("involves", "became part of")
  stays on one line, up to almost half the panel; the name beside it wraps instead.

## D94 — Tasks and people for planners (2026-12-05)

Fixes audit E2, E4 and E5.

- **A project's tasks show when they're due (E2).** Each open task on a project's page shows
  its priority and due day (late ones in red), as the Tasks list does, and open tasks are
  sorted soonest first, with undated ones after and done ones last. The chips are one shared
  piece (`TaskChips`) used by both.
- **Ticking off a task says so (E4).** "Done: Print posters" with Undo, because a ticked task
  leaves the list (into the folded "Done"). Ticking a task on its own page needs no message:
  the big tick is right there. Unticking needs none either.
- **People in planning spaces (E5).** A person's tasks, projects and ideas are listed under
  their own headings instead of "Other"; the panel is called "Connections" once it holds
  anything besides people ("People in their life" otherwise). Playlists are only offered in
  story worlds (one already made still shows). The pictures hint talks about a real person:
  "A photo, or anything that helps you remember them."

## D95 — Keyboard and screen readers, app-wide (2026-12-05)

Fixes audit K1 and K2.

- **Skip to content (K1).** The first Tab on any page shows "Skip to content" at the top left;
  Enter moves straight into the page, past the sidebar and top bar (32 stops on a space).
  It sits over the app's name only while it has focus.
- **Window titles (K2).** The window title names the page, then the space: "Dana Ortiz —
  Spring Book Fair — Story Studio", "People — …", "Overview — …", "Settings — Story Studio".
  Browser tabs and history can tell pages apart, and screen readers announce the page's name
  when you arrive (renaming the page you're on updates the title quietly).

## D96 — Page headings, and a project map with only tasks (2026-12-05)

Fixes audit K3 and E7, found while fixing batches 17–19.

- **Every page has a heading (K3).** Entry, story, map and writing pages show their name in an
  editable field, which screen readers don't treat as a heading, so those pages had none to
  jump to. Each now has a hidden heading with the page's name ("Untitled …" when it has
  none). The Characters and Projects workspaces get one too ("Projects"). Nothing on screen
  changes.
- **A project's map with only tasks (E7).** Tasks stay off the connections map (D44), so a
  project with tasks but nothing else said "Nothing connected yet". It now says "Only tasks
  so far — they're listed on the right", and that people, ideas and notes connected to the
  project or one of its tasks show on the map.

## D97 — Research topics that gather, and app-wide fixes (2026-12-05)

Fixes audit pass 3: T1–T3 and A1–A4.

- **A topic gathers from its sub-topics (T1).** "Everything on this topic" now also lists what
  its sub-topics hold, at every depth, each marked "in Colour in glass" (or whichever
  sub-topic it came from), after what's on the topic itself. A broad topic is the place to
  see everything under it.
- **Writing, and not the topic's own family (T2).** Writing that mentions the topic (or a
  sub-topic) is listed there too, as "pieces of writing". The topic's parents and sub-topics
  are left out of it, and out of Connections (T3): the trail at the top and the Sub-topics
  card show them. The gathering is one core function, `topicHub`, with tests.
- **The ⋯ on a space card (A1)** no longer covers the date beside it; the date moves to its
  own line when there isn't room.
- **The Idea button goes to Ideas (A3)** in a space that has an Ideas board, starting at the
  first stage ("Spark"). Spaces without one still save to Notes.
- **Settings, Your data (A2)** says when you last backed up on this computer (or that you
  haven't), and links to Import on the Spaces page for bringing a backup back.
- **⌘K shows why an entry matched (A4):** when the words are inside it rather than its name,
  the words around the match show under the name, as they do for writing.

## D98 — Omnia, and the desktop app (2026-12-05)

- **The name is Omnia** (Latin for "everything"). Every name people see says Omnia: the
  sidebar, window titles, messages, backup file names ("Omnia backup …zip"), and the author
  written into Word and PDF files. Internal names stay as they were so nothing is lost: the
  storage on each computer is still called `story-studio`, and files still carry
  `story-studio/space` and `story-studio/backup`, so every backup and `.storyworld` file made
  before opens as before.
- **The mark:** an O for "everything" with a gold star for an idea, on the app's violet. One
  drawing (`src-tauri/app-icon.svg`) makes the app icon at every size (`npx tauri icon`), the
  browser tab icon (replacing Vite's default) and the sidebar mark.
- **Desktop app (Tauri 2).** `src-tauri/` wraps the same app in a window (1280 × 820, no
  smaller than 720 × 520). Its ID is `app.omnia.desktop`, which must never change: the app's
  storage is kept under it. `npm run desktop` opens it while working on it;
  `npm run desktop:build` makes the installer on this computer.
- **Saving files on the desktop.** Download links don't work in a desktop window, so there
  `saveFile` opens a real Save window (Tauri's official dialog and file add-ons) and writes
  the file where you choose. Backups, exports, Word, PDF, map pictures and manuscripts all go
  through it. "Backed up" and similar messages now appear only once a file is actually saved,
  not when you cancel. The app may only write a file you picked in that Save window.
- **Installers for free (D2).** `.github/workflows/release.yml` builds a Mac download (one
  `.dmg` for Intel and Apple-chip Macs) and a Windows installer on GitHub's computers when a
  version tag (like `v0.1.0`) is pushed, into a draft release to check before publishing.
  Not signed (no paid certificates), so INSTALL.md walks through the one-time "unidentified
  developer" / "Windows protected your PC" step, and how to bring work across from the
  browser with Back up and Import (the browser and the app keep separate storage).
- **Not yet:** automatic updates (needs a signing key made once and kept as a GitHub secret),
  and checking Print in the desktop window, where browsers' print can behave differently.

## D99 — The first real desktop build (2026-12-05)

**What happened.** Omnia built as a Mac app (13 MB) and was opened and tried.
It starts, keeps your work after quitting and reopening (the desktop app has its
own storage, separate from the browser), and Back up opens a normal Mac Save
window.

**Print didn't work, now fixed.** On a Mac the desktop window only lets the
window's own print reach the print system; Omnia printed from a hidden frame,
so nothing happened. In the desktop app the page now goes into the window
itself — never seen on screen, and the only thing printed — and the window's
print is used (with the print permission added). Checked: the map's Print opens
the Mac print window showing only the map. The browser keeps the old way.

**Saving checked.** A backup saved from the Save window holds the whole sample
space (13 entries, 11 links, the map and plan): about 5 KB, since each space
inside is itself packed small (27 KB of data). The Mac print window chooses
the page direction itself, so a wide map may need "Landscape" picked there.

## D100 — On GitHub, with automatic updates (2026-12-05)

**Where it lives.** The code is public at github.com/studiosibley-bit/omnia. Public
because GitHub's free build computers have no limits for public projects, downloads
need no sign-in, and updates can be fetched without a password. Stories are never
in it; they stay on each computer. `main` is the published branch.

**Updates.** The desktop app asks GitHub for `latest.json` from the newest
published release a few seconds after opening. If there's a newer version it
offers **Update and restart**; Settings → Updates shows the version and can check
any time. Each update is signed: the app only installs versions carrying Omnia's
signature. The signing key lives at `~/.tauri/omnia.key` on the Mac and as the
GitHub secret `TAURI_SIGNING_PRIVATE_KEY`. **If that key is lost, copies already
installed can never update again** — keep a copy somewhere safe. On Windows the
update installs with a small progress window and no questions.

**Links.** The desktop window can't show other websites, so clicking a web link
(a song, a website on an entry) now opens it in your own browser. Links inside the
writing editor still just place the cursor.

**Privacy note.** PRIVACY.md, in plain words: nothing is collected; the only thing
sent is the update check, and only from the desktop app.

## D101 — New examples, one for each kind of space (2026-12-06)

**What changed.** The welcome screen no longer has "Explore a sample world". The old
examples (The Tidelands, Wrenfield, Spring Book Fair, Glass and Light) are gone from
the Examples menu; any copies already made stay where they are. In their place are
three new ones, each filling in everything that kind of space can hold:

- **The Lantern Coast** (story world): eight characters with portraits, places with
  pictures and a pinned chart, groups with crests, every kind of lore, events, notes;
  a planned novel (acts, chapters, scenes, threads, clues, arcs, drafts with earlier
  versions, plot board, moodboard, playlist, word target) with two things left for the
  continuity checks to find; a screenplay; letters with comments; a writing log; a
  branches map and two drawn maps, one leading into the other.
- **The Hollis Family Reunion** (planning): people, projects at every status, tasks
  (one overdue), ideas at every stage, a cookbook with recipes and a word target, an
  invitation with comments and an earlier version, a whiteboard schedule, a brainstorm
  and a camp map.
- **Lighthouses** (research): topics inside topics, sources with real links and key
  points, notes that mention them, an essay citing its sources in footnotes, a journal
  with comments, a template, a whiteboard, a brainstorm and a map of the lights.

**Where.** Examples is a button on the welcome screen and in the library's header, so
someone brand new can still find them.

**Pictures.** The examples' pictures are drawn by the app itself (no downloaded art):
each is a small drawing turned into an ordinary stored picture when the example is
made, so it exports, backs up and deletes like any picture you add.

**Tests.** Each example is checked to fill every field of every entry, draw every
picture it uses, and include maps, writing, comments and a template.

## D102 — Import a story you've already written (2026-12-06)

**What it does.** In a story world, the overview has **Import a story**. Choose one file
or one file per chapter (Word, text or Markdown; Google Docs via Download → Word). Omnia
splits it into chapters, finds the names in it, and shows a checklist where each name is
marked **Character**, **Place** or **Skip**. Then it makes the story, a chapter in its
plan for each chapter, a document holding each chapter's words (formatting and scene
breaks kept), and the marked characters and places.

**Only chapters, characters and places.** At the user's request, nothing else is
guessed: no scenes, no parts, no "who's in which chapter", no descriptions. The writer
sets those up by hand. Part headings ("Part One") are left out, and the writer is told
so they can add parts themselves.

**How, without AI.** Everything happens on the computer, for free:

- _Chapters_ come from headings and lines like "Chapter 3", "Prologue", "IV" or "Twelve".
  With none of those, short all-bold lines are taken as chapter titles (when there are at
  least two). When
  "Chapter" headings exist, a bigger heading above them is the book's title (left out if
  it's short, and the writer is told). "Chapter One" followed by a subtitle becomes one
  name. A file with no chapter headings comes in as one chapter, named after the file.
- _Names_ are capitalised words that turn up at least twice. Ordinary words are left out:
  a list of common ones ("And", "I'd", "I'll", with curly or straight apostrophes), and
  any word that starts sentences but also appears in lower case ("Later", "Old"). Short
  forms fold into full names ("Mara" into "Mara Quill") when there's only one match. A
  name that people speak, own or act ("said Bram", "Mara's", "Nell nodded") reads as a
  character; one that follows "in", "to" or "toward", or has a word like Harbour or
  Tower, reads as a place; one that's mostly "the Council" starts as Skip. Shouted words
  and abbreviations ("NO", "TV") and nationalities ("English") aren't suggested.
  These are only guesses, which is why the checklist comes first.
- A name that exactly matches a character or place already in the world isn't made again.

**Why not AI.** It would cost money each time and send people's stories to an outside
company, which breaks both the zero budget and "your work is never sent anywhere". A
model that runs on the computer is a multi-gigabyte download and slow on older laptops.

**Undo.** The whole import is one step: Undo removes all of it.

## D103 — Writer review, first fixes: safe words and true names (2026-12-07)

The writer's review (docs/WRITER-REVIEW.md) found four bugs and set a Priority 1 list.
This round fixes all four bugs and adds the first P1 item.

**Automatic backups (P1-1).** In the desktop app, a backup of everything (the same file
as "Back up everything") is written to **Documents/Omnia Backups** on its own. It runs
at most once an hour while you work, and when you switch away from Omnia after at least
10 minutes. It only runs if something changed since the last one. It keeps the newest 10,
plus the newest of each day for 30 days. Older ones are deleted, but only files with
Omnia's own backup names; nothing else in the folder is touched. Settings → Your data
shows the folder and when the last one was made, with **Show the folder**, **Back up there
now**, and an On/Off switch (on by default). A folder in Documents was chosen because
people can find it, and iCloud or OneDrive often sync it, which gives an off-computer copy
for free. Restoring is the same as for any backup: Import on the Spaces page.

- The window may only make, list, write and delete files inside that folder. Its
  permissions are scoped to `$DOCUMENT/Omnia Backups` and nothing wider.
- A failed backup never interrupts writing. It's logged, and Settings shows the last
  good one.
- Automatic backups also count as backups for the weekly reminder, so the reminder only
  shows when they're turned off.
- The browser version can't write to a folder, so it keeps the weekly reminder.
- "Back up when quitting" wasn't added. Backing up when you switch away covers most of
  it without slowing down closing the window.

**Current names everywhere (B1).** A mention stores the name the entry had when you
linked it. The editor always showed the current name, but exports, the Manuscript tab,
and copy and paste used the stored one. So after renaming Bram Hollow to Bram Hale, a
Word file still said "Bram Hollow". Now everything that leaves the editor uses the
current name (`withCurrentNames`), and the stored name is only a fallback for entries
that are gone. Stored text isn't rewritten on rename, so undo and open editors are
unaffected.

**No space before punctuation (B2).** Choosing a name from the @ list still adds a space
so you can keep typing. But if the next thing you type is punctuation (. , ; : ! ? and
closing quotes or brackets), it takes that space's place: "Bram." rather than "Bram .".
No space is added if punctuation or a space already follows.

**Laptop layout (B3, B4).** Long theme tags on the story header shorten with "…" (the
full tag shows on hover) instead of spilling into the Progress box. A screenplay page
now shrinks to 12 px type (it was 14 px) and has a little less padding at the sides. So
a whole Letter page fits a 1440-px window with the side panel open, with no sideways
scrolling. Narrower than that, it still scrolls sideways.

## D104 — Mentions that read like prose, and other names (2026-12-07)

Writer's review P1-3. Until now, @-linking a name always put the entry's full name in
the sentence: "@Wren" became "Wren Calloway". Writers don't write that way, so they
stopped using @, and everything built on mentions went without.

**A mention can say something other than the full name.** It still links to the entry,
and the entry's name is still kept (`label`). It can also hold its own wording
(`shown`). The page, word counts, copy and paste, and every export print that wording.
Renaming the entry doesn't change it, because it's the writer's choice of words. With no
wording of its own, a mention shows the entry's current name, as before (D103).

- **Typing keeps your words.** "@Wren" chosen from the list gives "Wren". "@calloway"
  gives "Calloway". A partial word like "@Wr" still gives the full name, as does typing
  the whole name.
- **Clicking a mention** shows a small card: **Open Wren Calloway**, and **Text says**
  with the full name, the first name, the entry's other names, and **Other…** for any
  words ("the girl"). Picking the full name clears the wording. Hovering shows
  "Wren (Wren Calloway)".

**Other names ("Also called").** Every entry has an **Also called** line under its name
(a list like tags), for nicknames, titles and short forms: "Gran", "the lamp-girl". The @
list finds an entry by any of them and shows which one matched ("Wren Calloway ·
'the lamp-girl'"). Choosing it puts that name in the text. Search (⌘K) finds them too.
When **Import a story** makes a character, the short forms it was found by ("Mara" for
Mara Quill) become its other names. Stored as `aliases` on the entry: optional, so older
files and backups load as they are.

## D105 — A reading column, typewriter scrolling, dim the rest (2026-12-07)

Writer's review P1-4. Prose ran across the whole writing area, about 154 characters a
line in Focus on a laptop. Comfortable reading is 60 to 75.

**A reading column in Continuous view.** Prose in Continuous view is now set in a
**Reading column** by default, about 70 characters a line (33em, measured at 65 to 73 in
Georgia). That's true in Focus and out of it. This replaces D71's full-width default, at
the user's request: "the column could be just for the continuous mode". It's still not a
card: the page is unboxed and the margins just grow. **Full**, Wide, Medium and Narrow
are still in Details → "Width while writing", and a document that chose one keeps it.
Page layout (paper and margins) and scripts set their own line length, so they're
unchanged. Documents only store the settings that were changed, so every document that
never picked a width gets the column.

**Two Focus options**, as buttons in Focus's faded top bar, remembered on this computer:

- **Typewriter** (on by default): the line you're typing stays in the middle of the
  screen. It follows typing and moving with the keys, but not clicks, so clicking
  somewhere doesn't make the page jump. There's room below the last line so it can sit
  in the middle too.
- **Dim the rest** (off by default): every paragraph fades except the one you're in. A
  small editor add-on marks the current paragraph (`doc-current`). No new dependencies.

## D106 — Start writing without planning first (2026-12-07)

Writer's review P1-5. A new story showed only structure cards, so anyone who'd rather
discover the story by writing it had to pick a plan before typing a word.

**Start writing.** A new story's "Plan this story" box now opens with **Rather just
write?** and a **Start writing** button, above the structure cards ("Or pick a shape to
start from…"). It makes a blank plan with **Chapter 1 → Scene 1** (just a scene for
formats without chapters) and opens the editor on it. The plan can be shaped later; the
Outline and every other view show the chapter and scene as usual.

**The same button in an empty Manuscript.** When a plan has no scenes yet (a fresh Three
acts, say), the Manuscript says "Nothing written yet. Start with a blank page, or add
scenes in the Outline." with **Start writing**. It adds the chapter and scene at the end
of the plan, after the acts.

**Add a chapter from the editor.** For novels, the scene list beside the editor has an
**Add a chapter at the end** button next to "Add a scene at the end". It makes
"Chapter N" with one scene and opens it, so a writer never has to visit the Outline.

One shared step does all three (`startWriting` in core/manuscript), and it's one undo.
The novel's empty-page hint is now "Write this scene — just start typing…", since
"Chapter one begins here…" was wrong on every scene after the first.

## D107 — Smart punctuation (2026-12-07)

Writer's review P1-6. Typed quotes were straight (" and '), and "--" stayed two hyphens.
Manuscripts need curly quotes and real dashes, and fixing them by hand later is easy to
get wrong.

**As you type,** in every document except scripts:

- " and ' become curly. They open (“ ‘) at the start of a paragraph or after a space or
  an opening bracket, and close (” ’) everywhere else, so "It's" gets an apostrophe.
  After a dash a quote closes, because that's usually cut-off speech ("Wait—").
- Two hyphens become an em dash (—), and three dots become "…".
- **Backspace straight after** puts back exactly what you typed, for inches (5") or a
  straight quote you meant.

**Settings → Writing → Smart punctuation**, On or Off, kept on this computer (on unless
turned off). It's checked as you type, so it applies at once, even in documents already
open. Scripts (screenplays, stage plays) build their own editor and always keep plain
punctuation, as screenplay format expects.

**No new dependency.** The review suggested Tiptap's Typography extension (it needed a
yes). Instead it's six input rules of our own (`editor/smartPunctuation.ts`) on Tiptap's
built-in input-rule support, which also gives Backspace-to-undo. Text that's pasted or
imported is left as it is; only typing changes.

## D108 — Room to write on a laptop (2026-12-07)

Writer's review P1-7. At 1024 px the app's sidebar, the scene list and the toolbar left
about 520 px for the page, a screenplay page scrolled sideways, and character names
wrapped in the middle ("Wren / Calloway").

**Hide the sidebar: ⌘\ (Ctrl+\ on Windows), or the button at the far left of the top
bar.** It works on every page, even while typing, and is remembered on this computer.
The top bar stays, so search, undo and the rest are still there. On a 1024-px screen this
gives a screenplay page room to show whole at 14 px type, and the Characters page room
for its profile panel. It's listed with the other shortcuts (press ?). Below 52rem the
sidebar is already out of the way, so the button hides there.

**Screenplay pages shrink further before scrolling.** The smallest script type is now
10 px (it was 12 px, D103), so a whole page fits more laptop layouts. At exactly 1024 px
with the sidebar and the scene list both showing, it's still about 5 px too wide; hiding
either one fits it. Prose in Page layout already shrank to fit any width.

**Names stay on one line** in the Characters list, shortened with "…"; the full name
shows on hover. Long theme tags on the story header were already done in D103 (B3).

## D109 — A full-length book stays quick (2026-12-07)

Writer's review P1-8. The examples are small, so nobody knew how the app copes with a
real book. Now there's a test book to find out: **150,000 words in 80 chapters and 300
scenes, with 200 entries and 50 pictures** (`core/examples/bigBook.ts`), built through
ordinary operations like the other examples. Development builds offer it under
Library → Examples → "Full-length book (speed test)"; a release build leaves it out.
`bigBook.test.ts` checks its size and times the core work on it, with generous limits
so only a real slowdown fails.

**What it measured** (in the browser; the development build, so a release is faster):

| | Time |
| --- | --- |
| Make the test book (with its pictures) | 0.3 s |
| Open the space from the library | 0.13 s |
| Writing page | 0.15 s |
| Manuscript tab (all 150,000 words drawn) | about 0.13 s |
| Search, per letter typed | about 30 ms |
| Export as Markdown, text or web page (core) | under 5 ms |
| Word export (core) | 0.16 s |
| PDF export (core, about 500 pages) | about 3 s |
| Back up the space with its pictures (core) | about 0.1 s |
| **Outline tab** | **1.5 s → 60 ms** |
| **Timeline tab** | **0.76 s → under 50 ms** |
| **The save after a pause in typing** | **146 ms → 60 ms** |

Typing itself was smooth throughout (keystrokes under 16 ms).

**What changed:**

- **Boxes that grow with their text are fitted together** (`ui/AutoTextarea`). Each box
  used to measure itself straight after the one before it changed size, making the
  browser lay out the page again for every box; the Outline has one per line (380 for
  this book), so it froze for 1.5 s. Now they're gathered up and fitted in one pass
  before the page is drawn. Helps every page with many such boxes, not just big books.
- **The scene list beside the writing only redraws the scenes that changed**
  (`StoryOrganizer`'s rows are memoised with steady actions). Every save used to redraw
  all 300 rows and their menus.
- **A long PDF says it's coming.** Laying out a whole book as a PDF takes about 3 s, and
  the app can't respond meanwhile; past 20,000 words, "Making the PDF…" shows first.

**What didn't need changing:** the review guessed the Manuscript tab would be the
problem, since it draws every scene at once. It isn't: all 150,000 words take about
0.13 s. (A first measurement said 1 s, but that was the browser pane slowing down its
screen updates, not the app.) Holding every document's text in memory is fine at this
size, so drawing only the scenes on screen would add complexity for no gain; worth
revisiting only for books several times this long.

## D110 — Write straight through the book (2026-12-07)

Writer's review P2-1. Drafting and revising cross scene boundaries all the time, but the
Manuscript tab could only be read; each scene meant clicking "Write" and leaving.

**The Manuscript tab has Read and Write** (a switch beside Export, remembered on this
computer; Read unless you choose Write). In Write, every scene is its own editor, one after
another under the same chapter headings as Read, and **each still saves to its own
document** — so versions, comments, word counts and the Writing Studio are unchanged.

- **↑ / ↓ (and ← / →) at the edge of a scene carry on into the next or previous one**, so
  you can move through the book without the mouse.
- **One toolbar** stays in view above the pages and works on whichever scene you're in;
  @-mentions work as usual. Comments, versions and find stay in the Writing Studio: each
  scene's "Open" goes there.
- **Scenes not written yet** say "Start writing it here", which makes the scene's document
  and puts the caret in it, without leaving the page.
- **Only scenes near the screen get an editor** (about two screens either way). The rest
  show their words exactly as in Read, styled to match, so the page doesn't jump when an
  editor appears. On the 150,000-word test book (D109) there are never more than about
  three editors at once; opening Write takes about 0.3 s, and a save while typing about
  70 ms (development build). Jumping from the contents goes straight there rather than
  gliding, so it doesn't open and close an editor for every scene on the way.
- Editors opened this way don't count as "opening" the document: no Recent entry, and no
  "coming back after a break" version just for scrolling past (`DocumentEditor`'s
  `embedded`).

**Not included:** screenplays keep Read only. Script scenes use their own editor and
pagination, and writing them one after another needs its own design. Joining or splitting
scenes by typing (Backspace at a scene's start) isn't offered: scenes are separate
documents, and merging is better done deliberately in the outline.

## D111 — Find and replace across the whole story (2026-12-07)

Writer's review P2-2. Find and replace worked inside one document (⌘F), so renaming a
character or fixing a repeated tic meant opening every scene.

**Find and replace across a story, or the whole space.** It opens from the Manuscript
tab's **Replace** button, or from ⌘F in the Writing Studio ("In the whole story…", which
carries over what you'd typed). It looks in the story's writing to start with; "Whole
space" widens it to every document. Match case and Whole words work as in ⌘F.

- **Results are listed by chapter, in reading order**, each with the words around it.
  Each one can be replaced on its own; the scene's name opens it in the Writing Studio.
  Up to 300 are listed; Replace all changes every one.
- **Replace all is one undo step**, and Omnia **keeps a version of every document it's
  about to change first** ("Before replacing “Wren”"), so any one of them can be brought
  back from its history even after other edits.
- **Open editors follow** (`DocumentEditor`): when a document's words change from outside
  — a replace, or undoing one — an editor showing it takes the new words, so its next
  save can't put the old ones back. Whatever was just typed is saved before replacing.
- **Not touched:** @-mentions (they always show the entry's current name anyway — rename
  the entry instead), footnotes, and titles. A match has to sit within one stretch of
  text with the same formatting: searching "old inn" won't find "the *old* inn".

`core/replace.ts` has the finding, grouping and replacing, with tests.

## D112 — "In the manuscript" on every entry (2026-12-07)

Writer's review P2-3. Entries only knew about the writing where they'd been @-mentioned,
so a character written as plain "Wren" didn't seem to be in the book at all.

**People and place pages get an "In the manuscript" card.** For each story it says how
often the entry is named, in how many chapters, and the last chapter it's in ("10 mentions
in 3 chapters; last seen in Chapter 4 — Cinder Rock"), then lists the scenes in reading
order with a count for each.

- **What counts as a name:** the title, its aliases, the title without a leading "The",
  "A" or "An" ("Ferryman" for "The Ferryman"), and — for people — the first name, unless
  another entry shares it or it's a word like "The" or "Old". Whole words only, case
  matters, longest name first, so "Wren Calloway" counts once, not twice. @-mentions
  count too.
- **"Link these"** turns every plain-text name in that story into an @-mention, keeping
  the words as written (a mention can show "Wren" while pointing at Wren Calloway, D104)
  and their formatting. One undo step, with Undo in the notice.
- **The continuity check (Story → Check) gains a People check**, for scenes that have a
  cast or a point of view and at least 50 words: someone named in the writing but not in
  the cast, and someone in the cast but never named. A point-of-view character isn't
  flagged for going unnamed — "I" or "she" is how they're often written.
- Only scenes from the story's current plan are counted; loose documents aren't.

`core/appearances.ts` has the name matching, counting and linking, with tests. The Lantern
Coast example's scene 2 now names the two people in its cast, so the example's checks stay
as they were.

## D113 — A calmer story page (2026-12-08)

Writer's review P2-4. The story page had ten tabs, and the Overview repeated most of them
in small, so there was a lot to take in and it didn't fit a 1024 px screen.

**Six tabs, each with its views inside.** A small switch under the tabs picks the view:

- **Overview**
- **Plan:** Outline · Board · Map · All in one
- **Time:** Timeline
- **Characters:** Arcs · Subplots · Clues (the open-clues count shows on the tab)
- **Pictures:** Storyboard · Mood
- **Manuscript**

Coming back to a tab shows the view last open in it. Links still name the view itself
(`?view=board`), so every older link lands in the right place. Clues used to share a tab
with Subplots; it's a view of its own now (`?view=clues` used to open Subplots).

**The Overview is a short dashboard.** It answers "where am I?":

- **Progress:** words written (and the target, if the story has one), and scenes done and
  drafted. The header already shows the overall percentage, so this doesn't repeat it.
- **Next to write:** the first scene in reading order that isn't done, with its chapter
  and summary, a Write button and "Show in the outline".
- **Continuity:** how many checks there are, the first three, and "See all".
- **Recently written:** the last five scenes with writing, newest first.
- Then premise and synopsis, cast and places, the playlist and the story's own entries,
  as before.

**The mockup layout (D52) is kept as Plan → All in one**, the user's choice: every view
on one screen for the days that suits. Nothing in it changed.

**The header folds to one line** on the Overview too: the arrow beside the title folds it
and unfolds it, and it stays as you left it (`studio.storyHeaderFolded`). On the other tabs
it's always one line, as before (R1).

`StoryOverview.tsx` is the dashboard; `StoryDashboard.tsx` keeps the All in one layout
(`StoryHub`) and the pieces both use.

## D114 — Goals across spaces, and story deadlines (2026-12-08)

Writer's review P2-5. Goals were per space (D72): a writer with a novel in one space and
notes in another had two "Todays" and two goals, and a story's deadline only showed on
the Writing → Progress page.

**One Today for the whole library.** The Spaces page has a Today strip once there's
anything to show: words written today in every space, against the daily goal, the
streak, this week, and which spaces you wrote in today. The status bar's "Today" and the
Today card in Writing count every space too.

**One daily goal, for all spaces.** It's an app setting (`dailyGoal`), set from the Spaces
page or Writing → Progress. Until one is set, the highest goal any space already had stands
in, so nobody loses theirs. 0 means "no goal", chosen.

- Writing → Progress: Today and the streak count every space ("N in this space" shows
  when they differ); the week, the totals and the chart are still this space's.

**Examples don't count towards your day.** The examples come with two weeks of made-up
writing so their Progress page has something to show. That history is marked as sample
(`WritingLog.sample`), and the library's Today, streak and goal leave it out; words
written in an example for real still count. Examples added before this change aren't
marked, so their made-up days still count until they're moved to the Trash.

**Each story keeps its own day-by-day record** (`Project.writingDays`): every save adds
the new words to the story the document is in, as well as to the space. Only additions
count, as before.

**On the story's Overview:**

- The Progress tile has **Set a target** (words and an optional date, the same dialog as
  Writing → Progress). With a date it says the pace: "612 words a day to reach it by
  1 June"; otherwise how many words are left, or that it's reached.
- Words now count all the writing in the story, as its target does, not only the scenes.
- A **Words per day** chart shows the story's last 30 days once it has any, with the
  words a day still needed as its line.

`core/writingStats.ts` has `dayStats`, `allSpacesToday`, `effectiveGoal` and
`projectWords`; the chart is `features/writing/DayChart.tsx`, shared by Progress and the
story. History starts now: days before this change were only recorded per space.

## D115 — Exporting the book: its look, front matter and chapter headings (2026-12-08)

Writer's review P2-6. Exporting a book used the story's own page setup and nothing else:
there was no way to make the standard manuscript agents and editors ask for, no title
page with a word count, no dedication, and no ePub to read a draft on a phone or Kindle.

**Export → PDF, Word document, ePub or Print opens "Export the book"** (prose stories;
scripts keep their own export). It asks:

- **File:** PDF, Word, ePub or Print.
- **Look** (not for ePub, where the reader chooses the font and size):
  - *Standard manuscript* — Times 12, double-spaced, indented paragraphs, US Letter, 1-inch
    margins; "Surname / TITLE / page" at the top right of every page but the first; a
    centred "#" between scenes and "# # #" at the end.
  - *Reading copy* — a comfortable A5 book page, numbered.
  - *My page setup* — the story's own Page setup, as before.
- **A title page.** In standard format: name and contact details top left, "about 85,000
  words" top right (rounded to the nearest thousand, or hundred under 10,000), the title
  in capitals halfway down, then "by Author". Otherwise the title and author, centred.
- **Author name**, **Contact details** (standard format only), **Dedication** (its own
  page, centred, in italics).
- **Chapter headings:** as written ("The Harbour"), numbered ("Chapter One"), or both.
  Parts keep their names; numbers run through the whole book.
- **Scene titles before each scene.**

The choices are kept with the story (`Project.bookExport`, one undo step), so the next
export starts from them. Markdown, plain text and web page exports are unchanged.

**The ePub** is made in the app (`core/epub.ts`, with fflate, already a dependency): one
page for each new page of the book (title page, dedication, each part or chapter), and a
contents list with every part and chapter ("Chapter One: The Harbour" when both are
used). It opens in Apple Books, Google Play Books and Kobo, and on a Kindle through Send
to Kindle.

**Also fixed on the way:** a scene not written yet no longer leaves a scene break behind
it, or one straight under a chapter heading; and in a PDF a heading with nothing after it
on purpose (a chapter not written yet) no longer jumps to the next page away from its
part.

Limits, for now: chapters start at the top of their page, not a third of the way down as
some guides ask; pictures are left out of the ePub; Print keeps the look's paper and
spacing but browsers print their own header instead of the running head.

`core/bookExport.ts` has the looks, the title page and the helpers; `manuscriptDocument`
takes a `book` option; the PDF and Word makers learned a right-aligned running head that
skips the title page (`headerRight`). The dialog is `features/planner/ExportBook.tsx`.

## D116 — Research next to the book: Sources in story spaces (2026-12-08)

Writer's review P2-7. Novels need research, but Sources (who wrote it, where to find it,
the quotes worth keeping with their page, and where it's used) only came with Research
spaces, so a writer's research lived in another space.

**New story spaces now start with Sources**, between Events and Notes, the same type as
in Research spaces. Existing story spaces aren't changed; anyone who wants them there can
add one with "New type → Works like Source", which has always been there.

The Lantern Coast example has two: the encyclopedia article on lamplighters (about Bram
and the Lamplighters' Guild) and Longfellow's poem "The Lighthouse" (1850, public domain),
with two quotes, marked as the tone for the Long Dark.

Linking an entry to one in another space (a read-only preview) is left for later, as the
review suggests: it's a bigger change.

## D117 — Small polish: map loading, crowded map names, timeline numbers (2026-12-08)

Writer's review P2-8.

**Pages that load their code on demand show a placeholder**, not a blank screen: the
drawn map, the relationship map on the Characters page (and Topics and Projects), and a
document in the Writing Studio. A soft panel says "Opening the map…" or "Opening the
document…". It waits 150 ms before showing, so a quick load doesn't flash it.

**Map names don't pile up when zoomed out.** Names already found a free spot (D65), but
they were planned at their own size, and zoomed out they grow to stay readable (D92) and
ran into each other, e.g. around Port Ember at the opening zoom. Now:

- The map plans names at the size they actually draw at for the zoom, in steps of zoom, not
  every frame.
- Text labels and areas always show. A name for an icon, an entry or a line that has no
  clear spot left, above or below, waits until you zoom in.
- At a name's own size nothing is ever hidden, so pictures of the map, and maps viewed up
  close, are unchanged.

**Timeline cards keep their scene number** when they have a picture (Plan → All in one):
a small number in the corner of the picture.

**Character list names on one line** was already done in D108.

## D118 — Name slips: an invented name spelled two ways (2026-12-08)

Writer's review P3-1. "Tamzin" for Tamsin, or "Callaway" for Calloway, is a common and
embarrassing slip that spell-check can't catch in invented names. The world knows the
right spelling, so Omnia can, without AI.

**A new "Names" check in Continuity.** A word in the story's scenes is flagged when it is
one letter off a word in an entry's names (its title, other names, or a character's first
name). Two letters swapped count as one. A long name (8 letters or more) can be two letters
off. "Tamzin’s" counts as "Tamzin". It reads: "“Tamzin” (written twice) looks like a slip
for “Tamsin” (Tamsin Reyes)", with the scenes it's in.

To keep ordinary words out, a word is only flagged when it:

- is capitalised, at least 4 letters long, and starts with the same letter as the name;
- is never also written in lower case in the story ("Bill" beside "bill" is a word);
- isn't the name with an "s" on the end ("the two Wrens");
- if only 4 letters long, is written mid-sentence at least once, not only where any
  word would have a capital;
- isn't a month or a day.

None of the examples, including the 150,000-word book, flags anything, and checking that
book takes about 20 ms.

**Two one-click fixes:**

- **Change to “Tamsin”** replaces the slip everywhere in this story's writing (whole
  words, matching capitals, using the book-wide replace from D111). One undo step.
- **It's another name for Tamsin Reyes** keeps the spelling (a nickname, a misspelling on
  purpose) by adding it to the entry's other names, which also stops the flag and lets
  the entry find it in the text from then on.

`core/nameSlips.ts` does the finding; the check is in `continuityIssues`, and the buttons
in `ContinuityPanel`.

## D119 — Story time that knows people: ages, births and deaths (2026-12-08)

Writer's review P3-2. Ages and deaths are the most common continuity slips in a long
series, and the planner already knows when every scene happens (D51).

**Characters have Born and Died**, story-time dates written like a scene's time ("Year
395"). New story spaces get them on the character type, after Status. In an existing
space, a date (or text) field a writer adds to a character called "Born", "Birth" or
"Date of birth" (and "Died", "Death" or "Date of death") works the same way. The existing
spaces aren't changed.

**Ages beside names in a scene.** In Scene details, point of view and "Who's in it" read
"Wren Calloway, 7" in a flashback set in Year 402 and "Wren Calloway, 17" in Year 412. On
Plan → All in one, where the cast is shown as portraits, the age is in each portrait's
name and tooltip.

An age needs a year on both sides: the first number of three digits or more, the same
rule story dates already sort by. A scene set on "Day 3" gets no age rather than a wrong
one. Ages are whole years apart (a birthday later in the year isn't counted), and nobody
has an age after their death.

**A new problem in Continuity → People & places:** "Mara Calloway is in 2 scenes, after
their death (Year 402)", or "before they're born". It's judged by when the scene
happens, so a flashback to someone alive is fine. Within the same year, it's only
judged when both dates are written the same way ("Year 402, day 3" against "Year 402,
day 10"); otherwise it's left alone.

The Lantern Coast example's characters have birth years that match their ages, so the
flashback shows Wren at 7 and Mara at 38. Its examples test accepts an empty "Died", for
someone still alive.

`core/lifeDates.ts` has `yearOf`, `lifeDates`, `ageAt` and `lifeProblem`.

## D120 — Pacing: the shape of the book in one chart (2026-12-08)

Writer's review P3-3. A sagging middle or a lopsided chapter is hard to see scene by
scene, and everything needed to show it is already in the plan.

**Manuscript → Pacing** (beside Manuscript, under the story's Manuscript tab). One bar
chart:

- **By scene:** a bar for every scene in reading order, as tall as its writing. A faint
  dotted rule marks where each chapter starts. Clicking a bar opens that scene in the
  outline.
- **By chapter:** a bar for every chapter (or act, when scenes sit straight under one),
  split into its scenes with a thin gap between them.
- **Colour is point of view**, one colour per character in the order they first appear
  (the app's category colours, so it matches light and dark themes). After seven, the
  rest share an "Others" grey; scenes with no point of view are a paler grey. A key
  names each colour, so it never depends on colour alone.
- **◆ over each turning point** (a scene marked as a key event), and **a tick under the
  line wherever the point of view changes** from the scene before.
- **A dashed line at the average**, counting only scenes (or chapters) that have writing.
- A sentence above sums it up: how many scenes and chapters, the words, the average, the
  longest scene and the shortest written one.
- Hovering a bar shows its scene, chapter, words, point of view and marks. A table with
  the same carries it for screen readers.

An unwritten scene keeps its place as an empty slot, so the gaps show too. With no
writing yet, the view says so instead of showing an empty chart.

`core/pacing.ts` works out the scenes, chapters and averages; `PacingView.tsx` draws it.

## D121 — Script breakdown: who and where is in every scene (2026-12-08)

Writer's review P3-5, first part. (P3-4, sync through your own cloud folder, is put off for
now: the user chose to skip it. The two ways it could go, a hand-off file or live folder
storage, are noted in the review.)

P3-5 is four pieces of work, done in rounds: this breakdown first, then locked scene numbers
with revision colours, then Final Draft files.

**Breakdown** is a button on the screenplay toolbar (a clipboard icon), and in a screenplay
or TV story's Manuscript tab, where it covers every scene in the plan. It opens a dialog
with three tables:

- **By scene:** number, the scene heading, its length in eighths of a page, who speaks, and
  who else is there.
- **By character:** the scenes each person is in, how many speeches, and their pages.
- **By place:** inside or outside, the times of day, the scenes, and the pages.

"Download spreadsheet" saves the table on show as a CSV file, which opens in Excel, Numbers
or Google Sheets.

**Names are matched to the world.** A cue "MARA" and "Mara Calloway (38)" in the action
are both Mara Calloway, through full names, other names (aliases) and first names. A
first name two characters share is left alone. A name in the action only counts when it's
capitalised, so "we hope" isn't Hope. Scene headings are matched to Location entries the
same way. A place with no entry is grouped by its main name, so "CINDER ROCK - LANDING" is
at Cinder Rock. In a story, a scene's planned point of view, cast and place are added to
what the script says, and a planned scene with no heading yet is listed by its name.

**Pages in eighths**, as film crews schedule: each scene's lines by the 55-line page rule,
rounded to the nearest eighth, and never less than one.

**Heading times:** the time of day is the last part of a scene heading, so "INT. CINDER
LIGHT - LAMP ROOM - DAY" is set in "CINDER LIGHT - LAMP ROOM". Before this, the room was
read as the time. This also improves the place suggestions while writing a heading.

`core/breakdown.ts` has `breakdown`, `breakdownWorld`, `breakdownCsv` and `formatEighths`.

## D122 — Word files from screenwriting apps import, as screenplays (2026-12-08)

Reported: importing a Word file ("Cain & Abel Short Film.docx") stopped with "Not
implemented".

**The cause.** The file was exported by a screenwriting app that writes each run's formatting
(`<w:rPr>`) inside its text (`<w:t>`). Word never does that, and the Word reader (mammoth)
gives up on it with that bare message. A comment, a CDATA section or any other tag inside the
text does the same.

**The fix.** Word files are tidied before they're read (`tidyDocx`): formatting inside the
text is moved out to where it belongs, and anything else inside the text (comments, odd
tags) is dropped, so only the words are left. A file that doesn't need it is left byte for
byte as it was. If a Word file still can't be read, the message now says so plainly and
suggests saving it again from Word or Pages as a .docx.

**Screenplays saved as Word files come in as screenplays** (`scriptFromDocx`). When the
paragraphs carry script styles (two scene headings, or speeches with character and
dialogue), each becomes its script element, not a plain paragraph. Style names from Final
Draft, WriterDuet and others are recognised:

- Scene Heading, Slugline or Scene;
- Action;
- Character or EditDialogName;
- Dialogue or EditDialogContent;
- Parenthetical or Parens;
- Transition, Shot and act headings.

The paragraphs before the script become the title page (Title, Author, the "written by"
line, contact details). Placeholders left as typed ("Address", "Phone") are skipped.
Other paragraphs inside the script become action. Bold, italic and underline are kept.

The reported file now imports as a screenplay: the title page, and 239 lines from
"EXT. EAST OF EDEN - DAWN" on. Both Writing → Import and a story's import read Word files
this way. A story's import still brings writing in as prose chapters, which suits books.

## D123 — Import a screenplay as a story, with its characters and places (2026-12-08)

Asked for: import a screenplay so it keeps its format and picks up the characters.
Writing → Import kept the format (D122) but made no characters. A story's Import made
characters and places but turned a script into prose chapters.

**"Import a story" now knows a screenplay.** When every chosen file is a script (Word from
a screenwriting app, or Fountain, now accepted too), it stays one:

- **A scene in the plan for each scene heading**, holding that part of the script in
  screenplay format. Anything before the first heading ("FADE IN:") opens the first scene.
  The story is a Film (or a TV episode; the writer picks), with scene numbers on.
- **Characters are everyone with a line,** found from the names above the dialogue: exact,
  not guessed. "CAIN (V.O.)" is Cain. General voices (VOICE, CROWD, MAN, GUARD #2…)
  start as skipped. Names are written properly ("East of Eden", "O'Neil").
- **Places come from the scene headings,** by their main name: "EXT. STONE VALLEY —
  YEARS EARLIER" is Stone Valley.
- The same checklist as a book's: change a name, make it a character or a place, or skip
  it. Anyone already in the world is linked, not added again, including by first name
  ("CAIN" is Cain of Eden when only one character starts that way). Each name shows how
  many scenes it's in.
- **Each scene's cast and place are filled in** from what it says, the way the breakdown
  reads it (D121): who speaks, who's named in the action, and where it's set. So the
  breakdown, Pacing, the timeline and the continuity checks work straight away.
- The title page comes with it, as the story's.

**Transitions marked as scene headings.** Some apps style "CUT TO FLASHBACK." or "CUT TO
BLACK" as a scene heading. A scene heading that reads like a transition (starts with CUT,
FADE, DISSOLVE, SMASH CUT…, or ends "TO:") and doesn't start INT./EXT. is taken as a
transition. That applies to Word files (D122) and to splitting into scenes. The reported
script ("Cain & Abel Short Film") imports as 12 scenes, with Abel, Cain, God and Young Cain,
and Stone Valley, East of Eden and the cliffside.

`core/scriptImport.ts` has `splitScript`, `scriptNames` and `createImportedScript`. Making
the marked names is shared with the book import (`addNames` in `core/storyImport.ts`).

## D124 — A script always reads as a script (2026-12-08)

The user's rule: if it's a screenplay or TV script, it must be in screenplay format,
everywhere. The editor and the PDF, Word, Fountain and Print exports already were. Three
places weren't:

- **The Manuscript tab's read-through** showed a script story's scenes as plain lines. It
  now lays them out as the script editor does: 12-point Courier at the industry indents
  (character cues 22 characters in, dialogue and parentheticals narrower, transitions to the
  right), with (CONT'D) on a speaker who continues after action. When scene numbers are on,
  they sit in both margins and run on across the whole story (1, 2, 3… scene after scene), not
  from 1 in each scene. The page scales to fit the column, as the editor's does. Book-style
  "* * *" breaks between scenes are left out of scripts.
- **The Export menu** of a script story offered Markdown, plain text and a web page, which
  came out as plain prose. It now offers only PDF, Word, Fountain (a script's plain-text form,
  read by other screenwriting apps) and Print, all in screenplay format.
- **Under the hood,** a script's lines keep their element when turned into HTML
  (`<p data-el="dialogue">`), with (CONT'D) marked, so any page showing a script can lay it
  out properly. Prose is unchanged.

Short previews (a line of text on a document's card) stay plain: they're for finding a
document, not reading it.

## D125 — Production scripts: locked scene numbers and revision colours (2026-12-08)

P3-5, round 2. When a script goes into production, people break it down, schedule it and
mark up their pages, so its scene numbers must never move and every change must be easy to
find. A **Production** button (padlock) on the script toolbar now offers:

- **Lock scene numbers.** Each scene heading keeps its number for good, across the whole
  story (every scene's writing), stored on the heading. A scene added later takes the number
  before it with a letter (12A, then 12B); one added before scene 1 is A1, then B1. A number
  is stored the moment the new heading is written, so adding another later never shifts it.
  Numbers of cut scenes are simply skipped. **Unlock** clears them and numbers run 1, 2, 3
  again. Locking turns scene numbers on.
- **Revisions,** in the industry colour order: Blue, Pink, Yellow, Green, Goldenrod, Buff,
  Salmon, Cherry, then Double Blue… Starting one notes the date; every line changed while
  it's on is marked (stored on the line), and the current revision's changes get an
  asterisk (*) in the right margin. "Start the next" moves to the next colour (earlier
  marks stop showing); "Clear the change marks" wipes the asterisks; "Stop revisions"
  returns to a clean draft. The toolbar shows the current revision's colour and date.
- Changes made outside the script editor (Replace across the story) aren't marked.

**Everywhere a script shows or goes out** (D124's rule):
- The editor and the Manuscript read-through show the same numbers. Fixed on the way:
  each scene's editor used to number its scene 1; now it carries on from the story's
  earlier scenes, like the read-through.
- **PDF and Print:** scene numbers in both margins, asterisks in the right margin, and the
  revision's colour and date at the top of every script page. The text keeps its industry
  margins (1.5in left, 1in right); the PDF's page margins are narrower so the numbers and
  marks sit outside the text, as on real pages.
- **Word:** scene numbers in both margins and the revision in the page header. Word has no
  dependable way to put an asterisk in the margin without changing where lines wrap, so
  revision pages for production are best sent as PDF.
- **Fountain:** numbers are written the Fountain way (`INT. HOUSE - DAY #12A#`), and read
  back onto the headings when a Fountain file comes in.

Not done (could come later): "OMITTED" placeholders for cut scenes, and locked page
numbers (A-pages). Next: P3-5 round 3, Final Draft (.fdx) import and export.

## D126 — Final Draft files (.fdx) in and out (2026-12-09)

P3-5, round 3 (the last). Final Draft is what most of the film and TV industry exchanges
scripts in, so a script now goes both ways as an .fdx file.

- **Bringing one in:** "Import a story" (a whole film or episode: a scene per scene
  heading, characters and places found, as D123) and importing a single document both read
  .fdx. Every Final Draft element maps to ours (Scene Heading, Action/General, Character,
  Parenthetical, Dialogue, Transition, Shot; New Act/End of Act and the like become act
  headings; anything else becomes action). Bold, italic and underline are kept, dual
  dialogue comes in as the two speeches one after the other, line breaks inside a
  paragraph become separate lines, and "starts a new page" becomes a page break. The title
  page is read: the title, credit ("Written by"), writers and "Based on…" from the centred
  lines, contact details from the left, the draft from the right.
- **Scene numbers come with it.** Each heading keeps its number. When the numbers show a
  production script (12A, gaps, out of order), they come in **locked** (D125), so the
  numbers people already use don't move.
- **Sending one out:** "Final Draft (.fdx)" is on a script's Export menu and on a script
  story's Manuscript Export menu (the whole script). It carries every element, the
  styling, page breaks, scene numbers (when shown) and the title page.
- Read with plain text matching rather than a browser's XML reader, so it works the same
  in the desktop app and the tests.
- Not carried yet: Final Draft's revision marks and colours, script notes, and its own
  page layout settings (Omnia uses the industry standard). Tested against files written to
  Final Draft's published structure; not yet opened in Final Draft itself.

With this, P3-5 (screenplay production tools) is done: breakdown (D121), locked numbers
and revisions (D125), and Final Draft files (D126). Next: P3-6, compare versions.

## D127 — Compare versions, and versions of the whole book (2026-12-10)

P3-6: bold revision should feel safe. Versions of each document were already kept (by
hand and every 20 minutes of writing, D67), but you could only read the first lines of
one or restore it blind.

- **Compare with now.** Each kept version in the editor's History panel has "Compare with
  now". The comparison lines paragraphs (or script lines) up first, so each is matched
  with its earlier self even after paragraphs are added or cut, then compares the words
  inside each changed one: a one-word fix shows as one word. Words taken out are struck
  through on a red tint, words put in underlined on a green tint (the strike and underline
  carry the meaning, not only the colour), with a bar beside each changed, added or cut
  paragraph. **Marked up** shows one column; **Side by side** shows then and now in two
  lined-up columns. "Only the changes" folds unchanged paragraphs away ("··· 8 unchanged
  paragraphs ···"), keeping one either side for context. The summary says how many words
  went in and out and how many paragraphs changed. "Restore this version" is right there.
- **Scripts compare as scripts** (D124): Courier at the industry indents in both views, a
  line that became another element says so ("was Action"), and a changed speech always
  shows who says it (its character cue stays in view). The change bars sit outside the
  text so indents stay exact.
- **Versions of the whole book.** The Manuscript tab has "Book versions" ("Script
  versions" for a script): **Keep a version of the whole book…** keeps every scene's
  writing at once under one name ("Before the second draft"). Each such version is then
  listed: **Compare with "Before the second draft"** shows every scene that changed, was
  written since, or is no longer in the story, with words put in and taken out, and
  opens any scene's comparison. Each scene's part also appears in that scene's own
  History, so it can be restored there.
- Stored as ordinary document versions with a shared `batch` id (an optional field); no
  other change to stored data. Nothing is ever cleared automatically.
- The comparison is written here (no new library): paragraph and word matching by the
  longest common sequence, with matching ends skipped first so long documents stay quick.

## D128 — The whole story in one scroll, in the Writing Studio (2026-12-11)

Asked for directly: "I should be able to scroll through the scenes without having to click
to the next one on the side bar." The Writing Studio showed one scene at a time, so moving
on meant clicking the next scene; the Manuscript tab's Write mode (D110) ran straight
through, but only for prose and away from the Studio's tools.

- **A scene of a story now opens with the whole story around it**: every scene one after
  another in one scroll, prose or screenplay (a script keeps its full screenplay layout,
  scene numbers running across the story, CONT'D and revision marks, D124/D125). The
  title page sits at the top. A quiet label between scenes ("7 The ledge") shows where
  one ends and the next begins.
- **The scene you're writing in is the document**: the title, toolbar, word count,
  side panel (outline, details, comments, history) and address follow it as you click or
  arrow into another scene. ↑ / ↓ / ← / → at a scene's edge carry on into the next or
  previous one, as in D110.
- **Clicking a scene in the sidebar scrolls to it** and puts the caret at its start,
  instead of opening a new page. A scene not written yet says "Start writing it here".
- **The sidebar follows your scrolling**: the scene highlighted is the one you've
  scrolled to (the last scene starting above a line near the top of the page — or the
  last scene once you reach the end), and the list keeps it in view. The header, toolbar
  and word count stay with the scene your cursor is in, since that's what they edit.
  It looks again whenever the page changes height, not only on a scroll; the line sits
  above the bottom of the shortest scene, and there's room after the last one, so every
  scene can be the highlighted one — including ones not written yet.
- **Each scene is still its own document** — its own saves, versions, comments and word
  count — so nothing about stored data changes.
- Only scenes near the screen get an editor; the rest are drawn from their words with the
  same markup and styles as the editor (core/richText), so the page doesn't jump.
- **The Rows button in the header switches between the whole story and one scene at a
  time** (remembered on this computer; whole story unless you choose otherwise). Prose
  shows as one continuous column in the whole story; Page layout view is available with
  one scene at a time.
- Built from shared pieces: `useWritingExtensions` (the editor set-up for a document,
  now used by both the single-scene page and every scene of the flow), `StoryFlow`, and
  `atEdge` (moved out of ManuscriptWriter so both use it).
