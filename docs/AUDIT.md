# Whole-app audit (started 2026-12-04)

Goal: every feature in every kind of space is excellent on its own **and connected to the rest
of its space**. Nothing is fixed during the audit; findings are collected here, sorted, and the
user picks what gets fixed, in batches.

## How

- Walk every screen in the browser as a writer would, in copies made for the audit (never the
  user's own spaces): a copy of **Wrenfield** (story world), **Untitled space** (planning) and a new
  **Audit research** space.
- For each screen check: does it work · does every setting do something · undo · nothing covers
  words · same sizes, spacing, wording and patterns as elsewhere · empty states · dark and light ·
  narrow window · keyboard · speed with a lot of content.
- **Connections:** for each feature, ask "what else in this space should know about this, or
  link to it?" and check it does (mentions, "appears in", search, the overview, the planner,
  writing, maps, timelines).

## Order

1. Writing Studio (dashboard, editor, page layout, scripts, comments, progress, import/export)
2. Story planner and manuscript (overview, outline, board, arcs, threads, clues, timeline)
3. Entries: each type's page and list; characters workspace; drawn maps; mind maps
4. Planning and research spaces: tasks, projects, people, ideas, sources, topics
5. Connections across each space
6. App-wide: library, ⌘K, settings, themes, backups, trash, first run, shortcuts, capture,
   sprints, encouragements, playlists

## Severity

- **Broken**: doesn't work, loses work, or misleads.
- **Rough**: works but confusing, inconsistent or slow.
- **Missing link**: two things in the same space that should know about each other and don't.
- **Polish**: small visual or wording details.

## Findings — pass 1 (2026-12-04)

Covered: Writing Studio, story planner (all ten tabs), characters workspace, character / location
/ event pages, new map dialog, a planning and a research space, ⌘K search, Idea capture, sprints,
settings, light mode, a 1024 px window. Automated checks on every planner tab (console errors,
clipped text, text sizes off the scale, unnamed buttons): no errors, nothing unnamed.

### Broken

- **B1. Whole-story exports ignore page setup.** The manuscript's PDF / Word export builds the
  document with empty settings, so paper size, font, size, margins, header and footer chosen for
  the story's writing are not used. (`manuscriptDocument` in `core/manuscript.ts`.)
- **B2. "Add a event"** on the Events list (and any type starting with a vowel).

### Missing links (things in one space that should know about each other)

- **L1. Writing ↔ entries.** The writing editor has no @-mentions. You can't link a character,
  place or source from a manuscript, hover a name to see who it is, and documents never appear
  in an entry's "Mentioned in".
- **L2. Scene context while writing.** Writing a scene shows page setup in the side panel, but
  not the scene's summary, purpose, point of view, place, time or cast. "Plan" leaves the editor.
  Wanted: a **Scene** tab beside Outline/Details/Comments with those, editable, and the cast's
  cards one click away.
- **L3. ⌘K search doesn't know about writing or stories.** It finds entries and maps only — not
  stories, documents, scenes, or words inside documents ("stumps" found nothing). Its Create list
  offers four types only, never "New document" or "New story".
- **L4. Space overview ignores writing and stories.** "0 entries" and "Nothing yet" in a space
  with 9 documents; Recent activity lists only added entries; Quick create can't start a
  document, story or map; no Today/streak or story progress.
- **L5. Planning space: Projects and writing are separate.** A planning Project can't hold
  documents, and Writing there offers only "On their own" — so word targets (Progress) have
  nothing to attach to. Two different things are both called "project".
- **L6. Research ↔ writing.** No way to cite a Source (or quote one) in a document; a Source's
  "Used in" never lists documents; Topics don't gather documents.
- **L7. Events ↔ story timeline.** World events (e.g. "The Wrenfield fire, 1998") don't appear on
  the story's Chronological timeline, and scenes can't point at the event they show.
- **L8. Character page ↔ planner arc.** The planner's arc (wants, needs, flaw, journey) isn't on
  the character's own page; the character page shows scenes but not their arc.
- **L9. Two kinds of maps for places.** A Location has its own "Add a map picture" with pins,
  separate from the space's Drawn maps. A location should be able to use (and open) a drawn map,
  and a drawn map should show which location it depicts.
- **L10. Sprints vs. Progress.** Sprints count the net change (deleting lowers it), Today/Progress
  count only words added; sprint history isn't on the Progress page; the sprint dialog still
  says "Words written in the Manuscript count".
- **L11. Storyboard and mood board don't use the pictures you already have** (characters'
  portraits, locations' images) as suggestions.

### Rough

- **R1. Story header eats the screen.** The big header (cover, logline, genre, themes, conflict,
  progress) shows on every tab; at 1024 px it fills the whole first screen and the tabs wrap to
  two lines. Wanted: full header on Overview only, a slim one-line header on the working tabs.
- **R2. Writing at laptop widths.** At 1024 px with the documents list and side panel open, the
  text column is ~200 px. Panels should give way automatically (or the app sidebar collapse)
  when room is short; the panel's "History" tab gets cut off.
- **R3. Page setup is per document.** Each scene of a novel has its own paper, font and margins,
  so one story can end up with 18 different setups. Wanted: the story owns one setup; scenes
  follow it (overridable only for stand-alone documents).
- **R4. Storyboard** lists all 18 scenes as large "No pictures yet" blocks. Wanted: a compact
  grid, with empty scenes as small drop targets.
- **R5. Story Map tab** opens zoomed out so far the cards can't be read.
- **R6. Naming the same thing twice:** story "Format: Novel" vs document "Kind: Novel / Book";
  "Characters" tab in a story shows arcs; "Scenes" tab is the board.
- **R7. Only story-world examples.** Examples offers no planning or research sample, so those
  spaces start blank with nothing to learn from. The library menu has no "Duplicate space".
- **R8. Writing "Recent"** shows never-opened documents as "What you've had open lately"; empty
  "Untitled" documents pile up with no hint to clear them.
- **R9. ⌘K remembers the last search** when reopened instead of starting fresh / selecting it.
- **R10. Lists aren't alike:** Locations has a filter box, Events doesn't; each list's add box
  and empty state differ.

### Polish

- **P1. Settings** has no defaults for new documents (font, size, paper, view), no list of
  keyboard shortcuts, and no **app text size** (for easier reading) — worth adding for
  your mom especially.
- **P2. New map dialog** says "A map is for thinking out loud" even for a Drawn map.
- **P3. Tiny type off the scale:** 9–11 px badges (tab counts, POV initials, kind chips, map
  stars). Use 12 px or make them icons.
- **P4. "Subplots ①" badge** — not clear what the number means; it needs a tooltip or a clearer sign.
- **P5. Space overview art** — the placeholder lines in the hero look like a glitch.

### Found while fixing

- **P6. Connections panel** on an entry page can show a sideways scrollbar when a connection's
  wording is long ("Author reading corner — became part of"); it should wrap or shorten.
- **P7. Note previews** on the overview show raw "@Name" for mentions in bullets.

### Not covered yet (pass 2)

Drawn maps and mind maps in depth · Tasks / Projects / People / Ideas flows · Lore and Groups
pages · Notes outliner · trash and restore · backups and import · undo across features ·
keyboard-only use · a very long document (speed) · screenplay editor at narrow widths.

## Done

- 2026-12-04 — batches 1 and 2 (D75): B1, B2, L1, L2, L3, and R9.
- 2026-12-04 — batch 3 (D76, D77): R1, R2, R3.
- 2026-12-04 — batch 4 (D78): L4, L5, L6, R7.
- 2026-12-04 — batch 5 (D79): L7, L8, L10; mentions and citations open on click.
- 2026-12-04 — batch 6 (D80): L9, L11, R4, R5.
- 2026-12-04 — batch 7 (D81): R6, R8, R9 (already fixed), R10, P1–P7. Pass 1 of the audit is done.

## Suggested batches

1. **Fix what's broken:** B1, B2 — small.
2. **Writing knows the world:** L1 @-mentions in writing, L2 Scene tab, L3 search documents
   and text. The biggest step toward "interconnected".
3. **Room to work:** R1 slim story header, R2 panels give way at laptop widths, R3 one page
   setup per story.
4. **Every space is whole:** L4 overview shows writing, L5 planning projects hold documents,
   L6 cite sources, R7 planning and research examples.
5. **Time and arcs line up:** L7 events on timelines, L8 arcs on character pages, L10 one way
   of counting words.
6. **Pictures and maps:** L9, L11, R4, R5.
7. **Polish:** R6, R8–R10, P1–P5.
