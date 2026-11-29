# Entry types — one job each

_Agreed 2026-11-28. Supersedes the earlier "layouts and views" proposal._

## The principle

**Every type has one job, and its page is a tool built for that job.** A Note _is_ an outliner. A
Task _is_ a tick-box. A Location _is_ a place you can map. There are no layout pickers, no view
switchers, no settings to find — fewer options, each one excellent.

Underneath, everything is still one connected graph of entries and links, so a Character can live
at a Location, appear in an Event, and own an Object — whatever each one's page looks like.

## Story world

| Type              | Its one job                                     | Its tool                                                                                    | List      | Status                         |
| ----------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- | --------- | ------------------------------ |
| Character         | Know who they are and how they change           | Character sheet + relationship web; **arc tracker** (start, turning points, end)            | Gallery   | Sheet ✅ · arc: Stage 3        |
| Location          | Know where everything is                        | Nested places (region › town › building); **map with pins**                                 | Tree      | Nesting ✅ · map: after Images |
| Organization      | Know who's in charge of whom                    | **Roster / org chart** of members and ranks                                                 | Gallery   | After links panel              |
| Culture           | Build a believable culture without a blank page | **Guided prompts** — food, greetings, taboos, holidays, coming of age… answer what you like | Gallery   | 1.7                            |
| Religion / Belief | Same, for faiths                                | Guided prompts — beliefs, rituals, holy days, followers                                     | Gallery   | 1.7                            |
| Species           | Compare species at a glance                     | **Stat block**, shown side by side with other species                                       | Table     | 1.7                            |
| Event             | Know when things happen and why                 | On the **world timeline**, with cause → effect                                              | Timeline  | List ✅ · timeline: Stage 4    |
| Object            | Know where it's been                            | **Ownership history** — who held it, when, how it passed on                                 | Gallery   | After links panel              |
| Rule / System     | Keep magic or technology consistent             | Numbered **rules with costs, limits and exceptions** (outline-based)                        | Tree      | 1.6                            |
| Note              | Think freely                                    | **Workflowy-style outliner**                                                                | Documents | 1.6                            |

## Planning

| Type    | Its one job                    | Its tool                                                                | List      | Status         |
| ------- | ------------------------------ | ----------------------------------------------------------------------- | --------- | -------------- |
| Project | See what's left to do          | Its tasks with a **progress bar**; add tasks inline                     | Board     | ✅             |
| Task    | Get it done                    | A **tick-box line**; lives in lists, rarely needs its own page          | Checklist | ✅             |
| Note    | Think freely                   | **Workflowy-style outliner** — same as story Notes                      | Documents | 1.6            |
| Idea    | Grow ideas until they're ready | Outliner + **"Turn into a project"** when it's ready                    | Board     | 1.6            |
| Person  | Remember people                | Contact card + **conversation log** ("talked about…", "ask next time…") | Table     | 1.7            |
| Place   | Find it                        | Address with **"open in maps"**                                         | Table     | ✅ (link: 1.7) |
| Source  | Keep track of references       | Citation + **quotes / highlights** + where it's used                    | Table     | 1.7            |

## Research & notes

| Type   | Its one job                    | Its tool                                       | List      | Status |
| ------ | ------------------------------ | ---------------------------------------------- | --------- | ------ |
| Note   | Think freely                   | Workflowy-style outliner                       | Documents | 1.6    |
| Source | Keep track of references       | Citation + quotes / highlights                 | Table     | 1.7    |
| Idea   | Grow ideas                     | Outliner + "Turn into a project"               | Board     | 1.6    |
| Topic  | Gather everything on a subject | A **hub** collecting everything linked to it   | Tree      | 1.7    |
| Person | Remember who said what         | Card + the sources and ideas connected to them | Gallery   | 1.7    |

Until a type's tool is built, its entries use a simple standard page, so nothing is ever blocked.

## How it's built

- Each type records which tool it uses (`layout`) and how its list looks (`listView`). These are
  fixed by the preset — not something users change.
- Fields have **roles** (`done`, `partOf`, `project`, `status`…) so tools find the right field even
  after a user renames it.
- Tools that show relationships (nesting, progress, roster, ownership) read them from **links**, so
  nothing is stored twice.

## Open question

**Custom types** (e.g. "Recipe", "Spell"): proposed that when you create one, you choose what it
_works like_ — "like a Note", "like a Task", "like a Character" — and get that one tool. Decide
before the type editor (step 1.11).
