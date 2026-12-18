# Keel design plan

Subject: a household's monthly money check-in. Audience: one person now, a couple later.
Primary job: answer "how much can I actually spend?" and "are we moving forward?" in one glance,
with a ritual of updating it once or twice a month.

## Palette (cool "bank ink on statement paper", not cream/terracotta, not black/acid)
- Fog      #E6EAEE  page ground, cool grey-blue like statement paper under fluorescent light
- Sheet    #FAFBFC  tables/sheets the numbers sit on
- Ink      #17223B  body text and figures (blue-black ballpoint, not tinted #111)
- Rail     #18264A  the position rail, the "cover" of the passbook
- Cobalt   #2747C8  interaction: links, focus, inputs being edited
- Marigold #F2B630  used once: the check-in action and the safe-to-spend rule
- Gain #13744E / Short #B0302C  only on numbers that moved

## Type
One family, Archivo (variable width 62–125). Width is the expressive axis:
- Expanded (125%, 760 weight) for the safe-to-spend figure and view titles: wide, stamped, ledger-like.
- Normal width for body and labels, sentence case.
- Semi-condensed (88%) tabular figures for every money column so digits align.
Scale (Bringhurst): 12 / 14 / 16 / 18 / 24 / 36 / 60.

## Layout
Desktop: a fixed left rail holds the household's position (safe-to-spend shown as its own
subtraction, net worth, scope, check-in). The right side is the working area: sheets of
ruled rows, numbers right-aligned in one column.

    +-----------+-------------------------------------------+
    | Keel      |  December 2026                            |
    | [All|Me|..|  month vs plan: three bars                |
    | SAFE $1,284  -------------------------------------    |
    |  cash 4,180  still to pay        | still to move      |
    |  bills -900  rows w/ checkboxes  | rows               |
    |  save  -700  -------------------------------------    |
    | Net worth    net worth line, stats                    |
    | [Check-in]                                            |
    | nav       |                                           |
    +-----------+-------------------------------------------+

Mobile: rail becomes a top block (figure + collapsible working), nav becomes a bottom bar.
Alignment: everything left-aligned; numbers right-aligned in a shared column.

## Principles
1. The safe-to-spend number shows its arithmetic, like a receipt subtotal. That is the one bold thing.
2. Structure means something: indentation = envelope lives inside an account; numbers only on the check-in steps (a real sequence).
3. Rows, not cards. Radius varies by role: sheets 6px, inputs 3px, pills/switches round.
4. Copy says what happens ("Save snapshot", "Mark paid"), never blames.

## Review against defaults
- First instinct was a dark dashboard with neon accent and KPI cards: that is cliché #2 and #4. Replaced with
  light fog + ink rail, figures in rows.
- Considered a newspaper/ledger-paper look with hairlines everywhere: cliché #3. Rules are used only between
  rows of a table, not as decoration; sheets keep a small radius.
- Considered a monospace for numbers: listed tell. Used Archivo's tabular figures at a condensed width instead.
- No ALL-CAPS eyebrows; contextual labels are sentence case and only where a figure needs naming.
