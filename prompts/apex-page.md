---
description: Add or change an APEX page, region, report, or form
argument-hint: "<page or component> <what it should do>"
---

Change the APEX app here: $@

1. `apex_inspect` to get the page numbers, aliases, and version lock. Find the
   existing page file; do not create a new number if the requirement already
   names one.
2. If this adds a page, a rule, a role, or changes the look, update
   `design/application-design.md` first and confirm. Single-component changes
   need no approval stop.
3. `apex_example` for each component kind you need (component + type), and
   `apex_patterns` for brand regions. Follow the block's indentation and
   reference spelling; rename identifiers to this app's.
4. Native components, brand classes, no inline style or hex in `.apx`. The
   region identifier is its static ID: make it kebab-case and stable. Every data
   region gets an empty state.
5. `apex_lint`, then `apex_validate`. Fix findings immediately; the gate already
   pushed them into context.
6. Update the trace row to `DONE file:line` or `NOT DONE: reason`.

Show the diff summary and the gate output. Do not paste the whole page back.
