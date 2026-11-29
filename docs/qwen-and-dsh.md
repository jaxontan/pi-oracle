# Running APEX Forge in Qwen Code (and what DeepSeek Harness taught us)

The default stack is Pi as the host, a Qwen model as the model, and pi-apex as
the APEX layer. Using a Qwen model does **not** require Qwen Code: Pi's catalog
carries `qwen/qwen3-coder`, `qwen3-coder-flash`, and the Bedrock/Vertex
`qwen.qwen3-coder-*` ids.

Qwen Code is therefore an optional second host, added because it was asked for.
It was reviewed alongside DeepSeek Harness to see which of their mechanisms are
worth taking; this page records both, and says plainly what the Qwen bridge loses
compared with Pi.

## Qwen Code: one package, two manifests

Qwen Code is a Gemini-CLI-derived agent. Its extension system is the right seam:
a `qwen-extension.json` can declare **MCP servers, skills, Markdown commands,
conditional rules, subagents, and a context file**. Verified in the cloned repo:

- `docs/users/extension/introduction.md` — manifest fields
  (`mcpServers`, `contextFileName`, `commands`, `skills`, `agents`, `rules`) and
  the install/update/link lifecycle.
- `docs/users/extension/getting-started-extensions.md` — MCP server pattern,
  command format, skill format, the context-file cost warning.
- `docs/users/configuration/settings.md` — `.qwen/settings.json`, project scope.

The important consequence: **skills are the same Agent Skills format** (a
directory with `SKILL.md` and `name`/`description` frontmatter), so the four
skills need no rewrite. MCP servers are stdio processes, so the tools need no
rewrite either.

### What was added to this package

| File | Purpose |
| --- | --- |
| `qwen-extension.json` | Qwen manifest: MCP server `apex-forge`, skills, commands, `QWEN.md` (`rules/` is auto-discovered; Qwen's manifest type has no `rules` field) |
| `QWEN.md` | Six hard rules and a pointer to the build skill. Deliberately short |
| `src/mcp.ts` | Dependency-free MCP stdio server (JSON-RPC, newline-delimited) |
| `src/actions.ts` | The engine both hosts call, so the gate cannot drift |
| `commands/*.md` | Five slash commands with Qwen's `{{args}}` substitution |
| `rules/*.md` | Path-gated rules for `**/*.apx`, `**/brand.css`, `**/*.pks` |

### Same engine, two hosts

```text
                 src/actions.ts  (lint, patterns, scaffold, validate, preview)
                        ▲                         ▲
        extensions/apex.ts                      src/mcp.ts
        Pi tools + auto-gate                MCP tools over stdio
                │                                 │
             Pi agent                      Qwen Code / any MCP host
```

There is exactly one implementation of the 15 rules and the 10 patterns. A
change to the gate lands in both hosts at once, and `test/mcp.test.ts` speaks the
MCP protocol to prove the server works: `initialize`, `tools/list`, six
`tools/call` paths, and a protocol error for an unknown tool.

### Install

```bash
qwen extensions install ./pi-apex       # or: qwen extensions link ./pi-apex
```

Then in Qwen Code:

```text
/skills                      # pi-apex-forge:apex-build, :apex-design, :apexlang, :apex-plsql
/apex-new time-off portal
```

### Where the hosts differ (honestly)

| Capability | Pi | Qwen Code |
| --- | --- | --- |
| The six tools | Native tools | MCP tools `apex-forge` |
| Skills | `skills/` | `skills/`, prefixed `pi-apex-forge:` |
| Slash commands | `prompts/*.md` (`${1:-…}`) | `commands/*.md` (`{{args}}`) |
| Context rules | Skill descriptions only | Skill descriptions **plus** path-gated `rules/` |
| Auto-gate after every `.apx` write | Yes (`tool_execution_end`) | **No** — Qwen has no post-tool hook, so the gate is on demand and the rules carry the reminder |
| Design approval gate | Yes (blocks `.apx` writes while `Status: DRAFT`) | Not enforced; the command tells the model to stop |
| Real import | `apex_deploy whatIf:false` with env + confirm | **Not exposed**; MCP previews only |
| Themes | `themes/*.json` | N/A |

The auto-gate gap is the one real loss. If that matters more than the host, use
Pi; if the Qwen model matters more, the gate still runs, just not automatically.

### Context cost, in Qwen's own words

Qwen's own extension guide calls the context file "the most expensive place to
put instructions" and recommends skills instead, measured at roughly 55 tokens
per skill in listing. `QWEN.md` here is ~120 words and carries only invariants;
the workflow lives in skills. That is why the merge is a manifest rather than a
second copy of the documentation.

## DeepSeek Harness: what is worth borrowing

`dsh` is a plugin-first harness (Cordis runtime, everything is a plugin) with a
Web UI. Its generated `docs/tool-catalog.md` is a good map of what a mature
harness ships: subagents and control, plan mode, goals, background jobs,
schedules, LSP, document tools, terminals, session search, PTC (`run_code`).

Most of that is out of scope for an APEX builder, and Pi deliberately has no
subagents. **One idea was adopted:** `dsh-plan-mode` gates the transition out of
planning on an approval review. APEX Forge now does the same for design: while
`design/application-design.md` says `Status: DRAFT`, a write to any `.apx` is
blocked with a reason. Approval is a state change in a file, not a vibe.

Deliberately not adopted:

| DSH feature | Why not |
| --- | --- |
| Subagents, goals, schedules | Pi has no subagent model; the gate is the enforcement, not delegation |
| Background jobs / terminals | APEX work is edits plus one compiler call |
| LSP tool | `.apx` is not an LSP language; SQLcl is the compiler |
| Web UI, deliverables, IM | Different product surface |
| `run_code` (PTC) | Pi already offers Codemode; not needed for this toolset |

## Limits

- The Qwen manifest follows the documented schema in the cloned repo. It has not
  been installed into a running Qwen Code here (the CLI is not installed), so
  `/skills` and command registration are unverified in a live session. The MCP
  server itself is protocol-tested.
- Qwen Code may require a Node that supports `--experimental-strip-types`
  (22.12+). The manifest passes the flag explicitly.
- DeepSeek Harness was reviewed, not integrated: its plugin runtime is a
  different architecture and would duplicate the gate rather than strengthen it.
