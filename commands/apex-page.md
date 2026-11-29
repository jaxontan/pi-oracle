---
description: Add or change an APEX page, region, report, or form
---

Change the APEX app here: {{args}}

1. `apex_inspect` for page numbers, aliases, and the version lock. Reuse the page
   number the requirement names.
2. If this adds a page, rule, role, or changes the look, update
   `design/application-design.md` and confirm first.
3. `apex_patterns` for the exact region kind. Follow its indentation and
   reference spelling.
4. Native components, brand classes only. Every interactive region gets a
   `staticId`; every data region gets an empty state.
5. `apex_lint`, then `apex_validate`. Fix findings immediately.
6. Update the trace row to `DONE file:line` or `NOT DONE: reason`.

Show the diff summary and the gate output, not the whole page.
