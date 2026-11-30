---
description: Start a new Oracle APEX app with the design-first pipeline
argument-hint: "<app name> <what it does>"
---

Build a new Oracle APEX app: $@

Work in this order and do not skip the stop for approval.

1. `apex_inspect` the current directory. If Oracle's skills are missing, ask the
   user to run `/apex-setup` and stop. If no app exists, pick a lowercase
   hyphenated name from the request and call `apex_scaffold` (Oracle's starter
   app plus the brand layer, in `<name>/app` and `<name>/design`).
2. Write `design/requirement.md` **only if the user has not supplied it**. If they
   have, read it and never edit it.
3. Write `design/application-design.md`: domain, data model, rules with their
   enforcement point and test, design decision (cite the tokens and the one
   memorable move), page map, and a trace with one `PLANNED` row per requirement
   bullet. Set `Status: DRAFT` and stop.
4. After approval: schema and packages first (`apex-plsql`), then the shared
   layer, then pages: `apex_example` one real Oracle block at a time, and
   `apex_patterns` for brand regions.
5. `apex_lint` until zero errors (including the Oracle inventory check), then
   `apex_validate`. If SQLcl is missing, say the compiler run is pending (the CI
   `compile` job can run it); do not claim a pass.
6. Offer `apex_deploy` as a preview. Import only after the user names the target
   and approves it.

Report in five lines or fewer per step. No plan restatement between edits.
