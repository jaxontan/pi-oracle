// APEX Forge for Pi: an Oracle APEX builder that spends context on the design
// decision, not on re-deriving APEXLang. Every tool returns a compact report.
// Tool logic lives in src/actions.ts so it is testable without Pi.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import {
  clamp,
  deployPreview,
  exampleText,
  skillsLine,
  inspectApp,
  lintTree,
  patternsText,
  resolveTarget,
  scaffoldTree,
  validateTree,
  versionLine,
} from "../src/actions.ts";
import { lintApp, readApxVersion, resolveAppDir } from "../src/lint.ts";
import { findOracleSkills, PACKAGE_ROOT } from "../src/oracle.ts";
import { deployApp } from "../src/sqlcl.ts";

function text(value: string) {
  return { content: [{ type: "text" as const, text: value }], details: {} };
}

/** The design file may live in either of the two layouts we support. */
function designPath(appDir: string): string | undefined {
  for (const relative of ["design/application-design.md", "working/page-design/application-design.md"]) {
    const candidate = path.join(appDir, relative);
    if (fs.existsSync(candidate)) return candidate;
    const parentCandidate = path.join(path.dirname(appDir), relative);
    if (fs.existsSync(parentCandidate)) return parentCandidate;
  }
  return undefined;
}

function designStatus(file: string): string {
  const body = fs.readFileSync(file, "utf8");
  return (/^\s*Status:\s*([A-Za-z]+)/m.exec(body)?.[1] ?? "MISSING").toUpperCase();
}

export default function (pi: ExtensionAPI) {
  const lastGate = new Map<string, string>();

  pi.registerTool({
    name: "apex_inspect",
    label: "APEX Inspect",
    description:
      "Summarise an Oracle APEXLang app tree: version lock, pages with aliases, brand layer, and static gate score. Cheap first call before editing anything.",
    parameters: Type.Object({
      path: Type.Optional(Type.String({ description: "Project or app directory. Defaults to cwd." })),
    }),
    async execute(_toolCallId, params) {
      return text(inspectApp(params.path));
    },
  });

  pi.registerTool({
    name: "apex_lint",
    label: "APEX Lint",
    description:
      "Run the deterministic static gate on an APEXLang tree: CRLF/BOM, inline styles and handlers, javascript: links, hex in .apx, page-number and alias drift, brand layer wiring, undefined brand classes, hard-coded KPIs, contrast. No database needed.",
    parameters: Type.Object({
      path: Type.Optional(Type.String({ description: "Project or app directory. Defaults to cwd." })),
      verbose: Type.Optional(
        Type.Boolean({ description: "Show every finding instead of the first twelve." }),
      ),
    }),
    async execute(_toolCallId, params) {
      return text(lintTree(params.path, params.verbose === true));
    },
  });

  pi.registerTool({
    name: "apex_validate",
    label: "APEX Validate",
    description:
      "Compile an APEXLang tree with SQLcl `apex validate` after the static gate. Reports the real parser verdict, or states plainly that the compiler is unavailable and the build is unverified.",
    parameters: Type.Object({
      path: Type.Optional(Type.String({ description: "Project or app directory. Defaults to cwd." })),
    }),
    async execute(_toolCallId, params) {
      return text(validateTree(params.path));
    },
  });

  pi.registerTool({
    name: "apex_example",
    label: "APEX Example",
    description:
      "Cut one real APEXLang block out of Oracle's example applications for this app's APEX release: the authoritative shape for a component. Use before writing any report, form, item, button, process, validation, dynamic action, LOV, list, or authorization. Example: component=region type=interactiveReport.",
    parameters: Type.Object({
      component: Type.String({
        description: "componentType as written in .apx: region, pageItem, button, process, validation, dynamicAction, computation, branch, authorization, lov, list ...",
      }),
      type: Type.Optional(
        Type.String({ description: "Value of the block's `type:` property, e.g. interactiveReport, form, textField, executeCode." }),
      ),
      contains: Type.Optional(Type.String({ description: "Only blocks containing this text." })),
      path: Type.Optional(Type.String({ description: "App directory, to pick the release. Defaults to cwd." })),
    }),
    async execute(_toolCallId, params) {
      return text(exampleText(params));
    },
  });

  pi.registerTool({
    name: "apex_patterns",
    label: "APEX Patterns",
    description:
      "APEX Forge's designed regions that use brand.css: hero, kpi-row, card-grid, empty-state, status-pill. Omit name to list them. For standard components use apex_example instead.",
    parameters: Type.Object({
      name: Type.Optional(
        Type.String({ description: "Pattern name. Omit to list names and one-line summaries." }),
      ),
    }),
    async execute(_toolCallId, params) {
      return text(patternsText(params.name));
    },
  });

  pi.registerTool({
    name: "apex_scaffold",
    label: "APEX Scaffold",
    description:
      "Create a new APEXLang project from Oracle's own starter app (example-0 for the chosen release), then layer the brand.css design system, a designed home page, and a requirement template. Writes <dir>/app (import tree) and <dir>/design. Refuses to overwrite unless force is true.",
    parameters: Type.Object({
      name: Type.String({
        description: "App name, lowercase words with hyphens. Becomes the directory and identifier.",
      }),
      title: Type.Optional(Type.String({ description: "Human title shown in the UI." })),
      directory: Type.Optional(
        Type.String({ description: "Target directory. Defaults to ./<name>." }),
      ),
      version: Type.Optional(
        Type.String({ description: "APEX release, 26.1 or 26.2 (whatever Oracle's installed skills cover). Defaults to 26.2." }),
      ),
      force: Type.Optional(Type.Boolean({ description: "Overwrite existing files." })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const force = params.force === true;
      const target = params.directory
        ? path.resolve(params.directory)
        : path.join(process.cwd(), params.name.toLowerCase().trim().replace(/\s+/g, "-"));
      if (force && ctx.hasUI) {
        const confirmed = await ctx.ui.confirm(
          "Overwrite APEX app?",
          `This rewrites files under ${target}. Continue?`,
        );
        if (!confirmed) return text("Scaffold cancelled. Nothing was written.");
      }
      return text(scaffoldTree({ ...params, force, baseDir: process.cwd() }));
    },
  });

  pi.registerTool({
    name: "apex_deploy",
    label: "APEX Deploy",
    description:
      "Preview (default) or run an APEX import with SQLcl. Preview prints the exact SQL. A real import additionally needs APEX_DEPLOY_ALLOW=1, a connection, zero lint errors, and user confirmation.",
    parameters: Type.Object({
      path: Type.Optional(Type.String({ description: "Project or app directory. Defaults to cwd." })),
      workspace: Type.Optional(Type.String({ description: "Target APEX workspace name." })),
      whatIf: Type.Optional(
        Type.Boolean({ description: "Default true. Set false only to perform the import." }),
      ),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      if (params.whatIf !== false) return text(deployPreview(params.path, params.workspace));

      const { dir, problem } = resolveTarget(params.path);
      if (problem) return text(problem);

      const report = lintApp(dir);
      if (report.errors > 0) {
        return text(
          [
            "APEX DEPLOY  REFUSED",
            `dir      ${dir}`,
            `lint     ${report.errors} error(s). A deploy now would ship a known-broken tree.`,
          ].join("\n"),
        );
      }
      if (process.env.APEX_DEPLOY_ALLOW !== "1") {
        return text(
          "APEX DEPLOY  REFUSED\nAPEX_DEPLOY_ALLOW is not 1. The preview is the only action available. " +
            "Ask the user to approve this target explicitly, then set the flag for this task.",
        );
      }
      if (ctx.hasUI) {
        const confirmed = await ctx.ui.confirm(
          "Import APEX application?",
          `Target workspace: ${params.workspace ?? "(default)"}\nDirectory: ${dir}\n\nThis writes to the database.`,
        );
        if (!confirmed) return text("APEX DEPLOY  CANCELLED by the user. Nothing was imported.");
      }

      const run = deployApp(dir, { workspace: params.workspace });
      if (!run.ran) {
        return text(
          `APEX DEPLOY  BLOCKED\n${run.reason ?? "SQLcl did not run."}\n\nSQL:\n${run.command}`,
        );
      }
      return text(
        [
          `APEX DEPLOY  ${run.ok ? "PASS" : "FAIL"}`,
          `dir      ${dir}`,
          `exit     ${run.status ?? "n/a"}`,
          "",
          clamp(run.output),
          "",
          run.ok
            ? "Import reported no ORA- errors. Sign in to the workspace and check the running pages; a clean import is not a working app."
            : "Import failed. Read the first ORA- line, fix the tree, re-run apex_lint, then retry.",
        ].join("\n"),
      );
    },
  });

  pi.registerCommand("apex-setup", {
    description: "Install or refresh Oracle's APEXLang skills (pinned) and report what is ready",
    handler: async (_args, ctx) => {
      const script = path.join(PACKAGE_ROOT, "scripts", "sync-oracle-skills.mjs");
      ctx.ui.notify("Fetching Oracle's APEXLang skills (about 24 MB, needs git)...", "info");
      const run = spawnSync(process.execPath, [script], { encoding: "utf8" });
      const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
      const ok = run.status === 0 && findOracleSkills().available;
      pi.sendMessage({
        customType: "apex-setup",
        content: [
          `APEX SETUP  ${ok ? "READY" : "FAILED"}`,
          output,
          "",
          `oracle   ${skillsLine()}`,
          ok ? "Run /reload so Pi registers Oracle's skills." : "Fix the error above (git on PATH, network to github.com), then retry.",
        ].join("\n"),
        display: true,
      });
    },
  });

  pi.registerCommand("apex-status", {
    description: "Show the APEX app tree, gate score, and next step",
    handler: async (args, ctx) => {
      const { dir, problem } = resolveTarget(args.trim() || undefined);
      if (problem) {
        ctx.ui.notify(problem, "warning");
        return;
      }
      const report = lintApp(dir);
      ctx.ui.notify(
        `${path.basename(dir)} | ${versionLine(dir)} | ${report.pages.length} page(s) | ` +
          `lint ${report.errors === 0 ? "PASS" : "FAIL"} ${report.score}/100`,
        report.errors === 0 ? "info" : "warning",
      );
    },
  });

  pi.registerCommand("apex-lint", {
    description: "Run the static APEX gate and put the report in context",
    handler: async (args, ctx) => {
      const { dir, problem } = resolveTarget(args.trim() || undefined);
      if (problem) {
        ctx.ui.notify(problem, "warning");
        return;
      }
      const report = lintApp(dir);
      pi.sendMessage({
        customType: "apex-gate",
        content: lintTree(dir, true),
        display: true,
      });
      ctx.ui.notify(
        `APEX lint ${report.errors === 0 ? "PASS" : "FAIL"} ${report.score}/100`,
        report.errors === 0 ? "info" : "warning",
      );
    },
  });

  // Auto-gate: every .apx write gets linted and any error is pushed back into
  // context, so a broken tree is fixed in the same turn instead of at deploy.
  pi.on("tool_execution_end", async (event) => {
    const payload = event as unknown as {
      toolName?: string;
      args?: { path?: string };
      isError?: boolean;
    };
    if (payload.isError) return;
    if (payload.toolName !== "write" && payload.toolName !== "edit") return;
    const written = payload.args?.path;
    if (!written || !written.toLowerCase().endsWith(".apx")) return;

    const dir = resolveAppDir(written);
    if (!dir) return;
    const report = lintApp(dir);
    const summary =
      `APEX GATE ${report.errors === 0 ? "PASS" : "FAIL"} ${report.score}/100 ` +
      `(${report.errors} error, ${report.warnings} warn) after ${path.basename(written)}`;
    const signature = `${report.errors}:${report.warnings}:${report.findings
      .map((finding) => finding.rule)
      .join(",")}`;
    if (lastGate.get(dir) === signature) return;
    lastGate.set(dir, signature);

    if (report.errors === 0) return;
    pi.sendMessage({
      customType: "apex-gate",
      content: [
        summary,
        "",
        lintTree(dir),
        "",
        "Fix these before anything else. Do not report the page as done while the gate fails.",
      ].join("\n"),
      display: true,
    });
  });

  pi.on("tool_call", async (event) => {
    if (isToolCallEventType("bash", event)) {
      const command = event.input.command;

      if (/\bapex\s+import\b/i.test(command) && process.env.APEX_DEPLOY_ALLOW !== "1") {
        return {
          block: true,
          reason:
            "APEX import through bash bypasses the gate. Use apex_deploy for a preview, then apex_deploy with whatIf:false after the user approves the target.",
        };
      }

      if (/\bdrop\s+(table|user|schema)\b|\btruncate\s+table\b|delete\s+from\s+\w+\s*;?\s*$/im.test(command)) {
        return {
          block: true,
          reason:
            "Destructive SQL is blocked. Ask the user for explicit approval, scope it with a WHERE clause, and run it through a saved connection in a transaction.",
        };
      }
      return;
    }

    // Design gate: do not let a page move while the design is still a draft.
    const writeTarget =
      isToolCallEventType<"write", { path: string }>("write", event) ||
      isToolCallEventType<"edit", { path: string }>("edit", event)
        ? (event.input as { path?: string }).path
        : undefined;
    if (!writeTarget || !writeTarget.toLowerCase().endsWith(".apx")) return;

    const appDir = resolveAppDir(writeTarget);
    if (!appDir) return;
    const design = designPath(appDir);
    if (!design) return;
    const status = designStatus(design);
    if (status !== "DRAFT") return;
    return {
      block: true,
      reason:
        `The design is still Status: DRAFT in ${path.relative(appDir, design)}. ` +
        "Summarise it, get the user's approval, set Status: APPROVED, then write pages. " +
        "This is the same gate the deliverable needs.",
    };
  });

  // Oracle's skills are not copied into this package: register them where they are.
  pi.on("resources_discover", async () => {
    const skills = findOracleSkills();
    return skills.available && skills.apexDir ? { skillPaths: [skills.apexDir] } : {};
  });

  pi.on("session_start", async (_event, ctx) => {
    if (!findOracleSkills().available) {
      ctx.ui.notify("APEX Forge: Oracle's APEXLang skills are not installed. Run /apex-setup.", "warning");
    }
    const dir = resolveAppDir(process.cwd());
    if (!dir) return;
    const version = readApxVersion(dir);
    ctx.ui.setStatus("apex-forge", `APEX ${version ?? "unversioned"}`);
  });
}
