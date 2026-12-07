# Omnia — a writer's review (2026-12-07)

An evaluation of Omnia v0.1.2 from the point of view of a working novelist, screenwriter and
editor, and of a product designer. Nothing in the app was changed for this review.

**How it was done.** I ran the app (dev build, Chrome engine — the same engine family as the Mac
app's window) at 1440×900 and 1024×700, in dark and light. I made a fresh copy of the Lantern
Coast example and worked in it: every story tab, the writing editor and its panels, Focus, @-mentions,
the screenplay editor, characters, a drawn map, search, quick capture, new-story and new-document
flows, Settings, and the research space. Where behaviour mattered and the screen couldn't show it, I
read the code or ran a throwaway test (deleted afterwards). The test copy is in the Trash.

**Not covered:** the Windows build, the Mac app's own Save and Print windows, print output, the
planning space beyond its overview, very large books (see P1-8), and how it feels after weeks of
real use.

Labels used below: **Bug** = confirmed wrong behaviour. **Usability** = works as built, but gets in
a writer's way (confirmed by trying it). **Opinion** = my design judgement.

A note on bias: I built most of this app. I've tried to judge it as if I hadn't.

---

## 1. Overall assessment

Omnia is the most _connected_ free writing tool I know of. Characters, places, lore, scenes,
timelines, arcs, subplots, clues, maps and the manuscript are all one web of linked records, and the
app uses those links well. A character's page knows which scenes they're in and where their arc turns.
The story's continuity panel spots a clue that pays off before it's planted. The planner,
encyclopedia and maps are well past "prototype". In places they're better than paid tools.

The weak side is the part a writer spends 90% of their time in: **the drafting experience and the
safety of the words**. The editor is good but not yet a place I'd write 100,000 words without
worrying. Everything lives in one store inside the app with no automatic copy on disk. You draft one
scene at a time. Lines run very long in Focus. There are no smart quotes. And a renamed character
keeps their old name in exports.

None of these are deep problems. Most are days of work, not months. But together they decide
whether Omnia is a writer's _main_ tool or a very good planning companion.

**In one line:** an excellent story-planning and worldbuilding studio with a capable editor
attached. It's a short, specific list of fixes away from being a tool you could trust with a whole
novel.

---

## 2. What it does particularly well

**One connected world (the core idea, and it works).**

- Type "@" anywhere — prose, summaries, notes, map cards — and you can link an entry, or create a
  new one right there. While writing scene 1, "@Bra" offered _Bram Hollow_ plus "Create 'Bra' as
  Character / Location / Lore…".
- Wren's character page pulls everything together automatically:
  - her arc: wants, needs, flaw, and six journey steps tied to scene numbers
  - her relationships
  - the 11 scenes she's in
  - her playlist
  - the maps she's on
  - "Belongs to" both stories

  Nothing there was entered twice.

- The shared world is genuinely shared: two stories (a novel and a screenplay) use the same cast and
  places.

**The story planner is deep, and it's honest about structure.**

- Seven starting shapes: Three acts, Hero's Journey, Save the Cat, Five acts, Seven-point,
  Kishōtenketsu, and Blank.
- Each shape gives you editable scaffolding, not a cage.
- The Outline, Scene board, Story Map and Timeline are all views of the _same_ plan.
- The Timeline separates story order from chronological order. Flashbacks are labelled
  ("Flashback · before scene 2").
- **Continuity checks** are the standout feature. They're worked out from the plan, with nothing
  extra to fill in:
  - a clue paid off before it's planted
  - one person in two places at once
  - a character's turning point in a scene they're not in
  - a subplot that fades out
  - an entry in the Trash still used in scenes

  I haven't seen this in Scrivener, Plottr or Campfire.

- **"Not placed yet"** is a lovely pantser-friendly touch. You can jot "Tamsin's father walks into
  the fog" before you know where it goes.
- The Arcs tab grid ("Across the story": who's in which scene, and where their arc steps land) is
  exactly what an editor draws by hand on a whiteboard.

**The Writing Studio covers more than most.**

- Continuous and page layouts, with real page setup: paper, margins, fonts, and a page setup shared
  across the whole story.
- Footnotes, comments, tables and pictures.
- Find and replace within a document, with match-case and whole-word options.
- Version history: kept automatically every ~20 minutes and on breaks, plus named versions.
- A rescue save when the window closes.
- Sprints, a daily goal, and a streak.
- A proper screenplay mode (scene headings, character cues, a title page) with **Fountain** export.
  Prose exports to PDF, Word, Markdown and plain text, and the whole manuscript compiles to
  PDF or Word.

**Local-first, private, free.** No account and no cloud. The app asks the system to keep its storage
from being cleared. For the people this is for, that matters.

**Craft and consistency of the interface.**

- One design language everywhere. Calm dark and light themes, eight colour themes, and three text
  sizes.
- Plain, kind wording: "Things that need to happen, before you know where."
- Undo tells you what it undoes.
- There's a Trash for spaces, entries, scenes, stories and versions.
- Keyboard shortcuts and screen-reader labels on almost every control. Every toolbar button I
  checked had a real label.

**Quick capture.** "Idea" in the top bar opens a one-line box that saves to Notes and understands
@-mentions. You're one click from idea to recorded.

**Search covers your prose.** ⌘K for "Gannet", a minor character named only in the prose, found the
scene.

---

## 3. Strongest and weakest features

**Strongest:**

1. Continuity checks.
2. The character page: arc, connections, scenes, all automatic.
3. Outline ⇄ board ⇄ timeline as one plan, with story time vs. reading order.
4. @-mention-to-create, everywhere.
5. Drawn maps and relationship maps (rare in free tools).

**Weakest:**

1. **Safety of the words.** There are no automatic backups to disk (P1-1).
2. **Drafting flow.** You write one scene at a time, and the whole-book view is read-only (P2-1).
3. **Reading comfort in Focus and at the default width.** Lines run to ~154 characters (P1-4).
4. **Too many views on the story page.** There are 10 tabs, and the Overview repeats most of them
   (P2-4).
5. **Names in prose.** @-mentions force the full entry name into your sentences. Plain names don't
   count as appearances (P1-3, P2-3).

---

## 4. Polished vs. underdeveloped

**Feels finished:**

- the character page and relationship map
- the Outline and the "Not placed yet" panel
- the Scene board
- the Arcs tab
- the continuity panel
- the editor toolbar and side panels (Outline / Scene / Details / Comments / History)
- quick capture
- Settings
- the examples
- the light/dark themes

**Feels underdeveloped:**

- The **Manuscript tab.** It's a good read-through of the book, but you can't type in it. Each scene
  has a "Write" button. An empty story's manuscript is a dead end: it says "Add scenes in the Outline
  to start writing" next to an empty box, with no button.
- **Focus mode.** It hides everything, but the text runs edge to edge (about 154 characters a line at
  1440 px). It's pinned to the top of the screen, and there's no typewriter scrolling.
- The **screenplay editor.** The basics are solid, but at 1440 px with the side panel open, the US
  Letter page (714 px) is wider than its column (641 px). The right edge is clipped and you have to
  scroll sideways. It has no production features (revisions, locked scene numbers, reports).
- **Writing stats.** The daily goal and streak are per space, so a writer with three projects has
  three separate "today"s.
- **Research.** It lives in a separate kind of space, and links can't cross spaces. A novelist's
  sources either sit in a custom "Source" type inside the story space or live apart from the book.

---

## 5. Problems that would frustrate regular users

### Bugs (confirmed)

| #   | What happens                                                                                                                                                                                                                                                                                                                                                                                       | Where                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | **Rename a character and your exports keep the old name.** The editor shows each @-mention's _current_ name, but Word, PDF, Markdown, plain text and copied text print the name it had when it was mentioned. I tested it: mention "Bram Hollow", rename him to "Bram Holloway", and the export still reads "She saw Bram Hollow". A writer will only find this in the file they send to an agent. | `src/features/writing/editor/mention.ts` (stored `label`), `src/core/richText.ts:85,192,279`, `src/features/writing/exchange/docx.ts:93`, `pdf.ts:118` |
| B2  | **Picking an @-mention adds a trailing space**, so the punctuation you type next lands after it: "…and then at Bram Hollow ." This happens in almost every sentence that ends on a name.                                                                                                                                                                                                           | mention insert in `MentionSuggest.tsx` / `mention.ts`                                                                                                  |
| B3  | **Theme chips overflow their column** on the story header ("Tradition and progress" sticks 40 px into the Progress card at 1024 px, and you can see it at 1440).                                                                                                                                                                                                                                   | `StoryHeader.module.css`                                                                                                                               |
| B4  | **The screenplay page is clipped** at common laptop widths with the side panel open, so you have to scroll sideways.                                                                                                                                                                                                                                                                               | writing canvas, `Writing.module.css` / `paged.ts`                                                                                                      |

### Usability (confirmed by using it)

- **There is no automatic copy of your work on disk.** Everything is in the app's internal database.
  Backups are manual, with a weekly reminder. D5 planned "automatic rolling backups … in a visible
  folder", but that was never built. The desktop app may only write a file you pick in a Save window.
  For someone writing a book over a year, this is the single biggest risk in the app.
- **Starting to write takes four steps.** A discovery writer has to:
  1. click New story
  2. choose a structure ("Blank")
  3. click Start planning
  4. type a scene title in the Outline

  Only then can they open the Manuscript, find the scene and press Write.

- **@-mentions can't match how prose names people.** Your sentence always shows "Bram Hollow", never
  "Bram" or "the old man". So writers will stop using @ in prose, and the links stop being made.
- **"Mentioned in" only counts @-mentions.** Wren is named all through the manuscript, yet her page
  lists one mention ("Ideas for book two"). Her "Scenes · 11" comes from the plan's cast, not the
  text.
- **Find and replace works on one document at a time.** Renaming a minor character across 40
  chapter documents means 40 searches.
- **No smart punctuation.** Straight quotes stay straight in the saved text, and "--" stays "--".
  Word, Pages, Scrivener and Ulysses all fix these as you type. Manuscripts sent out with straight
  quotes look unprofessional.
- **The main sidebar can't be hidden while writing** (only in Focus, which hides everything). At
  1024 px, the app sidebar, the scene list and the toolbar leave a ~520 px page.
- **The story page is crowded.** It has 10 tabs. The Overview alone contains the outline, a story
  map, scene details, the timeline, arcs, subplots, storyboards, quick actions, premise, synopsis,
  cast, places, the playlist and maps. At 1024 px the header fills the whole first screen and the
  tabs wrap onto two lines.
- **Character list names wrap mid-name** ("Wren / Calloway") in the narrow list on the Characters
  page.
- Map and relationship-map pages flash **blank for a moment** while they load.
- Example labels **collide** on the drawn map at the default zoom (around Port Ember).

### Opinion

- On a new document, the default width "Full — the whole writing area" is the wrong default for
  prose. Readers and writers both do best at about 60–75 characters a line.
- Scene board, Story Map, Outline and Timeline overlap. The flexibility is good, but four places to
  do the same job is a lot to learn. The Storyboard and the plot-board map add two more.

---

## 6. How it compares

| Tool                       | Where Omnia is ahead                                                                                                      | Where Omnia is behind                                                                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scrivener**              | Worldbuilding, arcs, subplots, clues, continuity, timelines and maps, all linked. Far friendlier to learn. Modern design. | Scrivener lets you edit many scenes as one continuous text ("Scrivenings"). It also has project-wide replace, a deep Compile (manuscript formats, ePub), snapshots of the whole project with compare, and backups to a folder on every close. |
| **Plottr**                 | Plotting is just as visual, _and_ you write in the same app. Continuity checks. Free.                                     | Plottr has more timeline-grid flexibility (any rows you like).                                                                                                                                                                                |
| **Campfire / World Anvil** | Local, private and free. The planner and manuscript are tied into the world. Drawn maps.                                  | Breadth of ready-made templates, and sharing or publishing a world.                                                                                                                                                                           |
| **Dabble / Atticus**       | Much deeper planning and worldbuilding.                                                                                   | Continuous drafting, sync between devices, and nicer book formatting on export.                                                                                                                                                               |
| **Ulysses / iA Writer**    | Structure and world.                                                                                                      | Typing comfort: line width, typewriter scrolling, smart punctuation, calm Focus.                                                                                                                                                              |
| **Final Draft / Highland** | It's tied into the story world.                                                                                           | Revision colours, locked scene numbers, production reports, Final Draft (.fdx) import and export. Omnia's screenplay mode is fine for a spec draft, but not for production.                                                                   |

Conceptually, Omnia sits where no single tool does: **Plottr + Campfire + a decent word processor, in
one local app.** That's a real gap in the market. To win it, the word-processor third has to feel as
trustworthy as the other two-thirds.

---

## 7. Can it become a professional, competitive studio?

Yes. The hard parts are already done:

- the linked data model
- undo throughout
- the planner and continuity checks
- page layout and export
- a desktop app with signed updates

What's missing is mostly in one area (drafting comfort and safety). The architecture already allows
for it: the storage adapter, the per-document editor, `writingSearch.ts`, and the name-finding code
in `storyImport.ts`. The main long-term risk is not technical. It's **scope**: every new view adds to
a story page that is already crowded. The roadmap below leans toward deepening and simplifying, not
widening.

---

## 8. Improvement roadmap

### Priority 1 — essential

**P1-1. Automatic backups to a real folder.**

- _What:_ Keep rolling `.storyworld` backups in a visible folder, for example `Documents/Omnia
Backups`. Make one on quit and at most once an hour while you're writing. Keep the last 10, plus
  one per day for a month. Settings shows the folder, the time of the last backup, and "Open folder".
- _Why:_ Today one damaged store, or one accidental uninstall, loses everything since the last manual
  backup. Writers judge a tool by whether it ever lost a page.
- _Writer's gain:_ You never have to think about it. A cloud-synced Documents folder gives you an
  off-site copy for free.
- _How:_ The backup file already exists (`core/exchange.ts`, "Back up everything"). Add a scoped
  `fs:allow-write-file` / `fs:allow-mkdir` / `fs:allow-read-dir` / `fs:allow-remove` permission for
  `$DOCUMENT/Omnia Backups/**` in `src-tauri/capabilities`. Add a small scheduler in `state/` and a
  "Restore from backup" list. In the browser build, keep the reminder.

**P1-2. Fix B1: exports must use the entry's current name.**

- _What:_ Mentions are written out with their entry's current name everywhere.
- _Why:_ It's silent data corruption in the one file that leaves the app.
- _How:_ Give `toPlainText` / `toHtml` / `toMarkdown` and the docx/pdf writers an optional
  `titleOf(id)`, the same one the editor uses, and pass it in from `exportDocument` and
  `manuscriptDocument`. Also refresh the stored `label` when an entity is renamed, so copy and paste
  and old files stay right. Add a test: rename, then export.

**P1-3. Mentions that read like prose.**

- _What:_ A mention can show the text you typed ("Bram", "the old man") while linking to Bram
  Hollow. Entries get **aliases** ("Also called"). The @ list matches aliases, and choosing one keeps
  your wording. Fix B2 at the same time: don't add a space if the next character is punctuation.
- _Why:_ Today, linking a name rewrites your sentence, so writers won't use @ in prose, and every
  "appears in" feature downstream starves.
- _How:_ The mention node already has a `label` attribute. Add `shown` text (when it's set, the node
  view prints it). Aliases are a list field on entities, and the import feature's `also` names can
  fill it.

**P1-4. A readable page by default, and a real Focus mode.**

- _What:_ Default "Width while writing" to about 70 characters for prose (keep Full as a choice).
  Centre Focus vertically, and add **typewriter scrolling** (the line you're on stays at the middle
  of the screen) and an option to dim other paragraphs.
- _Why:_ At ~154 characters a line, your eye loses its place. This is the most-felt comfort issue in
  long sessions.
- _How:_ The width setting already exists (`PageSetup` "Width while writing"). Change the default in
  `pageSetup.ts`. Typewriter scrolling is a small ProseMirror plugin that scrolls the cursor's line
  to the centre.

**P1-5. Start writing without planning first.**

- _What:_ A new story offers **Start writing** next to the structure cards. It makes "Chapter 1" with
  one scene and opens the editor. The empty Manuscript gets the same button. In the editor's scene
  list, "+" adds the next scene _or chapter_ without visiting the Outline.
- _Why:_ Pantsers are half of all novelists. Right now the app asks them to plan before they can type
  a word.
- _How:_ Reuse the Blank structure plus `createDocument` with a `planNodeId`. The scene list already
  has "Add a scene at the end".

**P1-6. Smart punctuation.**

- _What:_ Curly quotes and apostrophes, em dashes from "--", and "…" as you type, with a Settings
  switch to turn it off (and off by default in screenplays and Fountain).
- _Why:_ Professional manuscripts need it, and fixing it later is error-prone.
- _How:_ Tiptap has a small official Typography extension (`@tiptap/extension-typography`). It's
  small, but it's a new dependency, so it needs your OK. Writing ~40 lines of input rules ourselves
  also works.

**P1-7. Layout fixes for laptops.**

- _What:_
  - Fix B3 (let the chips wrap and shrink within their column).
  - Fix B4: page views zoom to fit the column width when it's narrower than the paper.
  - A ⌘\ shortcut to hide the main sidebar on any page.
  - Stop names wrapping mid-name in the Characters list (truncate on one line).
- _Why:_ Most writers use 13–14" laptops, where every pixel goes to the page.
- _How:_ CSS in `StoryHeader.module.css`, plus `zoom.ts` (it exists) to auto-fit, plus a sidebar
  state in `AppShell`.

**P1-8. Test with a full-length book.**

- _What:_ Build a test space with a 150,000-word novel (80 chapters, 300 scenes, 200 entries, 50
  pictures). Measure opening the space, typing in a long scene, opening the Manuscript tab, search,
  export, and backup.
- _Why:_ Every document's text is held in memory, and the Manuscript tab draws every scene at once.
  Fine for the examples, but not proven for a real book.
- _How:_ A script that generates the test space through `core/ops`, plus a timing test. If the
  Manuscript tab is slow, draw only the scenes on screen.

### Priority 2 — meaningful enhancements

**P2-1. Write straight through the book in the Manuscript tab.**

- _What:_ Make the Manuscript tab editable: each scene is its own editor, one after another, with
  thin scene dividers, and only the ones near the screen are loaded.
- _Why:_ Drafting and revising move across scene boundaries all the time. Clicking "Write" per scene
  breaks the flow.
- _How:_ Mount `DocumentEditor` instances in sequence. Each one still saves to its own document, so
  versions, comments and word counts stay per scene.

**P2-2. Find and replace across the whole story or space.**

- _What:_ A results list grouped by chapter with "Replace" / "Replace all". The whole replace is
  **one undo step**, and the app takes an automatic version of every changed document first.
- _Why:_ Renaming a character, changing a place name, fixing a repeated tic.
- _How:_ `core/writingSearch.ts` already searches all text. Add a replace operation in `core/writing.ts`
  that returns one patch set.

**P2-3. "In the manuscript" on every entry.**

- _What:_ Count plain-text appearances of an entry's name and aliases in the prose: "Wren —
  214 mentions in 11 chapters; last seen chapter 6". Offer "Link these" to turn them into mentions.
  Flag scenes where a character appears in the prose but isn't in the scene's cast, or the other way
  round.
- _Why:_ It connects the world to the actual writing without any extra work. It's also an editor's
  favourite check ("you forgot Tamsin for five chapters").
- _How:_ The name-matching code in `core/storyImport.ts` (`findNames`) and `core/mentions.ts`.
  Work it out from the text on demand rather than storing it. Add a new continuity check in
  `core/continuity.ts`.

**P2-4. A calmer story page.**

- _What:_
  - Turn the Overview into a true dashboard: progress, the next scene to write, continuity, the
    cast, and recent changes. Not full copies of the Outline, Map, Timeline and Arcs.
  - Group the tabs into five: **Plan** (Outline · Board · Map), **Time**, **Characters** (Arcs ·
    Subplots · Clues), **Pictures** (Storyboard · Mood), and **Manuscript**.
  - Let the header fold away to one line.
- _Why:_ It lowers the amount there is to learn, it fits 1024 px, and every tool keeps its home.
- _How:_ Mostly rearranging existing components in `Planner.tsx` / `StoryDashboard.tsx`. No feature is
  removed.

**P2-5. Goals that span projects, and deadlines.**

- _What:_ One "Today" across all spaces on the Spaces page, and one daily goal. Per story, a
  deadline ("85,000 words by 1 June → 612 a day"), and a simple chart of words per day.
- _Why:_ Writers set goals for themselves, not per folder.
- _How:_ `core/writingStats.ts` already logs daily counts per space. Add them up across spaces in the
  library store, and store the goal in app settings.

**P2-6. Manuscript formatting choices on export.**

- _What:_ Presets: **Standard manuscript format** (12 pt Courier/Times, double-spaced, header with
  surname/title/page, "#" scene breaks, a word count on the title page), **Reading copy**, and
  **ePub**. Front matter (title page, dedication) and a choice of chapter-heading style.
- _Why:_ Submitting to agents and editors needs standard manuscript format. ePub lets you read your
  draft on a phone or Kindle, which is a classic revision trick.
- _How:_ Extend `manuscriptDocument` options and page setup presets. ePub is a zip of XHTML; JSZip is
  already used for backups.

**P2-7. Research next to the book.**

- _What:_ Add Source (with quotes) to the story space's starting types. Optionally, let an entry
  link to an entry in another space (read-only preview).
- _Why:_ Novels need research, and today it lives in a different space.
- _How:_ A preset change in `core/presets.ts`. Links across spaces are a bigger change, so do that
  one later.

**P2-8. Small polish.**

- Loading placeholders instead of a blank canvas on map pages.
- Collision-aware labels at the drawn map's opening zoom.
- Timeline cards keep their scene number even when they have a picture.
- Character list names stay on one line.

### Priority 3 — advanced capabilities

**P3-1. Name-consistency checks (no AI).**

- _What:_ Flag near-duplicate spellings of names across the manuscript, such as Tamsin / Tamzin, or
  Calloway / Callaway, with one-click fixes.
- _Why:_ It's a common, embarrassing error that spell-check can't catch in invented names.
- _How:_ Compare the found names against entry titles and aliases by edit distance. It fits beside
  the continuity checks.

**P3-2. Story time that knows people.**

- _What:_ When a scene has a story date and a character has a birth date, show "Wren, 17" in the
  scene details, and warn if someone appears after their death date.
- _Why:_ Ages and deaths are the most common continuity slips in long series.
- _How:_ The custom calendars and `storyTime.ts` exist, and characters have a Status field. Add
  "born"/"died" date fields and a check.

**P3-3. Pacing view.**

- _What:_ A chart of words per chapter or scene, plus where the turning points and POV changes fall
  across the book.
- _Why:_ It shows sagging middles and lopsided chapters at a glance, the way an editor reads.
- _How:_ All the data is already in the plan (word counts, moments, POV). It's one chart component.

**P3-4. Sync through your own cloud folder.**

- _What:_ Optionally store a space as a folder of files in iCloud Drive or Dropbox, so the same
  books work on two computers.
- _Why:_ Writers work on a desktop and a laptop. Today moving between them means export and import.
- _How:_ This is what the `StorageAdapter` layer was built for. It's a big change (conflicts,
  locking), so it needs a decision before any work starts.

**P3-5. Screenplay production tools.**

- _What:_
  - Lock scene numbers.
  - Revision colours and marks.
  - Breakdown reports (which characters and places are in which scenes), drawn from the linked
    world.
  - Final Draft (.fdx) import and export.
- _Why:_ It's the step from "spec script" to "film it". The linked world makes the reports almost
  free.
- _How:_ `screenplay.ts` plus the cast and place links already on scenes. FDX is XML.

**P3-6. Compare versions.**

- _What:_ Side-by-side or marked-up comparison of a scene against any kept version, plus "Keep a
  version of the whole book" before a big revision.
- _Why:_ It makes bold revision safe.
- _How:_ The history versions already exist. Add a text diff view and a batch "keep version" across
  a story's documents.

---

## 9. Verdict

**Would I choose Omnia as my main app to write a whole novel today? Not quite — but I'd choose it
today as my main app to _plan_ one, and it's close to being both.**

For planning, it beats what I'd normally use:

- the outline and board as one plan
- story time vs. reading order
- arcs tied to scenes
- continuity checks
- a world that knows its stories

I'd happily build a book's bible and structure here.

For drafting 100,000 words over a year, three things stop me from trusting it completely:

1. **My words exist in one place with no automatic copy on disk.** That's a deal-breaker for a
   professional until P1-1 ships.
2. **Exports can print a character's old name.** I'd have to proofread every export for it.
3. **The drafting feel is a step behind** the tools I'd otherwise write in: one scene at a time,
   very long lines in Focus, straight quotes, and links that rewrite my sentences.

For a screenplay, I'd plan it here and export to Fountain for the final draft. The script editor is
fine for a spec draft but not for production.

**With Priority 1 done** (a few focused weeks, no redesign), my answer becomes **yes, for novels and
short fiction.** Add P2-1 to P2-3 (write straight through, replace across the book, names in the
prose feeding the world), and Omnia would be one of the few tools where planning, world and
manuscript genuinely help one another, rather than three apps in one window. That's the thing worth
protecting: deepen it and tidy it, rather than widening it.
