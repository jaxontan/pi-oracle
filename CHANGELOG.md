# Changelog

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
