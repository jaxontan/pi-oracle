---
name: apexlang
description: Write and repair Oracle APEXLang (.apx) for APEX 26.1 and 26.2. Use when creating a page, region, report, form, item, button, process, or shared component, when an apex validate run fails, or when a tree must be restructured. Holds the file map, format rules, and error triage; load snippets with the apex_patterns tool.
---

# APEXLang

APEXLang is a declarative tree that SQLcl compiles and imports. It is not free
prose: container names, reference spelling, and indentation are load-bearing.

## 1. Version lock, first

Read `.apex/apexlang.json` (`mmdVersion`). `26.1.x` and `26.2.x` are supported;
anything else stops the task. Never mix a 26.1 component list with a 26.2 tree.

## 2. File map

```text
app/
├── .apex/apexlang.json          version lock
├── application.apx              name, navigation, css, error handling
├── page-groups.apx              navigation groups
├── pages/p00001-home.apx        one file per page, number in the name
├── pages/p09999-login.apx       login page
├── shared-components/           static-files.apx, lists, lovs, authorizations, themes
└── supporting-objects/          export/install manifests
```

Rules that survive contact with the compiler:

- File `p00002-x.apx` must declare `page 2 (`. Mismatch is a hard error.
- Publish only runtime artifacts. No templates, no scaffolds, no notes.
- One concern per file. A 1500-line page is a design failure, not a syntax one.

## 3. Format contract

- UTF-8 **without BOM**. A BOM becomes source text and produces a bogus error.
- **LF** endings only. CRLF yields token errors at unrelated positions.
- Indent 4 spaces per level. Code fences (` ```plsql `) sit one level under the
  property and their body one level further.
- `#DEFAULT#` is a template option token, not a colour. Brand hex never appears
  in `.apx`.

`apex_lint` checks all of this on every write. If it reports `line-endings` or
`bom`, fix the file bytes, not the parser.

## 4. Containers and nesting

```text
app <ID> (
  page <n> (
    region <token> (
      pageItem P<n>_<NAME> ( ... )
      column <NAME> ( ... )
      button <token> ( ... )
      process <token> ( ... )
    )
  )
)
```

- `region`, `pageItem`, `button`, `process` tokens are lowercase kebab-case and
  are what `@token` references resolve to.
- `layout { region: @token }` binds an item or button to its region.
- `layout { slot: ... }`: `body` for page regions, `regionBody` for items inside
  a region, `next` for the button row, `breadcrumbBar` for actions next to the
  breadcrumb.
- `sequence` orders siblings. Gaps of 10 leave room to insert.

## 5. Templates and options

- Reference templates as `@/standard`, `@/login`, `@/buttons-container`,
  `@/breadcrumb`, `@/text-with-icon`. Copy the exact spelling from the target
  export; do not invent a template name.
- Every template option must belong to that template. `t-Region--noPadding`,
  `t-Report--stretch`, `t-Report--rowHighlight`, `t-Button--iconLeft` are
  observed in working 26.x exports. If you cannot point to an export or the
  version inventory for an option, do not write it.
- `staticId` belongs under `appearance`. Kebab-case, semantic, permanent.

## 6. Substitution and binding

- Static HTML: `&P2_DAYS.`, `&APP_ID.`, `&SESSION.` with the trailing dot.
- PL/SQL: bind variables `:P2_DAYS`, `:APP_USER`. Never concatenate an item into
  SQL. Concatenation is both a compile risk and an injection.
- `f?p=&APP_ID.:<page>:&SESSION.` for links inside markup; prefer a real button
  and a branch for anything that changes state.

## 7. Report SQL

- Select only displayed columns.
- Always bound the result: a `where` clause, a pagination type, or both.
- Alias with `snake_case`; declare headings in the column block.
- Format dates and numbers in SQL (`to_char`, `FM999G990D00`) rather than in the
  page. The database is the single source of formatting truth.
- Order deterministically. A report without `order by` shows a different screen
  on every visit.

## 8. Error triage

| Symptom | Cause | Fix |
| --- | --- | --- |
| Token error at a line that looks fine | CRLF or BOM earlier in the file | Rewrite bytes as UTF-8/LF, re-run `apex_lint` |
| `FILE_IGNORED` | File outside the published tree, or a stray file in `app/` | Move it out; only runtime artifacts belong in the tree |
| Unresolved `@token` | Shared component not defined, or typo | Create the component or fix the reference |
| `ORA-00904`, `ORA-00933` | Report SQL or a package reference is wrong | Test the query in SQLcl before importing |
| `ORA-06550`, `PLS-00201` | Package does not exist or is not granted in the parsing schema | Deploy the database layer first |
| Page number mismatch | File name and declaration disagree | Rename or renumber; then fix every link |
| Import succeeds, page is blank | Region condition, authorization, or wrong slot | Check the runtime as a real user, not only the compiler |

`apex_validate` is the authority. A clean `apex_lint` plus no compiler run is
still unverified.

## 9. Adding a page: the whole checklist

1. Pick the number and alias the requirement names. Do not renumber for convenience.
2. `apex_patterns` for `page`, then the region kind you need.
3. Add the region to the page file, `staticId` on anything interactive.
4. Wire navigation (page attribute or list entry) and authorization.
5. Write the empty state.
6. `apex_lint`, then `apex_validate`.
7. Update the trace row with `file:line`.
