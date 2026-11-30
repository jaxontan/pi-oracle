---
name: apex-build
description: Build or change an Oracle APEX application end to end with the APEX Forge tools. Use when the request is to create an app, add or change a page, wire a report or form, validate APEXLang, or deploy to an APEX workspace. Covers the design-first pipeline, the gates, and the context budget.
---

# Build an APEX app

Quality comes from three things here: a decided design, compiler-truth syntax,
and a gate that refuses to let either slip. Context is spent on decisions, not
on rediscovering APEXLang.

## 1. Establish the target (one call)

Call `apex_inspect`. It tells you the app directory, the version lock, the pages,
whether Oracle's skills are installed, and the current gate score. If there is
no app, call `apex_scaffold` (it starts from Oracle's own starter app). If
Oracle's skills are missing, ask the user to run `/apex-setup`.

- Version lock is authoritative. Only releases Oracle's installed skills cover
  (26.1 and 26.2 today). Anything else: stop and say so; do not mix inventories.
- Never create or relocate an app tree silently. If `apex_inspect` cannot find
  one, ask for the path or scaffold a new one with the user's name.

## 2. Requirement, then design, then approval

The user owns `design/requirement.md` (or `working/page-design/requirement.md` in
an AP3X-style tree). Read it. Never edit it.

Write `design/application-design.md` with:

1. **Domain** - actors, goals, vocabulary, lifecycle.
2. **Data model** - tables, keys, status columns, constraints.
3. **Rules** - one row per accepted rule: rule, enforcement point in PL/SQL,
   test name. A rule with no enforcement point is not designed.
4. **Design decision** - the token choices, the density, the one memorable move.
   Cite `skills/apex-design/SKILL.md` decisions, not vibes.
5. **Page map** - page number, alias, purpose, regions in visual order, primary
   action, roles allowed, empty state.
6. **Trace** - one row per requirement bullet, `PLANNED` now, `DONE file:line` or
   `NOT DONE: reason` later.

Set `Status: DRAFT`, summarise in five lines, and stop for approval. Small
single-component changes to an existing app do not need a design stop; anything
that adds a page, a rule, a role, or changes the look does.

## 3. Build in the right order

1. **Database** - `db/schema.sql` (or `database/`), then packages. Follow
   `skills/apex-plsql/SKILL.md`. Rules go in the package; pages call the package.
2. **Shared layer** - `shared-components/static-files.apx` registers
   `css/brand.css`; `application.apx` loads it. One stylesheet, one place.
3. **Pages** - one `apex_example` call per component kind (a real block from
   Oracle's example apps for this release), `apex_patterns` for brand regions.
   Never paste several blocks together and hope.
4. **Shared components** - LOVs, lists, authorizations, breadcrumbs, only when a
   page actually references them.

Write `.apx` files with LF endings and no BOM. The tools write that way; editors
and `Out-File` often do not.

## 4. Gates, in this order

| # | Gate | Tool | Passing looks like |
| --- | --- | --- | --- |
| 1 | Static + Oracle inventory | `apex_lint` | `PASS`, zero errors, `oracle inventory ... PASS`. |
| 2 | Compiler | `apex_validate` | `PASS` from SQLcl `apex validate`, no `ORA-`, no `FILE_IGNORED`. |
| 3 | Deploy preview | `apex_deploy` (default) | Prints the exact import SQL, executes nothing. |
| 4 | Import | `apex_deploy` with `whatIf:false` | Only after the user approves the named target. |
| 5 | Runtime | manual or the team's verifier | Sign in per role, open the pages, check errors, icons, mobile. |

`apex_lint` runs automatically after every `.apx` write and pushes failures back
into the turn. Fix them immediately; do not batch them to the end.

**Never claim a build passes without the tool output that says so.** If SQLcl is
missing, `apex_validate` returns `NOT VERIFIED`; repeat that limitation to the
user instead of softening it.

## 5. Spend context like it costs money

- `apex_inspect` once, then work from the report. Do not read a whole app tree.
- `apex_example` and `apex_patterns` give you one block. Loading a syntax dump to
  find one shape costs ten times more for the same result.
- Read narrowly: `grep` for the region token, then read a 60-line window.
- Never re-read a file you just wrote. Your edit already contains the content.
- Do not restate the plan in prose between edits. One line when the direction
  changes, then act.
- Batch independent file writes and checks into one turn.

## 6. Definition of done

- [ ] Every trace row is `DONE file:line` or `NOT DONE: reason`.
- [ ] `apex_lint` PASS, warnings understood.
- [ ] `apex_validate` PASS, or the limitation is stated plainly.
- [ ] Every business rule has an enforcement point and a test.
- [ ] Every page has a designed empty state and a labelled primary action.
- [ ] Colours and classes come from `brand.css`; no inline style or hex in `.apx`.
- [ ] The final message leads with the outcome, then the evidence: command,
      file, and gate output. No credentials in chat.
