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

Tasks / Projects / People / Ideas flows · Lore and Groups
pages · Notes outliner · keyboard-only use. (Trash, backups and undo; long documents and
scripts; maps in depth: see pass 2 below.)

## Findings — pass 2: keeping work safe (2026-12-04)

Tried hands-on in a throwaway copy of the full example (renamed "Pass 2 test space") and a
snapshot restored from it. What works: trashing and restoring an entry brings everything
back (scenes, continuity); a space moved to the library trash restores whole; daily
snapshots are taken and "Restore as copy" makes a separate space; Undo brings back a removed
story or a deleted scene with its words; the writing editor's own Undo works.

### Broken

- **S1. Removing a story can't be undone later.** The dialog says "nothing is deleted", but the
  story isn't in the Trash — only Undo brings it back, and Undo forgets everything when you
  leave the space. Meanwhile its scene documents stay in Writing (still labelled with the
  story and still opening with its chapter list) and its plot board stays in the sidebar.
  A removed story should go to the Trash, with its writing, and come back whole.
- **S2. Deleting a scene leaves its writing stranded.** The scene leaves the manuscript (499 →
  364 words) but its document stays in Writing, and that document's chapter list still shows
  the scene. Nothing is in the Trash, so after leaving the space the words can only be found by
  hunting in Writing. Deleted scenes (and deleted plan versions) should go to the Trash.
- **S3. Undo works on things you can't see, without saying so.** Renaming a character, then
  going to Writing and clicking Undo quietly changed the name back — no message, and the button
  only says "Undo (⌘Z)". Undo should name what it will undo ("Undo rename Nell Harrow") and say
  what it did.

### Rough

- **S4. Continuity after trashing a character is noisy.** Trashing one character gave 14
  separate items ("Scene 3 points at 2 entries that were deleted"): POV and cast counted twice,
  the character isn't named, it says "deleted" when they're only in the Trash, and there's no
  Restore button. Better: one item — "Nell Harrow is in the Trash but still in 14 scenes" —
  with Restore.
- **S5. Two Undo buttons on a document.** The top bar's Undo is greyed out while you type and
  the editor's toolbar has its own — both labelled "Undo (⌘Z)". It isn't clear which one undoes
  your writing.
- **S6. Can't tell a restored copy from the original.** The copy is named "Wrenfield (full
  example) (restored from Dec 4)" but the overview's title cuts it to "Wrenfield (full example)
  (res…", and the copy opens with no message. Show the whole name and say "This is a copy
  restored from Dec 4, 7:00 PM". Two restores on the same day get the same name.
- **S7. Same-named spaces.** The library can hold two "Wrenfield (full example)" spaces (adding
  an example again doesn't rename it), and imports only ever add one "(copy)".
- **S8. Trash wording.** Rows say "deleted just now" for things that aren't deleted; drawn maps
  show a fork icon.

### Missing

- **S9. No "Duplicate"** for a space (only via Export then Import, or a snapshot), and an
  entry's options menu has only "Move to trash" (no Duplicate).

### Polish

- **S10. Screen readers:** the library trash's buttons are all just "Restore" / "Delete
  forever" (not "Restore Pass 2 test space"); character directory cards' links have no name.
- **S11. Manuscript word target** reads "364 words of 0%" when no target is set.

Not tried by hand: Import and Export (they open file pickers and downloads). The code renames
an import that clashes with an existing space and never overwrites.

## Findings — pass 2: long documents and scripts (2026-12-04)

Tried in a throwaway copy with a 90,000-word document (30 chapters, 1,530 paragraphs) and a
short screenplay at window widths of 1280, 1024 and 800.

What works: the long document opens in about 0.2 s; typing in the middle is quick (key events
under 50 ms, about 22 ms per keystroke to the screen, no long pauses) in both views; it saves
after a pause without holding up typing; the status bar, outline and Overview, Progress and
Writing pages stay fast. The screenplay editor's toolbar fits at 800 px and nothing scrolls
sideways.

### Broken

- **W1. Page layout never settles on a long document.** In Page layout the pages are
  re-measured about 95 times a second while nothing happens. A chapter heading that starts a
  page loses its top margin; the measurement sees no margin, moves the heading back up the
  page, measures again with the margin, and flips forever. It keeps the computer busy (battery,
  fans) and **leaving the document takes 8–15 seconds**, because the constant updates hold up
  the page change (in the regular view leaving takes 0.07 s). Any document with headings near
  page ends can do this. Fix: measure a block's own margin, not the one the page start removes,
  and stop re-measuring when the result hasn't really changed.
- **W2. Page layout leaves a long empty space at the end.** When the pages are drawn smaller to
  fit the column, the full-size pages still take up room underneath: about 110,000 px of empty
  scrolling after the last page of the 90,000-word document. Switching to Page layout also
  keeps the old scroll position, which can land in that empty space with nothing on screen.
  Fix: clip the full-size room, and keep the cursor's place when switching views.

### Rough

- **W3. Screenplay text gets too small to write in.** The script is shrunk so a whole page width
  fits the column: 12.9 px at a 1280 px window, 8.8 px at 1024 and 9.1 px at 800 (Courier 12 pt
  is 16 px). Fix: keep it at least about 14 px and let the page scroll sideways, or close the
  outline panel to make room, when the column is narrow.
- **W4. The outline panel stays open at narrow widths.** At 800 px the app's sidebar folds away,
  but the document's outline panel keeps about 40% of the width, squeezing the writing. It
  should fold away on narrow windows (and come back with its button).
- **W5. Pasting counts as writing today.** Pasting 90,000 words made "Today 90,060" (and would
  count toward a streak or sprint). Pasted or imported text shouldn't count as words written
  that day, or only up to a sensible amount.

## Findings — pass 2: maps in depth (2026-12-04)

Tried in "Pass 2 test space (copy)": a new drawn map (objects, a road, a lake, names, entries
placed, a map inside a map, Trash and restore), a new Branches map (branches, @-mentions), the
story's plot board, and the drawn map editor at 1024 and 800 px.

**Works well:** drawing lines and areas, names, entries placed by reference ("On map" in the
list, "On a map: …" on the entry's page, for drawn maps and Branches maps alike), maps inside
maps with the trail back, undo that names the step ("Undo Draw lake — Audit drawn map"),
moving a map to the Trash with Undo, and restoring it.

### Broken

- **M1. A new Branches map ignores the keys it shows.** The bottom of the map says "Tab branch ·
  Enter next idea · type to rename", but the centre idea isn't selected when the map opens.
  Typing goes nowhere, Tab moves to the sidebar, and Enter then opened a sidebar link: it took
  me to the library. The centre should start selected (ready to rename).

### Missing

- **M2. A map can't leave the app.** No way to save a drawn map (or a Branches map or
  whiteboard) as a picture or PDF, or to print it. Map options offer only Duplicate and Move
  to trash. Writers want a map for the front of the book, or to show their group.
- **M3. Maps don't belong to a story.** New map can't say which story a map is for, and a
  story's page doesn't list its maps (only the plot board, under Story Map). With two or more
  books in a space, every map is in one list. (Inner maps and the plot board already carry a
  story; nothing lets you choose it.)
- **M4. Drawn maps need a mouse.** You can select everything with ⌘A, but you can't step
  through objects or pick one with the keyboard. A screen reader hears only "Audit drawn map —
  canvas". Lines and areas can only be drawn with a mouse (that's fine), but naming, moving,
  linking and deleting objects should work from the keyboard.

### Rough

- **M5. Drawn maps on smaller windows.** At 1024 px the map itself gets 368 px between the
  library and the properties panel, and the library's "Layers" tab is cut off ("Lay"). At 800 px
  it's about 385 px. The panels should fold away (like the writing panel, D88) and the tabs fit.
- **M6. Maps inside maps.** A map made from an unnamed house is called "Untitled place" (the
  object's kind, "House", would do). Inner maps sit flat in the sidebar beside their parents,
  so a world with towns and buildings makes a long list. When a parent map goes to the Trash,
  its inner maps stay, with no trail and nothing to say where they came from.
- **M7. A floor plan opens the library on roads and rivers.** The library could lead with what
  fits the map's look (walls, rooms and furniture for a floor plan).
- **M8. Clicking to place packs things too tightly.** Objects placed by clicking land touching
  each other, so "Harrow House" was written over the roof of the house below it.

### Polish

- **M9.** The plot board opens at 100%, cut off on the right, instead of fitting the screen.
- **M10.** One kind of map has three names: "Branches from a centre" (New map), "Branches" (the
  map's badge) and "Create Mind Map" (the story's quick actions).
- **M11.** Fitted to the screen (46% here), names on a drawn map shrink to about 6 px and can't
  be read. Names could keep a smallest readable size on screen.

## Findings — pass 2: planning entries, notes, lore and keyboard (2026-12-05)

Tried in the "Spring Book Fair" planning example (tasks, a project, people, ideas, a note) and
"The Tidelands (sample)" (lore, a group), then the whole app from the keyboard.

**Works well:** quick-add tasks that read dates ("… friday" lands on Friday, in This week),
the project page (tasks with progress, its writing, people involved), the Ideas board with
"Move to another column" for keyboard users, the Notes outliner (Enter, Tab, Shift+Tab,
⌘Enter done, ⌘↑ collapse, each step undone one at a time), lore rules with numbered
exceptions, and starter questions that turn into answers.

### Broken

- **E1. An idea's description can't be seen or changed on its own page.** The Ideas board
  shows "Cushions, a lamp, a 20-minute slot." under Author reading corner, but the idea's
  page has no description line at all, so there's no way to change it.
- **G1. A group's member count is wrong.** The Order of the Lamp says "Members 2" above three
  people: the leader isn't counted.

### Missing link

- **N1. A note doesn't list what it mentions.** Kick-off meeting @-mentions the book fair,
  Dana, Sam and Priya, and each of their pages shows "Mentioned in: Kick-off meeting", but the
  note's own Connections says "Nothing connected yet … it shows on both pages."
- **G2. A member's role stops at the group page.** The roster says Ilse is a "Lapsed novice",
  but the group's Connections (and Ilse's own page) say only "member".

### Rough

- **E2. A project's tasks hide their dates.** On Spring book fair the five tasks show no due
  day or priority, though the Tasks list shows both. You can't see what's due next.
- **E3. Connection labels break mid-word.** On Dana's page "involves" wraps as "involve / s";
  on the book fair, "became part of" wraps under the idea's name.
- **E4. Ticking a task off gives no sign.** It vanishes into the folded "Done" list with no
  message and no Undo, unlike removing a connection.
- **E5. A person in a planning space reads like a character.** Dana's page offers a Playlist
  and "Portraits, clothing, objects, places"; her tasks are filed under "Other" in "People in
  their life".
- **K1. Thirty-two Tab presses before the page.** The sidebar and top bar come first on every
  page, with no "Skip to content" link.
- **K2. Every page is called "Story Studio".** The window title never changes, so a screen
  reader doesn't say where you've landed, and browser history and tabs all look the same.
- **K3. Entry, story and map pages have no heading.** Their names are editable fields, so a
  screen reader's "jump to heading" finds nothing.
- **E7. A project's map with only tasks says "Nothing connected yet".** Tasks are kept off
  the map on purpose (D44), but the message makes the project look empty.

### Polish

- **E6.** An idea that already became part of a project still offers "Turn into a project".

## Findings — pass 3: research spaces and app-wide (2026-12-05)

Tried in the "Glass and Light" research example (sources, quotes, topics and sub-topics), then
the Spaces page, ⌘K search, Settings, the Idea button and the writing sprint.

**Works well:** sources with quotes and page numbers, "Used in" on a source, topics with a
trail to their parent, ⌘K finding words inside writing (with the words shown), the sprint, and
the settings for looks and new documents.

### Broken

- **A1. The ⋯ on a space card covers its date.** On the Spaces page the options button sits on
  the last letters of "Edited 49 minutes ago" (by up to 13 px).

### Missing link

- **T1. A broad topic looks empty.** "Glass" says "Nothing gathered yet" though its sub-topics
  hold three sources, a note and an essay.
- **T2. A topic leaves out writing, and counts its parent.** "Furnaces and tools" lists its
  parent "Glass" under "Everything on this topic", but not the essay that mentions it.
- **A3. The Idea button ignores the Ideas board.** In a planning space it saves to Notes, so
  a quick idea never reaches Ideas.

### Rough

- **T3.** A topic's sub-topics are listed twice on its page (Connections and Sub-topics).
- **A2. Settings doesn't say when you last backed up,** and doesn't say where to bring a
  backup back (Import is on the Spaces page).
- **A4. ⌘K doesn't show why an entry matched.** Search "anneal" and The Glassmaker's Handbook
  comes up with no hint; writing results show the words around the match.

## Done

- 2026-12-04 — batches 1 and 2 (D75): B1, B2, L1, L2, L3, and R9.
- 2026-12-04 — batch 3 (D76, D77): R1, R2, R3.
- 2026-12-04 — batch 4 (D78): L4, L5, L6, R7.
- 2026-12-04 — batch 5 (D79): L7, L8, L10; mentions and citations open on click.
- 2026-12-04 — batch 6 (D80): L9, L11, R4, R5.
- 2026-12-04 — batch 7 (D81): R6, R8, R9 (already fixed), R10, P1–P7. Pass 1 of the audit is done.
- 2026-12-04 — batch 8 (D83): S1, S2, S8, and the library and Trash button names from S10.
- 2026-12-04 — batch 9 (D84): S3, S5.
- 2026-12-04 — batch 10 (D85): S4, S6, S7, S9, S11 (S10 and S11 were mostly the testing tool,
  not the app). Pass 2's "keeping work safe" is done.
- 2026-12-04 — PDF export makes a real .pdf file (D86), asked for directly.
- 2026-12-04 — batch 11 (D87): W1, W2.
- 2026-12-04 — batch 12 (D88): W3, W4, W5. Pass 2's "long documents and scripts" is done.
- 2026-12-05 — batch 13 (D89): M1, M6, M8, M10. M9 kept by design (R5: a board too big to
  read when fitted opens at a readable size at its start).
- 2026-12-05 — batch 14 (D90): M3.
- 2026-12-05 — batch 15 (D91): M2.
- 2026-12-05 — batch 16 (D92): M4, M5, M7, M11. Pass 2's "maps in depth" is done.
- 2026-12-05 — batches 17–19 (D93, D94, D95): E1–E6, G1, G2, N1, K1, K2. Pass 2 is done.
- 2026-12-05 — D96: K3, E7.
- 2026-12-05 — D97: pass 3 (research spaces and app-wide) — A1–A4, T1–T3.
- 2026-12-07 — D103: the writer's review (WRITER-REVIEW.md) — bugs B1–B4 fixed, and P1-1
  automatic backups. Still to do from its Priority 1 list: P1-3 to P1-8 (P1-6 needs a yes
  for a small dependency first).
- 2026-12-07 — D104: P1-3, mentions that read like prose, and other names ("Also called").
- 2026-12-07 — D105: P1-4, a reading column by default in Continuous view (replacing D71's
  full width), typewriter scrolling and dim the rest in Focus.
- 2026-12-07 — D106: P1-5, Start writing without planning first (new story, empty
  Manuscript, and Add a chapter in the editor's scene list).
- 2026-12-07 — D107: P1-6, smart punctuation as you type (curly quotes, em dash, …), with
  a Settings switch; no new dependency.
- 2026-12-07 — D108: P1-7, hide the sidebar with ⌘\ (or the top bar button), smaller
  minimum for screenplay pages, character names on one line.
- 2026-12-07 — D109: P1-8, a 150,000-word test book (development builds) and timings;
  Outline 1.5 s → 60 ms and Timeline 0.76 s → 50 ms (growing text boxes fitted in one
  pass), lighter saves while writing, a notice before long PDFs.
- 2026-12-07 — D110: P2-1, Read / Write in the Manuscript tab: write straight through the
  book, each scene its own editor saving to its own document, arrows cross scenes, editors
  only near the screen.
- 2026-12-07 — D111: P2-2, find and replace across a story or the whole space, listed by
  chapter; one undo step, a version of each changed document kept first, open editors
  follow the change.
- 2026-12-07 — D112: P2-3, "In the manuscript" on people and place pages (mentions,
  chapters, last seen, "Link these"); the continuity check flags people named in a scene but
  not in its cast, and the other way round.
- 2026-12-08 — D113: P2-4, a calmer story page: six tabs instead of ten, each with its views
  inside; a short Overview dashboard; the mockup layout kept as Plan → All in one; the
  header folds to one line.
- 2026-12-08 — D114: P2-5, one Today on the Spaces page adding up every space, one daily
  goal for all of them (an app setting), and on each story its target, date, the words a
  day it needs, and its own words-per-day chart.
- 2026-12-08 — D115: P2-6, "Export the book": standard manuscript format, a reading copy or
  the story's own setup; title page with word count, dedication, chapter headings as
  written, numbered or both; and ePub. The choices stay with the story.
- 2026-12-08 — D116: P2-7, new story spaces start with Sources (citation, quotes, where
  used); the Lantern Coast example has two. Links across spaces left for later.
- 2026-12-08 — D117: P2-8, loading placeholders for map and document pages; map names
  planned at their zoomed-out size, crowded minor ones wait for a closer zoom; pictured
  timeline cards keep their scene number.
- 2026-12-08 — D118: P3-1, a "Names" continuity check for names spelled two ways
  (Tamzin / Tamsin), with "Change to …" across the story or "It's another name for …".
- 2026-12-08 — D119: P3-2, Born and Died on characters; ages beside names in scene
  details; a continuity problem for someone in a scene before birth or after death.
- 2026-12-08 — D120: P3-3, Manuscript → Pacing, words per scene or chapter coloured by
  point of view, with turning points, point-of-view changes and the average marked.
- 2026-12-08 — P3-4 (sync through a cloud folder) put off at the user's choice.
- 2026-12-08 — D121: P3-5 part 1, script breakdown (by scene, character and place, with
  pages in eighths) from the script toolbar and a script story's Manuscript tab; CSV
  download.
- 2026-12-08 — D122: reported bug, a Word file from a screenwriting app failed with "Not
  implemented". Word files are tidied before reading; screenplays in Word come in as
  screenplays with their title page.
- 2026-12-08 — D123: "Import a story" keeps a screenplay as a script: a scene per scene
  heading, characters from who speaks, places from headings, each scene's cast and place
  filled in. Transitions styled as scene headings are read as transitions.
- 2026-12-08 — D124: scripts always read as scripts: the Manuscript read-through in
  screenplay layout (indents, CONT'D, scene numbers across the story); a script story
  exports only in screenplay formats.
- 2026-12-08 — D125: production scripts: lock scene numbers (12A, 12B for added scenes,
  across the story) and revision colours with * marks; shown in the editor, read-through,
  PDF, Print, Word (numbers and header) and Fountain (#12A#). Each scene's editor now
  numbers on from the story's earlier scenes.
- 2026-12-09 — D126: Final Draft (.fdx) import (story or document; elements, styling,
  title page, scene numbers, locked when they show a production script) and export
  (a script, or a script story's whole manuscript). P3-5 complete.
- 2026-12-10 — D127: compare versions (marked up or side by side, only the changes, scripts
  in screenplay layout) from the History panel; keep and compare a version of the whole
  book from the Manuscript tab. P3-6 complete.
- 2026-12-11 — D128: the Writing Studio shows a story's scenes in one scroll (prose and
  scripts); the sidebar scrolls to a scene instead of opening a new page, and highlights
  the scene you've scrolled to.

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

Pass 2 — keeping work safe:

8. **Nothing goes missing:** S1 removed stories, S2 deleted scenes and plan versions go to the
   Trash with their writing; S8 Trash wording.
9. **Undo says what it does:** S3 named undo and a message, S5 one clear Undo while writing.
10. **Copies and clean-up:** S4 continuity names the trashed entry with Restore, S6, S7, S9,
    S10, S11.

Pass 2 — long documents and scripts:

11. **Page layout that settles:** W1 stop the endless re-measuring (and the slow leave), W2 no
    empty space at the end and keep your place when switching views.
12. **Scripts and narrow windows:** W3 a readable script size, W4 the outline folds away on
    narrow windows, W5 pasted words don't count as today's writing.

Pass 2 — maps in depth:

13. **Maps that start right:** M1 a new Branches map ready to type, M8 placed objects that
    don't crowd, M6 inner maps named after their object, nested in the sidebar and noted when
    their parent is trashed, M9 the plot board fits on opening, M10 one name for Branches maps.
14. **Maps belong to stories:** M3 choose a story for a map, and list a story's maps on its page.
15. **Maps leave the app:** M2 save a map as a picture (PNG) or PDF, and print it.
16. **Maps on small windows and keyboards:** M5 panels that fold and tabs that fit, M4 keyboard
    selection and moving, M7 a library that leads with what fits the look, M11 readable names
    when zoomed out.

Pass 2 — planning entries, notes, lore and keyboard:

17. **Pages that tell the truth:** E1 ideas show their description, G1 count the leader, N1 a
    note lists what it mentions, G2 roles carry through, E3 labels that don't break words.
18. **Tasks and people for planners:** E2 dates on a project's tasks, E4 Undo when ticking a
    task, E5 people pages that suit a planning space, E6.
19. **Keyboard and screen readers, app-wide:** K1 skip to content, K2 page titles.

Examples (D101): R7 is replaced — the three new examples (The Lantern Coast, The Hollis
Family Reunion, Lighthouses) cover every kind of space, with every field filled in.
