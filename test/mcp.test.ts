// Speaks MCP to the server the way Qwen Code will: initialize, tools/list,
// tools/call. If this passes, an MCP host can drive the same APEX engine.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = path.join(root, "src", "mcp.ts");
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-apex-mcp-"));

const child = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", serverPath], {
  cwd: root,
  stdio: ["pipe", "pipe", "pipe"],
});

let buffer = "";
const pending = new Map<number, (message: Record<string, unknown>) => void>();
child.stdout.on("data", (chunk: Buffer) => {
  buffer += chunk.toString("utf8");
  let index = buffer.indexOf("\n");
  while (index >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line) {
      const message = JSON.parse(line) as { id?: number };
      if (typeof message.id === "number") {
        pending.get(message.id)?.(message as Record<string, unknown>);
        pending.delete(message.id);
      }
    }
    index = buffer.indexOf("\n");
  }
});

let nextId = 1;
function request(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout on ${method}`)), 20_000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      resolve(message);
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

function resultText(response: Record<string, unknown>): string {
  const result = response.result as { content?: Array<{ text?: string }>; tools?: unknown[] };
  return (result.content ?? []).map((part) => part.text ?? "").join("\n");
}

let checks = 0;
let failures = 0;
function check(name: string, fn: () => void): void {
  checks += 1;
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}`);
    console.log(`     ${(error as Error).message.split("\n")[0]}`);
  }
}

const init = await request("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "test", version: "0" },
});

check("initialize returns a server identity and tool capability", () => {
  const result = init.result as {
    protocolVersion: string;
    capabilities: { tools?: unknown };
    serverInfo: { name: string };
  };
  assert.equal(result.serverInfo.name, "apex-forge");
  assert.equal(result.protocolVersion, "2024-11-05");
  assert.ok(result.capabilities.tools, "no tool capability");
});

// Notifications must not be answered; send one and keep going.
child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

const listed = await request("tools/list");
const toolNames = ((listed.result as { tools: Array<{ name: string }> }).tools ?? []).map(
  (tool) => tool.name,
);

check("tools/list exposes the six APEX tools with schemas", () => {
  assert.deepEqual(toolNames.sort(), [
    "apex_deploy",
    "apex_inspect",
    "apex_lint",
    "apex_patterns",
    "apex_scaffold",
    "apex_validate",
  ]);
  const tools = (listed.result as { tools: Array<{ inputSchema?: unknown }> }).tools;
  for (const tool of tools) assert.ok(tool.inputSchema, `${tool} has no inputSchema`);
});

const scaffold = await request("tools/call", {
  name: "apex_scaffold",
  arguments: { name: "mcp-demo", directory: path.join(workDir, "mcp-demo") },
});
const scaffoldText = resultText(scaffold);
check("tools/call scaffolds a tree and reports the gate", () => {
  assert.match(scaffoldText, /APEX SCAFFOLD/);
  assert.match(scaffoldText, /APEX LINT {2}PASS/);
});

const lint = await request("tools/call", {
  name: "apex_lint",
  arguments: { path: path.join(workDir, "mcp-demo") },
});
check("tools/call lints the same tree", () => {
  assert.match(resultText(lint), /^APEX LINT {2}PASS/m);
});

const pattern = await request("tools/call", {
  name: "apex_patterns",
  arguments: { name: "authorization-scheme" },
});
check("tools/call loads exactly one pattern", () => {
  const output = resultText(pattern);
  assert.match(output, /plSqlFunctionBody/);
  assert.ok(!output.includes("interactiveReport"), "loaded more than one pattern");
});

const deploy = await request("tools/call", {
  name: "apex_deploy",
  arguments: { path: path.join(workDir, "mcp-demo"), workspace: "DEV" },
});
check("tools/call only previews an import", () => {
  const output = resultText(deploy);
  assert.match(output, /PREVIEW \(nothing executed\)/);
  assert.match(output, /does not import/);
});

const unknown = await request("tools/call", { name: "nope", arguments: {} });
check("an unknown tool is a protocol error, not a silent success", () => {
  const error = unknown.error as { code: number } | undefined;
  assert.equal(error?.code, -32602);
});

child.kill();
fs.rmSync(workDir, { recursive: true, force: true });

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
