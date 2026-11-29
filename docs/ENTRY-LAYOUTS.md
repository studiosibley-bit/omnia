# Entry layouts — making every type feel purpose-built

_Proposal, 2026-11-28. Status: awaiting approval._

Today every entry is the same form: title, summary, tags, a list of fields. That's a good
foundation, but a Note, a Task and a Character are used in completely different ways. This document
decides, type by type, what each one should actually feel like to use.

## The idea in one sentence

**Same data underneath, different "rooms" on top.** Every entry stays an entity with fields and
links (so everything still connects — the one-graph principle), but each type gets:

1. a **page layout** — how a single entry looks and is edited, and
2. a **list view** — how many entries of that type are shown together.

Layouts are a small reusable set (not one-off screens per type), so a user who creates their own
type — say "Recipe" or "Spell" — can pick whichever layout suits it. The presets just choose good
defaults. Switching layout never loses data; it only changes presentation.

## The page layouts

| Layout        | Feels like                    | What makes it special                                                                                                                       |
| ------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Outline**   | Workflowy                     | The whole page _is_ an infinitely nested bullet list. Tab / Shift-Tab to indent, collapse any bullet, zoom into a bullet, drag to reorder. Any bullet can be promoted to its own entry. Fields tucked away. |
| **Profile**   | A magazine profile            | Portrait hero, role line, a quote, traits as chips. Short fields become a compact fact sheet; long fields become reading sections with a section nav. Relationship mini-graph. |
| **Article**   | An encyclopedia entry         | Long-form sections with a table of contents down the side and an "infobox" of facts on the right. For lore you read more than edit.          |
| **Place**     | A travel-guide page           | Cover image, a breadcrumb of where it sits ("The Tidelands › Saltmere › The Gullet Light"), places within it, and who lives or happened here — all derived from links. |
| **Moment**    | A dated record                | The date is the headline. Where, who was involved, what caused it, what it led to (cause → effect links). Later: a mini timeline.           |
| **Checklist** | A to-do app                   | A big check-circle by the title; due date and priority as chips; sub-steps as a checkable outline; progress bar for projects.                |
| **Reference** | A bibliography card           | Formatted citation at the top (author, title, date, link); key points as an outline; quotes as highlighted blocks; "used in" list.           |

Every layout shares the same chassis: title, summary, tags, Connections, and an "All fields" drawer
so nothing is ever hidden permanently.

## The list views

| View         | Best for                    | Notes                                                    |
| ------------ | --------------------------- | -------------------------------------------------------- |
| **Gallery**  | People, characters, objects | Portrait/cover cards (what exists today, improved).      |
| **Table**    | Anything with many facts    | Spreadsheet-like rows; sort and filter by any field.     |
| **Tree**     | Places, topics, rules       | Nested by "Part of"; expand/collapse.                    |
| **Checklist**| Tasks                       | Tick off inline; group by status, due date or project.   |
| **Board**    | Ideas, projects             | Kanban columns from a choice field (e.g. Stage, Status). |
| **Timeline** | Events                      | Chronological list by date (full timeline in Stage 4).   |
| **Documents**| Notes                       | Title + first lines, newest first, like a notes app.     |

Each list page gets a small switcher so you can change view; the type remembers your choice.

## Decisions, type by type

### Story world

| Type                   | Page layout | List view | What's specific about it                                                                                          |
| ---------------------- | ----------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| **Character**          | Profile     | Gallery   | Traits as chips, quote, fact sheet (age, occupation, status), sections (appearance, personality, history…), relationship graph; character arc added in Stage 3. |
| **Location**           | Place       | Tree      | "Part of" builds the hierarchy automatically; shows sub-places, residents and events that happened here.          |
| **Organization**       | Profile     | Gallery   | Emblem instead of portrait; members list (characters linked "member of"), leader, headquarters, allies/rivals.    |
| **Culture**            | Article     | Gallery   | Values, customs, language, art as article sections; infobox with homeland and related species/religions.         |
| **Religion / Belief**  | Article     | Gallery   | Same as Culture, plus followers derived from links.                                                               |
| **Species**            | Article     | Gallery   | Infobox: lifespan, habitat, abilities; "individuals of this species" from links.                                  |
| **Event**              | Moment      | Timeline  | Date-first; where, who, causes and consequences.                                                                  |
| **Object**             | Profile     | Gallery   | Image-first; ownership shown as a chain over time (who held it, when).                                            |
| **Rule / System**      | Outline     | Tree      | Rules are naturally a nested list ("Magic costs memory → exceptions → …"); numbered bullets; costs/limits as fields. |
| **Note / Research**    | Outline     | Documents | Workflowy-style bullets; fields hidden unless added.                                                              |

### Planning

| Type        | Page layout | List view | What's specific about it                                                                                   |
| ----------- | ----------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| **Project** | Checklist   | Board     | Goal at the top, status, due date, progress bar from its linked tasks; add tasks right on the page.        |
| **Task**    | Checklist   | Checklist | Lightweight: tick, due, priority, project; sub-steps as checkable bullets. Most tasks never need their own page — they're ticked off in the list. |
| **Person**  | Profile     | Table     | Contact card (role, contact), the projects they're on, and a dated notes log of conversations.             |
| **Place**   | Place       | Table     | Address with an "open in maps" link; things that happen here.                                              |
| **Idea**    | Outline     | Board     | Bullets to develop the idea; Board by Stage (Spark → Exploring → Ready → Parked). Promote to a Project when ready. |
| **Note**    | Outline     | Documents | Same as story Notes.                                                                                       |
| **Source**  | Reference   | Table     | Citation, key points, quotes, where it's used.                                                             |

### Research & notes

| Type       | Page layout | List view | What's specific about it                                                                          |
| ---------- | ----------- | --------- | ------------------------------------------------------------------------------------------------- |
| **Note**   | Outline     | Documents | The heart of this space kind.                                                                     |
| **Source** | Reference   | Table     | As above.                                                                                         |
| **Idea**   | Outline     | Board     | As above.                                                                                         |
| **Topic**  | Article     | Tree      | A hub page: summary and open questions, plus everything linked to the topic gathered underneath.  |
| **Person** | Profile     | Gallery   | "Known for", their sources and ideas.                                                             |

## What changes under the hood (small)

- `EntityType` gains `layout` and `listView` (defaults from presets; editable in the type editor).
- A new field kind, **`outline`**: a tree of bullets stored in the entry. It becomes the body of
  Outline layouts and is reusable elsewhere (task sub-steps, source key points, rule lists).
- Fields gain an optional role hint (`fact` / `section` / `hidden`) so layouts know what goes in the
  fact sheet vs. the reading sections. Defaults come from the field kind, so existing data needs no
  migration beyond setting the type's layout.
- Bullets in an outline can be **promoted to an entry**, linking back to where they came from — the
  same "promote" idea the mind map will use in Stage 2.

## The outline editor is shared work

The Workflowy-style editor is needed by Notes, Ideas, Rules, Tasks and Sources, by the Stage 2b
Outliner, and by the Stage 3 story outline. Building it once, early and well, pays off three times.
It also needs inline formatting and @-mentions, which is what step 1.5 (rich text) was going to
build — so those belong together.

## Proposed order (replaces 1.5 in the Stage 1 plan)

| Step | What                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------ |
| 1.5  | **Layout system + list views**: per-type layout & view, Gallery / Table / Checklist / Board / Documents; Profile, Checklist and Place layouts. |
| 1.6  | **Outline editor** (Workflowy-style): indent, collapse, zoom, reorder, promote to entry; Outline layout for Notes, Ideas, Rules. |
| 1.7  | **Rich text + @-mentions** inside outlines and long text; Article and Reference layouts.               |
| 1.8+ | Continue as planned: links panel, images, search & ⌘K, trash & type editor, export/backups, onboarding, polish. |

Moment layout and the Timeline view arrive with timelines in Stage 4; Tree view arrives with 1.5
if time allows, otherwise with the links panel.

## Honest notes

- Images (step "Images" in the plan) matter a lot for Profile, Place and Gallery. Until then those
  layouts show elegant initials/placeholder covers.
- This makes Stage 1 bigger by roughly one step's worth of work. I think it's worth it: it's the
  difference between "a database with forms" and an app that feels made for each job.
