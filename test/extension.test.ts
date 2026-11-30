// Loads the extension with Pi's real extension loader (jiti), then calls the
// registered tools. This proves the package is loadable and the tools behave,
// without needing a model or a database.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { discoverAndLoadExtensions } from "@earendil-works/pi-coding-agent";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let failures = 0;

async function test(name: string, fn: () => Promise<void> | void): Promise<void> {
  checks += 1;
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}`);
    // On GitHub Actions, also raise an annotation: annotations are readable
    // without signing in, the raw log is not.
    if (process.env.GITHUB_ACTIONS) {
      const detail = String((error as Error).message ?? error).replace(/\r?\n/g, "%0A").slice(0, 1500);
      console.log(`::error title=${name.replace(/[:,]/g, " ")}::${detail}`);
    }
    console.log(`     ${(error as Error).message.split("\n")[0]}`);
  }
}

const agentDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-apex-agent-"));
const loaded = await discoverAndLoadExtensions(
  [path.join(root, "extensions", "apex.ts")],
  root,
  agentDir,
);
const extension = loaded.extensions[0];

const sent: Array<{ customType?: string; content?: string }> = [];
loaded.runtime.sendMessage = ((message: { customType?: string; content?: string }) => {
  sent.push(message);
}) as never;

const ui = {
  notify: () => {},
  setStatus: () => {},
  confirm: async () => false,
};
const ctx = { hasUI: false, mode: "print", ui } as never;

function tool(name: string) {
  const registered = extension.tools.get(name);
  assert.ok(registered, `tool ${name} is not registered`);
  return registered.definition;
}

async function run(name: string, params: Record<string, unknown>): Promise<string> {
  const definition = tool(name);
  const result = (await definition.execute(`call-${name}`, params, undefined, undefined, ctx)) as {
    content: Array<{ type: string; text: string }>;
  };
  return result.content.map((part) => part.text).join("\n");
}

async function handler(event: string, payload: unknown, callCtx: unknown = ctx) {
  const list = extension.handlers.get(event) ?? [];
  assert.ok(list.length > 0, `no handler for ${event}`);
  let result: unknown;
  for (const fn of list) {
    const value = await (fn as (event: unknown, ctx: unknown) => Promise<unknown>)(payload, callCtx);
    if (result === undefined && value !== undefined) result = value;
  }
  return result;
}

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-apex-ext-"));
const projectDir = path.join(workDir, "demo-app");
const appDir = path.join(projectDir, "app");

await test("Pi loads the extension with no errors", () => {
  assert.deepEqual(loaded.errors.map((entry) => entry.error), []);
  assert.ok(extension, "no extension loaded");
});

await test("registers the seven tools and three commands", () => {
  const tools = [...extension.tools.keys()].sort();
  assert.deepEqual(tools, [
    "apex_deploy",
    "apex_example",
    "apex_inspect",
    "apex_lint",
    "apex_patterns",
    "apex_scaffold",
    "apex_validate",
  ]);
  assert.deepEqual([...extension.commands.keys()].sort(), ["apex-lint", "apex-setup", "apex-status"]);
  assert.ok((extension.handlers.get("resources_discover") ?? []).length > 0);
  assert.ok((extension.handlers.get("tool_call") ?? []).length > 0);
  assert.ok((extension.handlers.get("tool_execution_end") ?? []).length > 0);
});

await test("apex_scaffold writes a tree that passes the gate", async () => {
  const output = await run("apex_scaffold", {
    name: "demo-app",
    title: "Demo App",
    directory: projectDir,
  });
  assert.match(output, /APEX SCAFFOLD/);
  assert.match(output, /Oracle example-0/);
  assert.match(output, /APEX LINT {2}PASS/);
  assert.match(output, /oracle inventory 26\.2: PASS/);
  assert.ok(fs.existsSync(path.join(appDir, "pages", "p00001-home.apx")));
  assert.ok(fs.existsSync(path.join(appDir, "shared-components/static-files/css/brand.css")));
});

await test("apex_lint reports a clean tree as PASS", async () => {
  const output = await run("apex_lint", { path: appDir });
  assert.match(output, /^APEX LINT {2}PASS/m);
  assert.match(output, /This is not a compile/);
});

await test("apex_inspect summarises pages and version", async () => {
  const output = await run("apex_inspect", { path: appDir });
  assert.match(output, /APEX PROJECT {2}app/);
  assert.match(output, /26\.2\.0\+\d+ \(locked\)/);
  assert.match(output, /inventory 26\.2 PASS/);
  assert.match(output, /1 HOME/);
  assert.match(output, /9999 LOGIN/);
});

await test("apex_patterns lists then loads one pattern", async () => {
  const list = await run("apex_patterns", {});
  assert.match(list, /kpi-row/);
  assert.match(list, /apex_example/);
  const one = await run("apex_patterns", { name: "kpi-row" });
  assert.match(one, /brand-kpi-grid/);
  assert.ok(!one.includes("## hero"), "loaded more than one pattern");
  const missing = await run("apex_patterns", { name: "nope" });
  assert.match(missing, /Unknown pattern/);
});

await test("Oracle's skills are offered to Pi through resources_discover", async () => {
  const result = (await handler("resources_discover", { cwd: workDir, reason: "startup" })) as {
    skillPaths?: string[];
  };
  assert.ok(result?.skillPaths?.length === 1, "no skill path returned");
  assert.ok(fs.existsSync(path.join(result.skillPaths![0], "apexlang-router", "SKILL.md")));
});

await test("apex_example cuts one real Oracle block for the app's release", async () => {
  const output = await run("apex_example", { component: "region", type: "interactiveReport", path: appDir });
  assert.match(output, /APEX EXAMPLE {2}region interactiveReport/);
  assert.match(output, /oracle\/skills example-\d\/pages\//);
  assert.match(output, /type: interactiveReport/);
  const none = await run("apex_example", { component: "region", type: "fancyGrid", path: appDir });
  assert.match(none, /NONE/);
});

await test("apex_validate refuses to claim a pass without SQLcl", async () => {
  const previousPath = process.env.PATH;
  const previousSqlclBin = process.env.SQLCL_BIN;
  try {
    process.env.PATH = "";
    delete process.env.SQLCL_BIN;
    const output = await run("apex_validate", { path: appDir });
    assert.match(output, /APEX VALIDATE/);
    assert.match(output, /NOT VERIFIED/);
  } finally {
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
    if (previousSqlclBin === undefined) delete process.env.SQLCL_BIN;
    else process.env.SQLCL_BIN = previousSqlclBin;
  }
});

await test("apex_deploy previews by default and refuses a real import", async () => {
  const preview = await run("apex_deploy", { path: appDir, workspace: "DEV" });
  assert.match(preview, /PREVIEW \(nothing executed\)/);
  assert.match(preview, /apex import -input/);

  const real = await run("apex_deploy", { path: appDir, workspace: "DEV", whatIf: false });
  assert.match(real, /REFUSED/);
  assert.match(real, /APEX_DEPLOY_ALLOW/);
});

await test("apex_deploy refuses a tree with lint errors", async () => {
  const target = path.join(appDir, "pages", "p00001-home.apx");
  const original = fs.readFileSync(target, "utf8");
  fs.writeFileSync(target, original.replace(/\n/g, "\r\n"));
  try {
    const output = await run("apex_deploy", { path: appDir });
    assert.match(output, /REFUSED/);
  } finally {
    fs.writeFileSync(target, original);
  }
});

await test("a bad .apx write pushes a gate failure back into context", async () => {
  sent.length = 0;
  const target = path.join(appDir, "pages", "p00002-broken.apx");
  fs.writeFileSync(target, "page 2 (\r\n    name: Broken\r\n    alias: BROKEN\r\n)\r\n");
  await handler("tool_execution_end", {
    toolName: "write",
    isError: false,
    args: { path: target },
  });
  const gate = sent.find((message) => message.customType === "apex-gate");
  assert.ok(gate, "no gate message was sent");
  assert.match(gate?.content ?? "", /APEX GATE FAIL/);
  assert.match(gate?.content ?? "", /line-endings/);
  fs.rmSync(target);
});

await test("the auto-gate stays quiet on a clean write", async () => {
  sent.length = 0;
  await handler("tool_execution_end", {
    toolName: "write",
    isError: false,
    args: { path: path.join(appDir, "pages", "p00001-home.apx") },
  });
  assert.equal(sent.filter((message) => message.customType === "apex-gate").length, 0);
});

await test("bash import and destructive SQL are blocked", async () => {
  const importBlock = (await handler("tool_call", {
    toolName: "bash",
    input: { command: "sql admin/x@db @script.sql; apex import -input app" },
  })) as { block?: boolean; reason?: string } | undefined;
  const destructive = (await handler("tool_call", {
    toolName: "bash",
    input: { command: "drop table ttr_requests" },
  })) as { block?: boolean } | undefined;
  const harmless = (await handler("tool_call", {
    toolName: "bash",
    input: { command: "ls working/app" },
  })) as { block?: boolean } | undefined;
  assert.equal(importBlock?.block, true);
  assert.equal(destructive?.block, true);
  assert.notEqual(harmless?.block, true);
  assert.match(importBlock?.reason ?? "", /apex_deploy/);
});

await test("a draft design blocks .apx writes", async () => {
  const design = path.join(projectDir, "design", "application-design.md");
  fs.mkdirSync(path.dirname(design), { recursive: true });
  fs.writeFileSync(design, "# Design\n\nStatus: DRAFT\n");
  const target = path.join(appDir, "pages", "p00001-home.apx");

  const blocked = (await handler("tool_call", {
    toolName: "write",
    input: { path: target },
  })) as { block?: boolean; reason?: string } | undefined;
  assert.equal(blocked?.block, true, "a draft design did not block the write");
  assert.match(blocked?.reason ?? "", /DRAFT/);

  fs.writeFileSync(design, "# Design\n\nStatus: APPROVED\n");
  const allowed = (await handler("tool_call", {
    toolName: "write",
    input: { path: target },
  })) as { block?: boolean } | undefined;
  assert.notEqual(allowed?.block, true, "an approved design still blocked the write");
  fs.rmSync(design);
});

fs.rmSync(workDir, { recursive: true, force: true });
fs.rmSync(agentDir, { recursive: true, force: true });

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
