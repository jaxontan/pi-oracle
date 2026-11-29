# APEX Forge for Pi

An Oracle APEX app builder for [Pi](https://pi.dev). It spends context on the
design decision instead of re-deriving APEXLang, then refuses to let a broken
tree through.

```bash
pi install ./pi-apex                          # the APEX builder
pi --model openrouter/qwen/qwen3-coder        # your model, in Pi
pi --use-theme apex-forge                     # optional, matches the tool
```

**The stack is Pi as the host, a Qwen model as the brain, this package as the APEX
brain-trust.** Qwen models ship in Pi's catalog (`qwen/qwen3-coder`,
`qwen3-coder-flash`, the Bedrock/Vertex `qwen.qwen3-coder-480b-a35b-v1:0` ids),
so using Qwen does not require switching agents. Provider prefixes depend on how
you authenticate; `/model` inside a session lists what your account can reach.

Requires Pi and Node 22.12+. SQLcl 26.3+ (with a JDK) unlocks the compiler gate;
an Oracle connection unlocks import. Neither is bundled.

## Your own vLLM endpoint

Pi talks to any OpenAI-compatible server, vLLM included. Put this in
`~/.pi/agent/models.json` (or in the directory named by `PI_CODING_AGENT_DIR`):

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "vllm": {
      "baseUrl": "http://127.0.0.1:8000/v1",
      "api": "openai-completions",
      "apiKey": "EMPTY",
      "models": [
        {
          "id": "qwen3-coder",
          "name": "Qwen3 Coder (vLLM)",
          "contextWindow": 131072,
          "maxTokens": 16384
        }
      ]
    }
  }
}
```

```bash
pi --list-models | grep vllm     # vllm  qwen3-coder  131.1K  16.4K
pi --model vllm/qwen3-coder
```

Then start vLLM with tool calling enabled, or Pi's tools never fire:

```bash
vllm serve Qwen/Qwen3-Coder-30B-A3B-Instruct \
  --served-model-name qwen3-coder \
  --enable-auto-tool-choice \
  --tool-call-parser qwen3_coder \
  --max-model-len 131072
```

- `id` in `models.json` must match `--served-model-name` exactly.
- The parser name tracks your vLLM version and model: `hermes` for Qwen2.5/Qwen3
  dense, `qwen3_coder` or `qwen3_xml` for Qwen3-Coder, per the vLLM docs for the
  release you run. A wrong parser gives tool calls that never parse.
- `contextWindow` must not exceed `--max-model-len`.
- `apiKey` is a dummy unless you put an authenticating proxy in front; then use
  `$VLLM_API_KEY`.
- `/model` reloads `models.json` without a restart.

A small local model can still fail the gate loop: it has to emit valid tool
arguments consistently. If it cannot, the lint gate will keep telling you, which
is the honest outcome rather than a silent bad build.

## Why this exists

[AP3X-1](https://github.com/jaxontan/AP3X-1) proves the right thing: an APEX
agent is only as good as its gates, and every guarantee needs a script behind
it. It also ships 19 PowerShell scripts, 1,788 skill files, and a 20GB Docker
sandbox to deliver that.

This package keeps the gates and drops the ceremony. Five tools, four skills,
nine proven patterns, one design system. Every claim about a build comes with
the tool output that proves it, or says plainly that it is unverified. The full
comparison is in [`docs/analysis-ap3x1.md`](docs/analysis-ap3x1.md).

## Tools

| Tool | What it does | Needs |
| --- | --- | --- |
| `apex_inspect` | App dir, version lock, pages and aliases, brand layer, gate score. The cheap first call. | nothing |
| `apex_lint` | 15 static rules: CRLF, BOM, inline style/handler, `javascript:`, hex in `.apx`, page-number drift, missing alias, brand wiring, undefined `brand-*` classes, hard-coded KPIs, contrast. | nothing |
| `apex_validate` | SQLcl `apex validate`, with `ORA-` and `FILE_IGNORED` treated as failure. Says `NOT VERIFIED` when SQLcl is absent. | SQLcl + JDK |
| `apex_patterns` | Lists ten patterns or loads exactly one ~40-line snippet: app-shell, page, region-static, region-report, form-item, button, process-plsql, authorization-scheme, kpi-row, empty-state. | nothing |
| `apex_scaffold` | App shell, designed home page, login page, `brand.css` design system, requirement template. | nothing |
| `apex_deploy` | Preview by default (prints the exact SQL). Real import needs `APEX_DEPLOY_ALLOW=1`, a connection, zero lint errors, and confirmation. | SQLcl + connection |

`apex_lint` also runs automatically after every `.apx` write. Errors are pushed
back into the turn, so a broken page is fixed while the context is still hot.

## Skills and prompts

Skills load on demand; the descriptions route the model.

| Skill | Use when |
| --- | --- |
| `apex-build` | End-to-end: requirement, design approval, build order, gates, context budget |
| `apex-design` | Choosing colours, type, spacing, composition, empty states; reviewing whether a page looks designed |
| `apexlang` | Writing or repairing `.apx`: file map, containers, templates, error triage |
| `apex-plsql` | Packages, transactions, locking, errors, utPLSQL |

| Prompt | Purpose |
| --- | --- |
| `/apex-new` | Start a new app through the design-first pipeline |
| `/apex-page` | Add or change a page, region, report, or form |
| `/apex-redesign` | Make a stock screen look intentional |
| `/apex-review` | Run every gate and report evidence |
| `/apex-deploy` | Preview, then import after approval |

Also: `/apex-status` and `/apex-lint` commands.

## Optional: the same engine in Qwen Code

Not needed if you run a Qwen model inside Pi — that is the default path above.
This exists only for the case where you want the Qwen Code CLI specifically. The
same engine is exposed over MCP, so Qwen Code — and any other MCP host — gets
identical rules and patterns with no second implementation:

```bash
qwen extensions install ./pi-apex
```

`qwen-extension.json` declares the `apex-forge` MCP server, the four skills, five
`/apex-*` commands, and path-gated rules for `**/*.apx`, `**/brand.css`, and
`**/*.pks`. `QWEN.md` carries only invariants (~120 words), because Qwen's own
extension guide calls the context file the most expensive place for instructions
and measured skills at roughly 55 tokens each instead.

What differs: Qwen has no post-tool hook, so the lint gate is on demand there
instead of automatic; and the MCP server previews deploys but never imports,
because a tool call cannot provide the human confirmation an import needs. Full
mapping and the DeepSeek Harness review: [`docs/qwen-and-dsh.md`](docs/qwen-and-dsh.md).

## The design system

Scaffolded apps start designed, not default:

- Token block in `shared-components/static-files/css/brand.css`: ground, surface,
  ink, muted, primary, primary ink, accent, status, radius, one shadow, five type
  steps, 4/8px spacing.
- Universal Theme mapped through the three variables the theme CSS actually
  reads, plus a restated `.t-Button--hot` (Vita hard-codes it).
- Components: `brand-hero`, `brand-kpi-grid`, `brand-card-grid`, `brand-pill`
  (neutral/success/warn/danger), `brand-empty`, `brand-button`.
- Rules the gate enforces: no inline style, no handler, no hex in `.apx`, brand
  colours loaded app-wide, and WCAG 4.5:1 on ink/muted/primary-ink pairs.

The ten levers that stop an APEX app looking stock, the anti-pattern list, and
the review checklist are in `skills/apex-design/SKILL.md`.

## The quality loop

Quality here is not a longer prompt. It is a loop that makes every defect
permanent knowledge:

1. A real failure appears (a page fails to compile, a button looks stock, a
   status colour fails contrast).
2. It becomes a **rule** in `src/lint.ts` if it is mechanically checkable, or a
   **line in a skill** if it is a judgement call.
3. It gets a failing case in `test/`, so the rule cannot silently stop firing.
4. If it is a syntax shape, it becomes one **pattern** the model loads on demand.
5. `CHANGELOG.md` records it; the next project inherits the fix.

That is why there are 15 rules and 10 patterns instead of 1,788 skill files: each
one earned its place with a defect. Add the next one the same way.

## Gates, and what they do not prove

| Gate | Proves | Does not prove |
| --- | --- | --- |
| `apex_lint` | Format, markup hygiene, page identity, brand wiring, token contrast | That it compiles |
| `apex_validate` | The tree compiles in the target APEX version | That the app runs, or that data is right |
| `apex_deploy` preview | The exact SQL and target | Anything about the database |
| `apex_deploy` import | No `ORA-`, no ignored files | A working page, correct authorization, or a good look |

A clean import is not a working app. Runtime checks per role are outside this
package; say which pages were actually opened and which were not.

## Environment

| Variable | Use |
| --- | --- |
| `SQLCL_BIN` | Path to `sql`/`sql.exe`. Otherwise `tools/sqlcl/bin` and `PATH` are searched. |
| `SQLCL_CONNECTION_STRING` | Full SQLcl connection, or `-name <saved>` for a saved connection |
| `SQLCL_CONNECTION_NAME` | Saved SQLcl connection name |
| `APEX_DEPLOY_ALLOW` | Must be `1` for a real import; unset blocks it |

Never put credentials in the repository or in chat.

## Layout

```text
pi-apex/
├── package.json            pi manifest: extension, skills, prompts, themes
├── qwen-extension.json     Qwen manifest: MCP server, skills, commands, rules
├── QWEN.md                 Qwen context file, kept to invariants only
├── extensions/apex.ts      tools, auto-gate, design gate, bash guard, commands
├── src/actions.ts          shared engine, no Pi imports
├── src/lint.ts             15-rule static gate (dependency-free)
├── src/scaffold.ts         app shell, home, login, brand.css
├── src/sqlcl.ts            SQLcl discovery, validate, import
├── src/patterns.ts         pattern manifest and one-at-a-time loader
├── src/mcp.ts              MCP stdio server for Qwen Code and other hosts
├── skills/                 apex-build, apex-design, apexlang, apex-plsql
├── prompts/                five Pi templates
├── commands/               five Qwen commands ({{args}})
├── rules/                  path-gated APEXLang, brand.css, PL/SQL rules
├── themes/                 apex-forge, apex-forge-light
├── docs/                   AP3X-1 analysis; Qwen and DeepSeek Harness notes
└── test/                   gate, package, MCP protocol, and Pi loader tests
```

## Development

```bash
npm install
npm run typecheck
npm test
```

The tests scaffold real apps in a temp directory and assert each rule fires,
speak MCP to the server the way Qwen Code will, and load the extension through
Pi's own loader. A rule that silently stops working fails there, not in a deploy.

## Limits

- APEX 26.1 and 26.2 only. Other versions stop the task on purpose.
- The scaffold shapes are taken from a real 26.x export. They were not compiled
  here because SQLcl and a JDK are not installed in this environment; run
  `apex_validate` before trusting a fresh scaffold.
- No browser or runtime verification, no Docker sandbox, no APEX export/import
  drift check.
- Patterns cover common components, not the whole inventory. When a component is
  missing, read the target export instead of inventing syntax.

## Roadmap

- Runtime gate: log in per role, check page errors, icons, mobile overflow.
- Export-and-diff drift check after import.
- Design score for a rendered page, not just token contrast.
- More patterns, each added when a real defect proves it is needed.
