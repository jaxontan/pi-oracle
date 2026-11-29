---
description: Start a new Oracle APEX app through the design-first pipeline
---

Build a new Oracle APEX app: {{args}}

1. Call `apex_inspect` here. With no app, choose a lowercase hyphenated name and
   call `apex_scaffold`.
2. Read `design/requirement.md` if it exists; never edit it. Otherwise write it
   from the request.
3. Write `design/application-design.md`: domain, data model, rules with their
   enforcement point and test, design decision, page map, and one `PLANNED` trace
   row per requirement bullet. Set `Status: DRAFT` and stop for approval.
4. After approval: schema and packages, then the shared layer, then pages using
   `apex_patterns` one snippet at a time.
5. Keep `apex_lint` at zero errors, then run `apex_validate`. If it reports
   `NOT VERIFIED`, say so instead of claiming a build.
6. Offer `apex_deploy` as a preview only.

Report in five lines per step. Do not restate the plan between edits.
