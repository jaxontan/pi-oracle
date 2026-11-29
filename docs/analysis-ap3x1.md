# AP3X-1: what it gets right, and what it costs

Analysis of [jaxontan/AP3X-1](https://github.com/jaxontan/AP3X-1) at `main`
(71 commits, cloned 2026-11-28), and why APEX Forge borrows some of it and
rebuilds the rest.

## What it is

An Oracle APEX agent harness: a repo you clone, plus a local Docker APEX 26.2
sandbox, plus PowerShell scripts and vendored skills, driven by whichever coding
agent you already pay for. It is not a product and not a package. It is a
workspace with very strong opinions.

Observed shape:

| Measure | Value |
| --- | --- |
| Tracked files | 2,652 |
| `.apx` files (delivery tree + vendored examples) | 506 |
| Markdown skill files | 1,788 |
| Lines under `skills/` | ~102,000 |
| Lines in the example app tree under `working/app` | ~16,400 |
| PowerShell scripts in `scripts/` | 19 |
| Duplicated agent adapter files (`.claude/`, `.agents/`) | 27 |
| Architecture decision records | 6 |

## What it gets right

1. **A guarantee table with an enforcing script behind every row.**
   `docs/harness-standard.md` lists G1-G12 and names the script and the
   self-test that proves each one. Prose rules are labelled "guidance". This is
   the single best idea in the repo and APEX Forge keeps it.
2. **The user owns the requirement.** `requirement.md` is read-only for the
   agent; the agent writes `application-design.md` and stops for approval. Code
   before an approved design is a gate failure (G2).
3. **Trace discipline.** One row per requirement bullet, `DONE file:line` or
   `NOT DONE: reason`. Delivery is incomplete while a row is `PLANNED` (G3).
   This is the cheapest defence against silently dropped work.
4. **Format defects are hard failures, not warnings.** CRLF and BOM both fail
   `validate-apex-app.ps1` before SQLcl even runs, because the parser reports
   them as unrelated token errors. `FILE_IGNORED` and `ORA-` also fail.
5. **Brand hex has exactly one home.** `brand.css` holds the literals, pages use
   `brand-*` classes, and the gate rejects inline styles, handlers, `javascript:`
   links, and hex in `.apx`.
6. **Contrast is computed, not assumed.** The brand kit derives text-safe shades
   and fails the build on a missed pair.
7. **Deploy is a preview first.** `-WhatIf` then `ConfirmImpact=High`, with a
   named target per approval. Clean import is not treated as a working app; a
   separate runtime gate logs in per role.
8. **Error triage knowledge is written down.** The skills encode real failure
   modes (page-number drift, unresolved references, missing grants) instead of
   leaving the model to guess.

## What it costs

1. **PowerShell is the spine.** Validation, deploy, delivery, export, reset, and
   the doctor are `.ps1`. On macOS and Linux that means installing `pwsh` before
   the harness works at all. A Pi package should be Node-native.
2. **Context is expensive.** 1,788 markdown skill files and ~102k lines is not
   an on-demand surface; it is a library. A model that "reads the skill" can
   burn a large fraction of a window before writing one region.
3. **Vendored examples in the working tree.** 506 `.apx` files, including
   example applications, sit next to the deliverable. Grep results and tree
   listings become noise unless the agent already knows the layout.
4. **Adapter duplication.** The same workflow exists in `.claude/skills`,
   `.agents/skills`, `AGENTS.md`, `CLAUDE.md`, and `CONVENTIONS.md`, kept in sync
   by a generator plus a drift test. Six hosts is a maintenance tax.
5. **A 20GB sandbox is a prerequisite for the good path.** Docker, APEX, ORDS,
   and a first-run install of 10-20 minutes stand between a new user and a
   validated build.
6. **The design pipeline depends on Playwright.** ~300MB of browser for
   screenshots and axe. Worth it for a design review, heavy as a default.
7. **No distribution story.** Clone the repo, or copy a folder. No versioned
   install, no changelog per consumer, no way to update one skill without
   pulling everything.

## What APEX Forge keeps

- Requirement ownership and the approval stop.
- The trace: one row per bullet, `DONE file:line` or a reason.
- Gate order: static -> compiler -> preview -> import -> runtime.
- CRLF, BOM, `FILE_IGNORED`, and `ORA-` as failures, never warnings.
- One home for brand hex; contrast checked mechanically.
- Preview-before-deploy, and honesty that a clean import is not a working app.
- The lever list that makes an APEX app stop looking stock.

## What APEX Forge changes

| AP3X-1 | APEX Forge |
| --- | --- |
| 19 PowerShell scripts | 5 Pi tools in one TypeScript extension, Node-only |
| Load a 4,000-line skill to find one shape | `apex_patterns` returns one ~40-line proven snippet |
| 1,788 skill files | 4 skills, each a decision guide, plus one pattern file |
| Gates run by hand | Gate runs automatically after every `.apx` write and pushes errors back |
| Deploy gated by `-WhatIf` and PowerShell confirmation | Preview by default; real import needs `APEX_DEPLOY_ALLOW=1`, a connection, zero errors, and a UI confirm |
| Assumes the agent can run `pwsh` | Assumes Pi: tools, skills, prompts, theme |
| Sandbox required for the full path | Validate needs SQLcl only; import needs a connection; nothing else is required to design or lint |

## Deliberate non-goals

- Bundling SQLcl, a JDK, or Docker. The tools discover what exists and say what
  is missing instead of installing a 300MB toolchain behind the user's back.
- Runtime browser verification. It is valuable and it is not in this package;
  `apex_deploy` says so after a successful import.
- Re-implementing a 102k-line APEXLang inventory. Patterns are grounded in a
  real 26.x export and grow as real defects appear.
- A sub-agent architecture. Pi has none by design; the gates do the enforcement.
