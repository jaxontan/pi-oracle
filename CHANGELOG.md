# Changelog

## [0.2.0] - 2026-11-30

Rebuilt around Oracle's official APEXLang skills. Pi only.

### Added
- Oracle skills integration: `npm run oracle:sync` / `/apex-setup` fetch
  github.com/oracle/skills `apex/` at a pinned commit; the extension registers
  them with Pi via `resources_discover`. Also finds SQLcl `skills sync` installs.
- Offline Oracle-inventory gate (`src/inventory.ts`): APEXLang parser plus checks
  for component type, group, property, enum, and boolean values, with
  did-you-mean fixes. Zero findings on all six Oracle example apps.
- `apex_example` tool: one real block from Oracle's example apps for the app's
  release.
- CI (`.github/workflows/ci.yml`): tests, then a real SQLcl `apex validate` of a
  scaffolded app per release with every brand pattern. `scripts/compile-check.ts`
  runs the same check locally or on your own app.
- `config/models.example.json` for Ollama and vLLM.

### Changed
- `apex_scaffold` starts from Oracle's example-0 starter app (theme,
  authentication, lists, global page, login) and layers the brand on top.
  Layout is now `<name>/app` (import tree) and `<name>/design`.
- `apex_patterns` carries only brand regions (hero, kpi-row, card-grid,
  empty-state, status-pill); standard components come from `apex_example`.
- `apexlang` skill now routes to Oracle's router, inventory, and examples.
- SQLcl minimum stated as 26.1.2; compile-error detection is case-insensitive.
- `docker-compose.yml` takes the password from `APEX_DB_PASSWORD` and binds to
  localhost.

### Fixed
- The 0.1 scaffold would not have compiled: it had `name Welcome` without a
  colon, `staticId` under `appearance` (no such property), and no theme or
  authentication scheme. The new inventory gate caught all three.
- Removed the `static-id-missing` rule, which pushed models to add the invalid
  `staticId` property. In APEXLang the component identifier is the static ID.

### Removed
- Qwen Code extension, MCP server, `commands/`, `rules/`, `QWEN.md`.

## [0.1.0] - 2026-11-28

First release.

- Pi extension with five tools: `apex_inspect`, `apex_lint`, `apex_validate`,
  `apex_patterns`, `apex_scaffold`, plus a gated `apex_deploy`.
- Fifteen static gate rules, including CRLF/BOM, inline style and handlers,
  `javascript:` links, hex in `.apx`, page-number drift, missing aliases,
  brand-layer wiring, undefined `brand-*` classes, hex outside the token block,
  hard-coded KPI values, and WCAG contrast on brand token pairs.
- Automatic lint after every `.apx` write, with errors pushed back into context.
- Bash guard against ungated `apex import` and destructive DDL/DML.
- Four skills: `apex-build`, `apex-design`, `apexlang`, `apex-plsql`.
- Ten compiler-truth APEXLang patterns loaded one at a time, including an
  authorization scheme bound to a PL/SQL function.
- Five prompt templates and two themes (`apex-forge`, `apex-forge-light`).
- Scaffold: app shell, designed home page, login page, brand.css design system,
  and a requirement template.
- Design approval gate: `.apx` writes are blocked while
  `design/application-design.md` says `Status: DRAFT`.
- Qwen Code support: `qwen-extension.json`, `QWEN.md`, five `commands/`, three
  path-gated `rules/`, and an MCP stdio server (`src/mcp.ts`) over the shared
  engine in `src/actions.ts`. MCP previews deploys but never imports.
