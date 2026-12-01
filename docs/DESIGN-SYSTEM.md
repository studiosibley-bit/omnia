# Design system — how every screen is put together

_Agreed 2026-11-29 (D42). New screens follow these rules; if something doesn't fit, change the
rule here first, then the code._

## 1. Spacing (4 px grid)

| Where                                | Space                                         |
| ------------------------------------ | --------------------------------------------- |
| Page edge (gutter)                   | 24                                            |
| Between cards / panels               | 16                                            |
| Inside a panel                       | 16                                            |
| Inside the main sheet and the banner | 24                                            |
| Between blocks inside a card         | 24 above a 1 px line, 16 below it             |
| Between a heading and its content    | 12                                            |
| Rows (lists, fields)                 | at least 32 tall, 8 above/below, line between |

Nothing sits loose on the page: everything is inside the banner, the sheet, or a panel.

## 2. Type

| Use                                 | Size / weight     | Colour              |
| ----------------------------------- | ----------------- | ------------------- |
| Page title (entry name, space name) | 28 / 600          | text                |
| Block & panel headings              | 16 / 600          | text                |
| Body, values, list items            | 14 / 400          | text                |
| Field names, secondary text         | 13 / 400–500      | muted               |
| Meta (dates, counts), hints         | 12 / 400          | faint               |
| Eyebrows & group labels (FAMILY)    | 12 / 600 capitals | type colour / muted |

Bold is only for titles and headings. Capitals only for eyebrows and group labels.

## 3. Surfaces

- **Banner** — the top of a page: what it is (eyebrow), its name, a one-line summary, tags. Tinted in
  the type's colour. A picture sits _in_ it: a portrait beside the name (people, characters,
  groups) or faded behind it (places, spaces).
- **Sheet** — one surface holding the page's main content, as **blocks** separated by a line:
  first the type's own tool (Conversations, Members, the outline, the questions…), then
  **Details** (the fields).
- **Panels** — the side column's cards, all the same: heading left, "+ Add" right, rows inside.

## 4. Entry pages — one frame for every type

```
Breadcrumb ……………………………………………… ⋯
┌ Banner ───────────────────────────────────────────┐
└────────────────────────────────────────────────────┘
┌ Sheet ───────────────────────────┐ ┌ Side (20rem) ┐
│ the type's tool                  │ │ Connections  │
│ ──────────────────────────────── │ │ type extras  │
│ Details                          │ │ Mentioned in │
└──────────────────────────────────┘ │ About        │
                                     └──────────────┘
```

Side panels always come in this order: **Connections** (or the type's own name for them —
"People in their life", "Who & what is here", "Used in") → the type's extras (In events, Scenes,
Within, Sub-topics) → **Mentioned in** → **About** (which story it belongs to, maps it's on,
created/edited). A panel with nothing to show is left out, except Connections and About.

On narrow windows the side column moves under the sheet.

## 5. Lists inside panels and sheets

- A row: small avatar or icon · name (link) · what it is, right-aligned and muted · remove (on
  hover).
- Grouped with small capital labels (FAMILY, WORK, CHARACTERS, PLACES…).
- One row per entry, always — even when several share a reason (five rivals are five rows).
  Grouping by reason belongs to the maps, where same-reason entries share one box.
- A long list scrolls inside its panel (after about eight rows) instead of stretching the page.

## 6. Adding things

- In a panel: "+ Add" in the panel's heading.
- In a sheet: a "+" box where the new thing will appear (it wraps long text; Enter adds).
- Fields: "+ Name" chips for empty fields, then "+ Add field".

## 7. Empty states

One short, friendly sentence in muted text that says what goes here and how to add it.

## 8. Nothing covers words

Text is never hidden behind a card, panel, line or button.

- Things that float (labels on lines, badges, toolbars, legends, menus) sit on the top layer.
- Layouts leave room for them: a line is always longer than its label; floating overlays (legend,
  zoom) sit in corners with the content fitted to leave them clear.
- Long text wraps or ends in "…" with the full text on hover — it never runs under something else.
- Overlays on a canvas (legend, zoom) keep a 12 px margin from the edge and each other; the
  canvas's content is fitted inside what they leave free.
- Nothing pokes out of its panel. A list laid out as a grid uses `minmax(0, 1fr)` columns, so a
  long title shortens instead of pushing what's beside it (a time, a button) past the edge.
- Rows of tabs or chips wrap onto a second line instead of scrolling out of sight.
- Short names under avatars get two lines before they're cut.
- A ring of cards (the relationship map) takes the canvas's shape, so it can be shown as large as
  possible without lines getting shorter than their labels.

## 9. Panels line up

Panels sit on a grid, not just one after another.

- Panels side by side in a row end level (`align-items: stretch`) — a short panel grows to meet
  its neighbour rather than leaving a ragged edge.
- Rows below each other share column lines: if one row splits into thirds, the next uses the same
  thirds (a wide panel spans two of them), so edges line up down the page.
- An entry page's sheet runs down to meet its side column; side panels stay packed at the top.
- Board columns (scenes, ideas) end level, whatever they hold.
- A list or table fills its sheet, so details on the right sit at the sheet's edge.
- If a panel isn't shown, its neighbour takes its place — never an empty hole in a row.
- The pinned tab row stays one line: tighter tabs on smaller screens, and extras (the story's
  name) only when there's room.
