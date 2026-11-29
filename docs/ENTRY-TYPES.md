# Entry types — one job each

_Revised 2026-11-28 (D24): 17 types consolidated to 11._

## The principle

**Every type answers one question, and its page is a tool built for that answer.** No layout
pickers, no view switchers, no settings — fewer types, each excellent. Underneath, everything is
still one connected graph of entries and links.

A type earns its place only if it does something a plain note can't. Types that were the same form
with different labels were merged or cut.

## Story world

| Type          | The question it answers                             | Its tool                                                                                                                                                  | Status                                            |
| ------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **Character** | Who are they, who do they know, how do they change? | Portrait, fact sheet, reading sections, relationship map; **arc** later                                                                                   | Sheet ✅ · easy relationships next · arc: Stage 3 |
| **Location**  | Where is everything, and what's here?               | Nested places, cover image, "within" and "who & what is here"; **map** later                                                                              | ✅ · map later                                    |
| **Group**     | Who belongs, and who's in charge?                   | Families, factions, guilds, kingdoms; **roster** of members and ranks                                                                                     | Profile ✅ · roster next                          |
| **Lore**      | What makes my world believable?                     | **Guided questions by kind** (Culture, Religion, Species, Magic or technology, Artifact, History or legend); your own questions; numbered rules for magic | ✅                                                |
| **Event**     | What happened, when, and what did it cause?         | Date-ordered list; **timeline** with cause → effect later                                                                                                 | List ✅ · timeline: Stage 4                       |
| **Note**      | Think freely                                        | Workflowy-style outliner                                                                                                                                  | ✅                                                |

Merged into Lore: Culture, Religion/Belief, Species, Rule/System, Object (Artifact).

## Planning

| Type        | The question it answers               | Its tool                                                                | Status                    |
| ----------- | ------------------------------------- | ----------------------------------------------------------------------- | ------------------------- |
| **Task**    | What do I need to do today?           | Tick-box checklist; **Today / Upcoming / Overdue** view next            | Checklist ✅ · Today next |
| **Project** | What's left, and how's it going?      | Its tasks with progress; add tasks inline                               | ✅                        |
| **Note**    | Think freely                          | Workflowy-style outliner                                                | ✅                        |
| **Person**  | What should I remember about someone? | Contact card + **conversation log** ("talked about…", "ask next time…") | Card ✅ · log next        |
| **Idea**    | Is this ready to become a project?    | Outliner + stage board + "Turn into a project"                          | ✅                        |

Cut (removed only if empty): Place, Source.

## Research & notes

| Type       | The question it answers            | Its tool                                        | Status      |
| ---------- | ---------------------------------- | ----------------------------------------------- | ----------- |
| **Note**   | Think freely                       | Workflowy-style outliner                        | ✅          |
| **Source** | Where did I read that?             | Citation + **quotes / highlights** + where used | Form · next |
| **Topic**  | What do I know about this subject? | A **hub** gathering everything linked to it     | Form · next |

Cut (removed only if empty): Idea, Person.

## Build order (vertical slices — each type great before the next)

1. ✅ **Connecting, everywhere:** @-mentions in any text or bullet; "mentioned in" shown automatically;
   one-step relationships on Characters and Groups.
2. **Task — Today:** Today / Upcoming / Overdue, natural due dates ("tomorrow", "fri").
3. **Person — conversation log.**
4. **Group — roster;** **Character** — appears in, richer relationships.
5. **Source — quotes;** **Topic — hub.**
6. Later stages: Character arc (3), Event timeline (4), Location map.

## How it's built

- Each type records its tool (`layout`) and list (`listView`), fixed by its preset.
- Fields have **roles** (`done`, `partOf`, `project`, `loreKind`, `body`…) so tools find the right
  field even after a rename.
- Relationships (nesting, progress, "who's here") are read from **links**, never stored twice.
- Old data is upgraded in place (database v5/v6); nothing a user wrote is ever deleted.

## Open question

**Custom types** (e.g. "Recipe"): proposed that you choose what it _works like_ ("like a Note",
"like a Task", "like a Character") and get that one tool. Decide before the type editor.
