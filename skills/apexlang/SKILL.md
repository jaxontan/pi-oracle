---
name: apexlang
description: Write and repair Oracle APEXLang (.apx) with the APEX Forge tools. Use when creating or changing a page, region, report, form, item, button, process, or shared component, or when apex_lint or apex validate fails. Routes syntax questions to Oracle's apexlang skills and real example blocks; holds the traps and the error triage.
---

# APEXLang with APEX Forge

Oracle owns the language. Its skills (installed by `/apex-setup`) are the
source of truth for syntax:

- `apexlang-router` picks the release from `.apex/apexlang.json` (`mmdVersion`).
- `apexlang-MAJOR-MINOR-inventory` documents every component, group, property,
  and enum value for that release.
- `apexlang-MAJOR-MINOR-example-applications` holds three complete, real apps.

Do not read those trees wholesale. Use the tools, which read them for you:

| Need | Call |
| --- | --- |
| Where am I, which release, is the gate green | `apex_inspect` |
| The real shape of a component | `apex_example` component=region type=interactiveReport |
| A designed brand region (hero, KPI, cards, empty state) | `apex_patterns` |
| Is every type, group, property, enum documented | `apex_lint` (runs after every `.apx` write) |
| Does it compile | `apex_validate` (SQLcl) or the CI `compile` job |

If `apex_example` has no block for what you need, open the single matching
inventory document (for example `assets/app/page/region/region.md`) and nothing more.

## 1. Release lock

Read `mmdVersion` once. Match major.minor to the inventory. If Oracle's skills
have no inventory for that release, stop and say so. Never borrow another
release's syntax.

## 2. Shape rules the compiler enforces

- One property per line. Groups are `name {` with no colon; object properties
  are `name: {`; arrays are `name: [` with one value per line.
- Components are `type identifier (` and close with `)` on its own line.
- The identifier supplies the static ID (`region orders-report (`). Oracle's
  exports never write `staticId:` for regions; the inventory documents it only
  under `advanced { }`, never under `appearance`. Keep identifiers kebab-case
  and never rename them after other code refers to them.
- Multi-line code is a fenced block one level under the property:

  ````apx
  sqlQuery:
      ```sql
      select ...
      ```
  ````

- UTF-8 without BOM, LF endings. CRLF and BOM produce token errors at
  unrelated lines; `apex_lint` reports them as `line-endings` and `bom`.
- `pages/p00002-x.apx` must declare `page 2 (`.
- Theme templates are `@/standard`, `@/hero`, `@/blank-with-attributes`. App
  components are `@my-list`, `@administration-rights`. Copy, do not invent.

## 3. APEX Forge house rules (on top of Oracle's)

- No inline `style=`, `onclick=`, `javascript:` links, or hex colours in `.apx`.
  Colour lives in `brand.css`; behaviour lives in buttons, processes, and
  Dynamic Actions.
- Every page has an `alias`.
- No hard-coded statistics in markup; bind them to page items.

## 4. Substitution and binding

- Static HTML: `&P2_DAYS.`, `&APP_ID.`, `&SESSION.` with the trailing dot.
- PL/SQL: bind variables `:P2_DAYS`, `:APP_USER`. Never concatenate an item into
  SQL; that is both a compile risk and an injection.

## 5. Report SQL

- Select only displayed columns, always bound the result, alias in snake_case.
- Format dates and numbers in SQL. Order deterministically.

## 6. Error triage

| Symptom | Cause | Fix |
| --- | --- | --- |
| `inv-property` / `inv-group` from `apex_lint` | Property in the wrong group, or invented | Follow the "did you mean" or the group named in the fix line |
| `inv-component` | Invented component type | Use the inventory's `componentType` |
| `apx-syntax` | Missing colon, inline group, unclosed block | Rewrite the shape per section 2 |
| Token error at a line that looks fine | CRLF or BOM earlier in the file | Rewrite bytes as UTF-8/LF |
| `FILE_IGNORED` | Stray file in the import tree | Move planning files to `../design` |
| Unresolved `@reference` | Shared component missing or misspelt | Create it, or copy the exact name |
| `ORA-06550`, `PLS-00201` | Package missing or not granted to the parsing schema | Deploy the database layer first |
| Import succeeds, page is blank | Condition, authorization, or wrong slot | Open the page as a real user |

`apex_lint` PASS means the structure matches Oracle's documentation. It is not
a compile. Only `apex validate` output may be reported as "compiles".

## 7. Adding a page

1. Number and alias from the approved design.
2. `apex_example` component=page, then one call per region kind you need.
3. Brand regions from `apex_patterns`; everything else from `apex_example`.
4. Navigation entry, authorization, empty state.
5. `apex_lint` (automatic), then `apex_validate`.
6. Update the trace row with `file:line`.
