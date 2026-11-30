# APEX Forge for Pi

An Oracle APEX app-building agent that runs in [Pi](https://pi.dev), with any
model you choose: local (Ollama, vLLM) or OpenRouter.

**How the work is split:**

- **Oracle supplies the language knowledge.** APEX 26.1 introduced APEXlang, and
  Oracle publishes official agent skills for it
  ([oracle/skills](https://github.com/oracle/skills), UPL 1.0): component
  inventories for 26.1 and 26.2, three real example apps per release, and the
  compile and deploy scripts. APEX Forge uses them instead of shipping its own
  syntax notes.
- **APEX Forge supplies the checks and the design.** It adds:
  - an offline check against Oracle's component inventory that runs after every
    `.apx` write
  - a `brand.css` design system
  - a stop for design approval before any page is written
  - a deploy that only previews unless you approve the import
  - a CI job that runs the real SQLcl compiler for you

## Quick start (Windows, macOS, Linux)

```bash
git clone https://github.com/jaxontan/pi-oracle
cd pi-oracle
npm install
npm run oracle:sync          # fetches Oracle's APEXLang skills, about 24 MB (needs git)
npm test                     # 59 checks

pi install .                 # or try it once:  pi -e .
pi --use-theme apex-forge    # optional
```

Inside Pi: `/apex-setup` does the same sync, `/apex-new time-off portal for HR`
starts an app, `/apex-status` shows where you are.

Requires Node 22.12+ and git. SQLcl and Java are optional (see "Compiling").

## Tools the model gets

| Tool | What it does | Needs |
| --- | --- | --- |
| `apex_inspect` | App dir, release lock, pages, brand layer, Oracle-skills status, inventory and lint verdict, whether a compiler is present | nothing |
| `apex_example` | Cuts **one real block** out of Oracle's example apps for the app's release, e.g. `component=region type=interactiveReport` | Oracle skills |
| `apex_patterns` | APEX Forge brand regions: hero, kpi-row, card-grid, empty-state, status-pill | nothing |
| `apex_scaffold` | New project from **Oracle's own starter app** (example-0) for 26.1 or 26.2, plus brand.css, a designed home page, and a requirement template | Oracle skills |
| `apex_lint` | House rules plus the Oracle inventory check: syntax shape, component types, groups, properties, enum values, with "did you mean" fixes | Oracle skills for the inventory part |
| `apex_validate` | SQLcl `apex validate`. Prints `NOT VERIFIED` when SQLcl is absent | SQLcl + Java |
| `apex_deploy` | Preview by default. A real import needs `APEX_DEPLOY_ALLOW=1`, a connection, zero lint errors, and confirmation | SQLcl + DB |

`apex_lint` runs automatically after every `.apx` write. Errors go straight back
to the model while the file is still in context.

## The gates, and what each one proves

| Gate | Proves | Does not prove |
| --- | --- | --- |
| `apex_lint` house rules | CRLF/BOM, no inline style, handlers or hex, page identity, brand wiring, contrast | Anything about APEX semantics |
| `apex_lint` Oracle inventory | Every component type, group, property and enum value is documented for this release | That references resolve or that it compiles |
| `apex_validate` / CI `compile` | SQLcl compiled the tree | That the app runs or the data is right |
| `apex_deploy` import | No `ORA-`, no ignored files | A working page, correct authorization, or a good look |

The inventory check is tested against all six of Oracle's example apps (26.1 and
26.2, more than 240 `.apx` files) and reports **zero** findings on them. It also
has tests for the mistakes models actually make:

- `staticId` placed under `appearance`
- a misspelt group
- a missing colon
- an invented component
- an invented enum value

Plugin `settings { }` keys are only partly documented by Oracle, so those are
left to the compiler.

## Compiling without installing SQLcl

`apex validate` needs SQLcl and Java but no database. You have two options:

1. **CI (no installs).** Push to GitHub. The `compile` job in
   `.github/workflows/ci.yml`:
   - downloads SQLcl
   - scaffolds an app for each release
   - adds a page that uses every brand pattern
   - compiles each app

   To compile your own app instead, go to Actions → CI → Run workflow and enter
   its path.
2. **Locally.** Install Java 17+ and SQLcl 26.1.2+, set `SQLCL_BIN`, then:
   `node --experimental-strip-types scripts/compile-check.ts path/to/app`.

Until one of these has run, the package reports "NOT VERIFIED". The scaffold
starts from Oracle's own compile-proven starter app and passes the inventory
check, but that is not a compile.

## Models: local and free

Copy `config/models.example.json` to `~/.pi/agent/models.json` (on Windows:
`%USERPROFILE%\.pi\agent\models.json`). Then:

```bash
pi --list-models | grep -E "ollama|vllm"
pi --model ollama/qwen3-coder:30b
```

- **Ollama:** set `OLLAMA_CONTEXT_LENGTH=65536` before `ollama serve`. With the
  small default context, the skills and tool results get cut off and the agent
  loops.
- **vLLM:** start with `--enable-auto-tool-choice --tool-call-parser qwen3_coder`
  (the right parser depends on the model and vLLM version). `id` must equal
  `--served-model-name`.
- **OpenRouter:** `/login openrouter`, then `/model` and pick a `:free` model.
  Free IDs change often, so none are hard-coded here.

Honest expectations:

- APEXlang only appeared in 2026, so open models have barely seen it. They depend
  entirely on `apex_example` and the inventory check.
- A 30B coder model can build simple report-plus-form pages. Expect it to
  struggle with large pages and multi-page flows.
- Free OpenRouter models are rate-limited, and some providers log prompts. Don't
  send client code or schemas through them.
- Measure before you commit to a model. Run the same requirement through two or
  three models and compare first-pass lint and compile rates.

## Why Pi

Pi was picked over OpenCode, Goose, and Qwen Code for three reasons:

- **Small system prompt.** That leaves room for skills and tool output in a local
  model's context.
- **Post-tool hooks.** These make the automatic lint after each write possible.
- **Easy custom models.** Any OpenAI-compatible endpoint works through
  `models.json`.

The engine (`src/`) has no Pi imports, so another host could wrap it later.

## Local APEX for imports

`docker-compose.yml` starts APEX 26.1 with ORDS for imports and clicking through
pages. It uses a community image (see the comments in the file), and the
password must come from `APEX_DB_PASSWORD`. You don't need it to compile.

## Layout

```text
pi-oracle/
├── extensions/apex.ts        Pi tools, auto-gate, design gate, bash guard, /apex-setup
├── src/
│   ├── actions.ts            tool logic (no Pi imports)
│   ├── inventory.ts          APEXLang parser + Oracle inventory check
│   ├── oracle.ts             finds Oracle's skills, pinned upstream commit
│   ├── lint.ts               house rules + inventory, one report
│   ├── patterns.ts           brand patterns + apex_example extractor
│   ├── scaffold.ts           Oracle example-0 + brand layer
│   └── sqlcl.ts              SQLcl discovery, validate, import
├── skills/                   apex-build, apex-design, apexlang, apex-plsql
├── prompts/                  /apex-new /apex-page /apex-redesign /apex-review /apex-deploy
├── scripts/
│   ├── sync-oracle-skills.mjs    pinned sparse checkout of oracle/skills apex/
│   └── compile-check.ts          real `apex validate` (CI and local)
├── config/models.example.json    Ollama and vLLM
├── .github/workflows/ci.yml      test + compile
└── test/                         lint, inventory, package, Pi loader
```

Oracle's skills land in `vendor/oracle-skills/` (git-ignored). The extension
also finds them in `~/.dbtools/skills/repositories/oracle-skills` if you ran
SQLcl's `skills sync`, or wherever `APEX_ORACLE_SKILLS` points.

## Updating Oracle's skills

The upstream commit is pinned in `src/oracle.ts` (`ORACLE_SKILLS_REF`). To move
to a newer one:

```bash
node scripts/sync-oracle-skills.mjs --ref main
npm test       # the six example apps must still pass the inventory check
```

If the tests pass, put the new commit hash in `ORACLE_SKILLS_REF`.

## Environment

| Variable | Use |
| --- | --- |
| `APEX_ORACLE_SKILLS` | Path to an oracle/skills checkout (or its `apex/` folder) |
| `SQLCL_BIN` | Path to `sql` / `sql.exe` |
| `SQLCL_CONNECTION_STRING` / `SQLCL_CONNECTION_NAME` | Import target |
| `APEX_DEPLOY_ALLOW` | Must be `1` for a real import |
| `APEX_DB_PASSWORD` | Password for the local Docker database |

Never put credentials in the repository or in chat.

## Limits

- Releases are whatever Oracle's skills cover (26.1 and 26.2 today). Any other
  release stops on purpose.
- No runtime check: nothing signs in per role or opens pages yet.
- No export-and-diff drift check after an import.
- The inventory check works per file. It does not resolve `@references` across
  files; the compiler does that.
